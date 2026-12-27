package main

import (
	"encoding/json"
	"flag"
	"fmt"
	"os"
	"runtime/debug"
	"sort"
	"strconv"
	"strings"
	"sync"

	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/log"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

const PREFERRED = "preferred"

var (
	ENV             = ""
	PERIOD          = ""
	START_DATE      = PERIOD + "-01-01"
	END_DATE        = PERIOD + "-12-31"
	ACTIVE_DEADLINE = PERIOD + "-10-01"
)

type calculateRepository interface {
	ScanYearReviewUsers(startKey string) ([]*database.User, string, error)
	ScanRequirements(cohort database.DojoCohort, startKey string) ([]*database.Requirement, string, error)
	ListYearReviewGraduationsByOwner(username, startKey string) ([]database.Graduation, string, error)
	ListGamesByOwner(isOwner bool, owner, startDate, endDate, startKey string) ([]*database.Game, string, error)
	ListTimelineEntriesForYearReview(owner, startDate, endDate, startKey string) ([]*database.TimelineEntry, string, error)
	PutYearReviews(reviews []*database.YearReview) (int, error)
}

var repository calculateRepository = database.DynamoDB

const defaultWorkers = 8

type percentileTrackers struct {
	ratings    map[string]map[database.DojoCohort][]float32
	dojoPoints map[database.DojoCohort][]float32
	timeSpent  map[database.DojoCohort][]float32
	games      map[database.DojoCohort][]float32
	published  map[database.DojoCohort][]float32
	win        map[database.DojoCohort][]float32
	loss       map[database.DojoCohort][]float32
	draw       map[database.DojoCohort][]float32
	analysis   map[database.DojoCohort][]float32
}

var percentiles = percentileTrackers{
	ratings: map[string]map[database.DojoCohort][]float32{
		PREFERRED: make(map[database.DojoCohort][]float32),
	},
	dojoPoints: map[database.DojoCohort][]float32{},
	timeSpent:  map[database.DojoCohort][]float32{},
	games:      map[database.DojoCohort][]float32{},
	published:  map[database.DojoCohort][]float32{},
	win:        map[database.DojoCohort][]float32{},
	loss:       map[database.DojoCohort][]float32{},
	draw:       map[database.DojoCohort][]float32{},
	analysis:   map[database.DojoCohort][]float32{},
}

func main() {
	defer func() {
		if x := recover(); x != nil {
			log.Debugf("%T: %+v", x, x)
			log.Debugf("%s\n", debug.Stack())
		}
	}()

	period := flag.String("period", PERIOD, "year to calculate, for example 2025")
	env := flag.String("env", ENV, "environment label used for the JSON dump")
	workers := flag.Int("workers", defaultWorkers, "number of users to process concurrently")
	dryRun := flag.Bool("dry-run", false, "calculate reviews and write the JSON dump without saving to DynamoDB")
	flag.Parse()
	if err := setPeriod(*period); err != nil {
		log.Errorf("Invalid period: %v", err)
		os.Exit(1)
	}
	ENV = *env
	if ENV == "" {
		log.Errorf("env variable is required")
		os.Exit(1)
	}
	if err := requireStage(); err != nil {
		log.Errorf("%v", err)
		os.Exit(1)
	}
	if *workers < 1 {
		*workers = 1
	}

	requirements, err := fetchRequirements()
	if err != nil {
		log.Errorf("Failed to get requirements: %v", err)
		os.Exit(1)
	}
	dojoRequirements := make(map[string]*database.Requirement)
	for _, r := range requirements {
		dojoRequirements[r.Id] = r
	}

	var reviews []*database.YearReview
	stats := runStats{}
	log.Debug("Scanning users")

	var users []*database.User
	var startKey = ""
	for ok := true; ok; ok = startKey != "" {
		users, startKey, err = repository.ScanYearReviewUsers(startKey)
		if err != nil {
			log.Errorf("Failed to scan users: %v", err)
			os.Exit(1)
		}

		stats.scanned += len(users)
		log.Infof("Processing %d users", len(users))
		page := collectReviews(users, dojoRequirements, *workers)
		reviews = append(reviews, page.reviews...)
		stats.skipped += page.skipped
		stats.failed = append(stats.failed, page.failed...)
	}
	stats.succeeded = len(reviews)

	log.Debugf("Calculating percentiles for %d reviews", len(reviews))
	sortPercentileDatasets()
	for _, review := range reviews {
		setPercentiles(review)
	}

	// reviews, err := readFromFile()
	// if err != nil {
	// 	os.Exit(1)
	// }

	log.Debugf("Saving %d reviews", len(reviews))
	jsonData, err := json.Marshal(reviews)
	if err != nil {
		log.Errorf("Failed to Marshal reviews: %v", err)
		os.Exit(1)
	}
	err = os.WriteFile(fmt.Sprintf("reviews-%s.json", ENV), jsonData, 0644)
	if err != nil {
		log.Errorf("Failed to write JSON file: %v", err)
		os.Exit(1)
	}

	if err := saveReviews(reviews, *dryRun); err != nil {
		log.Errorf("%v", err)
		os.Exit(1)
	}

	printTotalDojoStats(reviews)
	printRunSummary(stats, *dryRun)
	if len(stats.failed) > 0 {
		os.Exit(1)
	}
}

func requireStage() error {
	if os.Getenv("stage") == "" {
		return fmt.Errorf("stage environment variable is required")
	}
	return nil
}

func saveReviews(reviews []*database.YearReview, dryRun bool) error {
	if dryRun {
		log.Infof("Dry run: skipped DynamoDB write of %d reviews", len(reviews))
		return nil
	}

	success, err := repository.PutYearReviews(reviews)
	if err != nil {
		return fmt.Errorf("error while saving. Only %d saved: %w", success, err)
	}
	log.Debugf("Saved %d reviews", success)
	return nil
}

type runStats struct {
	scanned   int
	succeeded int
	skipped   int
	failed    []string
}

func printRunSummary(stats runStats, dryRun bool) {
	sort.Strings(stats.failed)
	mode := "saved"
	if dryRun {
		mode = "dry-run"
	}
	log.Infof(
		"Year review run summary: scanned=%d succeeded=%d skipped=%d failed=%d mode=%s",
		stats.scanned,
		stats.succeeded,
		stats.skipped,
		len(stats.failed),
		mode,
	)
	if len(stats.failed) > 0 {
		log.Errorf("Partial run: failed users: %s", strings.Join(stats.failed, ", "))
	}
}

func setPeriod(period string) error {
	if len(period) != 4 {
		return fmt.Errorf("period must be a 4-digit year")
	}
	if _, err := strconv.Atoi(period); err != nil {
		return fmt.Errorf("period must be a 4-digit year")
	}
	PERIOD = period
	START_DATE = PERIOD + "-01-01"
	END_DATE = PERIOD + "-12-31"
	ACTIVE_DEADLINE = PERIOD + "-10-01"
	return nil
}

func readFromFile() ([]*database.YearReview, error) {
	file, err := os.ReadFile(fmt.Sprintf("reviews-%s.json", ENV))
	if err != nil {
		log.Errorf("Failed to read file: %v", err)
		return nil, err
	}

	var data []*database.YearReview
	err = json.Unmarshal(file, &data)
	if err != nil {
		log.Errorf("Failed to unmarshal: %v", err)
		return nil, err
	}

	return data, nil
}

func fetchRequirements() ([]*database.Requirement, error) {
	log.Debug("Fetching requirements\n")
	var requirements []*database.Requirement
	var rs []*database.Requirement
	var startKey string
	var err error
	for ok := true; ok; ok = startKey != "" {
		rs, startKey, err = repository.ScanRequirements("", startKey)
		if err != nil {
			log.Errorf("Failed to scan requirements: %v\n", err)
			return nil, err
		}
		requirements = append(requirements, rs...)
	}
	log.Debugf("Got %d requirements\n", len(requirements))
	return requirements, nil
}

func isUserActive(user *database.User) bool {
	return user.UpdatedAt >= ACTIVE_DEADLINE
}

func timestampDate(value string) string {
	if len(value) >= 10 {
		return value[:10]
	}
	return value
}

func inPeriod(value string) bool {
	date := timestampDate(value)
	return date >= START_DATE && date <= END_DATE
}

func ratingAtYearEnd(history []database.RatingHistory, currentRating int) int {
	lastInPeriod := 0
	sawAfterPeriod := false
	for _, item := range history {
		date := timestampDate(item.Date)
		if date <= END_DATE {
			if item.Rating > 0 {
				lastInPeriod = item.Rating
			}
			continue
		}
		sawAfterPeriod = true
	}
	if sawAfterPeriod {
		return lastInPeriod
	}
	return currentRating
}

func clipHistory(history []database.RatingHistory, startIdx int, endDate string) []database.RatingHistory {
	if startIdx < 0 {
		startIdx = 0
	}
	if startIdx >= len(history) {
		return nil
	}

	endIdx := startIdx
	for i := startIdx; i < len(history); i++ {
		if timestampDate(history[i].Date) <= endDate {
			endIdx = i + 1
		}
	}
	if endIdx <= startIdx {
		return nil
	}
	return history[startIdx:endIdx]
}

func playerName(game *database.Game, white bool) string {
	name := game.Black
	header := "Black"
	if white {
		name = game.White
		header = "White"
	}
	if name == "" && game.Headers != nil {
		name = game.Headers[header]
	}
	return strings.ToLower(strings.TrimSpace(name))
}

func ownerPlayedBlack(user *database.User, game *database.Game) bool {
	white := playerName(game, true)
	black := playerName(game, false)

	matchedWhite := false
	matchedBlack := false
	for _, rating := range user.Ratings {
		if rating == nil {
			continue
		}
		username := strings.ToLower(strings.TrimSpace(rating.Username))
		if username == "" {
			continue
		}
		if username == white {
			matchedWhite = true
		}
		if username == black {
			matchedBlack = true
		}
	}
	if matchedWhite {
		return false
	}
	if matchedBlack {
		return true
	}

	displayName := strings.ToLower(strings.TrimSpace(user.DisplayName))
	return displayName != "" && displayName == black
}

type userReviewResult struct {
	user   *database.User
	review *database.YearReview
	err    error
}

type collectResult struct {
	reviews []*database.YearReview
	skipped int
	failed  []string
}

func collectReviews(users []*database.User, dojoRequirements map[string]*database.Requirement, workers int) collectResult {
	if workers < 1 {
		workers = 1
	}

	jobs := make(chan *database.User)
	results := make(chan userReviewResult)
	var wg sync.WaitGroup
	for i := 0; i < workers; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for user := range jobs {
				review, err := processUserSafe(user, dojoRequirements)
				results <- userReviewResult{user: user, review: review, err: err}
			}
		}()
	}

	go func() {
		for _, user := range users {
			jobs <- user
		}
		close(jobs)
		wg.Wait()
		close(results)
	}()

	result := collectResult{}
	for item := range results {
		if item.err != nil {
			log.Errorf("Failed to process user %s: %v", item.user.Username, item.err)
			result.failed = append(result.failed, item.user.Username)
			continue
		}
		if item.review != nil {
			result.reviews = append(result.reviews, item.review)
			recordPercentiles(item.user, item.review)
			continue
		}
		result.skipped++
	}
	return result
}

func processUserSafe(user *database.User, dojoRequirements map[string]*database.Requirement) (review *database.YearReview, err error) {
	defer func() {
		if x := recover(); x != nil {
			err = fmt.Errorf("panic processing user %s: %v", user.Username, x)
			review = nil
		}
	}()
	return processUser(user, dojoRequirements)
}

func processUser(user *database.User, dojoRequirements map[string]*database.Requirement) (*database.YearReview, error) {
	if !user.HasCreatedProfile || user.Ratings == nil || !user.DojoCohort.IsValid() {
		log.Debugf("Skipping user %s because they have not created profile", user.Username)
		return nil, nil
	}
	log.Debugf("Processing user %s", user.Username)

	yearReview := database.YearReview{
		Username:      user.Username,
		Period:        PERIOD,
		CurrentCohort: user.DojoCohort,
		DisplayName:   user.DisplayName,
		UserJoinedAt:  user.CreatedAt,
		Ratings:       map[database.RatingSystem]*database.YearReviewRatingData{},
		Total:         *initializeYearReviewData(),
		Graduations:   []database.DojoCohort{},
	}

	var graduationsErr, gamesErr, timelineErr error
	var wg sync.WaitGroup
	wg.Add(3)
	go func() {
		defer wg.Done()
		graduationsErr = processGraduations(user, &yearReview)
	}()
	go func() {
		defer wg.Done()
		gamesErr = processGames(user, &yearReview)
	}()
	go func() {
		defer wg.Done()
		timelineErr = processTimeline(user, &yearReview, dojoRequirements)
	}()
	processRatings(user, &yearReview)
	wg.Wait()

	if graduationsErr != nil {
		return nil, graduationsErr
	}
	if gamesErr != nil {
		return nil, gamesErr
	}
	if timelineErr != nil {
		return nil, timelineErr
	}
	return &yearReview, nil
}

func initializeYearReviewData() *database.YearReviewData {
	return &database.YearReviewData{
		DojoPoints: database.YearReviewDojoPoints{
			ByPeriod:   map[string]float32{},
			ByCategory: map[string]float32{},
			ByTask:     map[string]float32{},
		},
		MinutesSpent: database.YearReviewMinutesSpent{
			ByPeriod:   map[string]int{},
			ByCategory: map[string]int{},
			ByTask:     map[string]int{},
		},
		Games: database.YearReviewGamesData{
			Total:     database.YearReviewIntData{},
			Published: database.YearReviewIntData{},
			Win:       database.YearReviewIntData{},
			Draw:      database.YearReviewIntData{},
			Loss:      database.YearReviewIntData{},
			Analysis:  database.YearReviewIntData{},
			ByPeriod:  map[string]int{},
		},
	}
}

func processRatings(user *database.User, review *database.YearReview) {
	for rs, rating := range user.Ratings {
		if rating == nil {
			continue
		}

		var history []database.RatingHistory
		if user.RatingHistories != nil {
			history = user.RatingHistories[rs]
		}

		currentRating := rating.CurrentRating
		if currentRating <= 0 {
			continue
		}

		yearEndRating := ratingAtYearEnd(history, currentRating)
		if yearEndRating <= 0 {
			continue
		}

		startRating, startIdx := startRatingForPeriod(history, rating.StartRating, yearEndRating)
		clippedHistory := clipHistory(history, startIdx, END_DATE)

		username := rating.Username
		if rating.HideUsername {
			username = ""
		}

		isPreferred := user.RatingSystem == rs
		review.Ratings[rs] = &database.YearReviewRatingData{
			Username:    username,
			IsPreferred: isPreferred,
			StartRating: startRating,
			CurrentRating: database.YearReviewIntData{
				Value: yearEndRating,
			},
			RatingChange: yearEndRating - startRating,
			History:      clippedHistory,
		}
	}
}

func startRatingForPeriod(history []database.RatingHistory, fallbackStart, yearEndRating int) (int, int) {
	lastBefore := -1
	firstInPeriod := -1
	for i, item := range history {
		date := timestampDate(item.Date)
		if date < START_DATE {
			lastBefore = i
			continue
		}
		if date <= END_DATE && firstInPeriod < 0 {
			firstInPeriod = i
		}
	}

	if lastBefore >= 0 {
		return history[lastBefore].Rating, lastBefore
	}
	if firstInPeriod >= 0 {
		return history[firstInPeriod].Rating, firstInPeriod
	}
	if fallbackStart > 0 {
		return fallbackStart, 0
	}
	return yearEndRating, 0
}

func cohortAtYearEnd(current database.DojoCohort, graduations []database.Graduation) database.DojoCohort {
	var firstAfter *database.Graduation
	for i := range graduations {
		grad := &graduations[i]
		if timestampDate(grad.CreatedAt) <= END_DATE {
			continue
		}
		if firstAfter == nil || grad.CreatedAt < firstAfter.CreatedAt {
			firstAfter = grad
		}
	}
	if firstAfter != nil && firstAfter.PreviousCohort.IsValid() {
		return firstAfter.PreviousCohort
	}
	return current
}

func processGraduations(user *database.User, review *database.YearReview) error {
	var allGraduations []database.Graduation
	var startKey = ""
	var err error

	for ok := true; ok; ok = startKey != "" {
		var graduations []database.Graduation
		graduations, startKey, err = repository.ListYearReviewGraduationsByOwner(user.Username, startKey)
		if err != nil {
			return err
		}
		allGraduations = append(allGraduations, graduations...)
	}

	review.CurrentCohort = cohortAtYearEnd(user.DojoCohort, allGraduations)
	for _, grad := range allGraduations {
		if inPeriod(grad.CreatedAt) {
			review.Graduations = append(review.Graduations, grad.PreviousCohort)
		}
	}
	return nil
}

func processGames(user *database.User, review *database.YearReview) error {
	var games []*database.Game
	var startKey = ""
	var err error

	for ok := true; ok; ok = startKey != "" {
		games, startKey, err = repository.ListGamesByOwner(true, user.Username, strings.ReplaceAll(START_DATE, "-", "."), strings.ReplaceAll(END_DATE, "-", "."), startKey)
		if err != nil {
			return err
		}

		for _, g := range games {
			review.Total.Games.Total.Value += 1
			month := gameMonth(g)

			if g.Unlisted {
				if month != "" {
					review.Total.Games.ByPeriod[fmt.Sprintf("%s-hidden", month)] += 1
				}
			} else {
				review.Total.Games.Published.Value += 1
				if month != "" {
					review.Total.Games.ByPeriod[month] += 1
				}
			}

			result := ""
			if g.Headers != nil {
				result = g.Headers["Result"]
			}
			playedBlack := ownerPlayedBlack(user, g)
			if result == "1/2-1/2" {
				if g.Unlisted {
					review.Total.Games.DrawHidden += 1
				} else {
					review.Total.Games.Draw.Value += 1
				}
			} else if result == "1-0" {
				if playedBlack {
					if g.Unlisted {
						review.Total.Games.LossHidden += 1
					} else {
						review.Total.Games.Loss.Value += 1
					}
				} else {
					if g.Unlisted {
						review.Total.Games.WinHidden += 1
					} else {
						review.Total.Games.Win.Value += 1
					}
				}
			} else if result == "0-1" {
				if playedBlack {
					if g.Unlisted {
						review.Total.Games.WinHidden += 1
					} else {
						review.Total.Games.Win.Value += 1
					}
				} else {
					if g.Unlisted {
						review.Total.Games.LossHidden += 1
					} else {
						review.Total.Games.Loss.Value += 1
					}
				}
			} else {
				if g.Unlisted {
					review.Total.Games.AnalysisHidden += 1
				} else {
					review.Total.Games.Analysis.Value += 1
				}
			}
		}
	}

	return nil
}

func processTimeline(user *database.User, review *database.YearReview, requirements map[string]*database.Requirement) error {
	var timeline []*database.TimelineEntry
	var startKey = ""
	var err error

	for ok := true; ok; ok = startKey != "" {
		timeline, startKey, err = repository.ListTimelineEntriesForYearReview(user.Username, START_DATE, END_DATE, startKey)
		if err != nil {
			return err
		}

		for _, t := range timeline {
			if t.RequirementCategory == "" {
				continue
			}

			date := timelineDate(t)
			if len(date) < 7 || date < START_DATE || date > END_DATE {
				continue
			}
			month := date[5:7]

			points := t.DojoPoints
			if points == 0 {
				points = calculatePoints(t, requirements)
			}

			requirementName := t.RequirementName
			if requirementName == "GameSubmission" {
				requirementName = "Annotate Games"
			}

			review.Total.MinutesSpent.Total.Value += t.MinutesSpent
			review.Total.MinutesSpent.ByPeriod[month] += t.MinutesSpent
			review.Total.MinutesSpent.ByCategory[t.RequirementCategory] += t.MinutesSpent
			review.Total.MinutesSpent.ByTask[requirementName] += t.MinutesSpent

			review.Total.DojoPoints.Total.Value += points
			review.Total.DojoPoints.ByPeriod[month] += points
			review.Total.DojoPoints.ByCategory[t.RequirementCategory] += points
			review.Total.DojoPoints.ByTask[requirementName] += points
		}
	}

	return nil
}

func recordPercentiles(user *database.User, review *database.YearReview) {
	if !isUserActive(user) {
		return
	}

	for rs, data := range review.Ratings {
		if data == nil || rs.IsCustom() {
			continue
		}
		if percentiles.ratings[string(rs)] == nil {
			percentiles.ratings[string(rs)] = make(map[database.DojoCohort][]float32)
		}

		yearEndRating := float32(data.CurrentRating.Value)
		percentiles.ratings[string(rs)][database.AllCohorts] = append(percentiles.ratings[string(rs)][database.AllCohorts], yearEndRating)
		percentiles.ratings[string(rs)][review.CurrentCohort] = append(percentiles.ratings[string(rs)][review.CurrentCohort], yearEndRating)

		if data.IsPreferred {
			normalizedRating := getNormalizedRating(data.CurrentRating.Value, rs)
			percentiles.ratings[PREFERRED][database.AllCohorts] = append(percentiles.ratings[PREFERRED][database.AllCohorts], normalizedRating)
			percentiles.ratings[PREFERRED][review.CurrentCohort] = append(percentiles.ratings[PREFERRED][review.CurrentCohort], normalizedRating)
		}
	}

	percentiles.games[database.AllCohorts] = append(percentiles.games[database.AllCohorts], float32(review.Total.Games.Total.Value))
	percentiles.games[review.CurrentCohort] = append(percentiles.games[review.CurrentCohort], float32(review.Total.Games.Total.Value))

	percentiles.published[database.AllCohorts] = append(percentiles.published[database.AllCohorts], float32(review.Total.Games.Published.Value))
	percentiles.published[review.CurrentCohort] = append(percentiles.published[review.CurrentCohort], float32(review.Total.Games.Published.Value))

	percentiles.win[database.AllCohorts] = append(percentiles.win[database.AllCohorts], float32(review.Total.Games.Win.Value))
	percentiles.win[review.CurrentCohort] = append(percentiles.win[review.CurrentCohort], float32(review.Total.Games.Win.Value))

	percentiles.draw[database.AllCohorts] = append(percentiles.draw[database.AllCohorts], float32(review.Total.Games.Draw.Value))
	percentiles.draw[review.CurrentCohort] = append(percentiles.draw[review.CurrentCohort], float32(review.Total.Games.Draw.Value))

	percentiles.loss[database.AllCohorts] = append(percentiles.loss[database.AllCohorts], float32(review.Total.Games.Loss.Value))
	percentiles.loss[review.CurrentCohort] = append(percentiles.loss[review.CurrentCohort], float32(review.Total.Games.Loss.Value))

	percentiles.analysis[database.AllCohorts] = append(percentiles.analysis[database.AllCohorts], float32(review.Total.Games.Analysis.Value))
	percentiles.analysis[review.CurrentCohort] = append(percentiles.analysis[review.CurrentCohort], float32(review.Total.Games.Analysis.Value))

	percentiles.timeSpent[database.AllCohorts] = append(percentiles.timeSpent[database.AllCohorts], float32(review.Total.MinutesSpent.Total.Value))
	percentiles.timeSpent[review.CurrentCohort] = append(percentiles.timeSpent[review.CurrentCohort], float32(review.Total.MinutesSpent.Total.Value))

	percentiles.dojoPoints[database.AllCohorts] = append(percentiles.dojoPoints[database.AllCohorts], review.Total.DojoPoints.Total.Value)
	percentiles.dojoPoints[review.CurrentCohort] = append(percentiles.dojoPoints[review.CurrentCohort], review.Total.DojoPoints.Total.Value)
}

func timelineDate(entry *database.TimelineEntry) string {
	if entry.Date != "" {
		return timestampDate(entry.Date)
	}
	if len(entry.Id) >= 10 {
		return entry.Id[:10]
	}
	if entry.CreatedAt != "" {
		return timestampDate(entry.CreatedAt)
	}
	return ""
}

func gameMonth(game *database.Game) string {
	if game.Id != "" {
		datePart := strings.Split(game.Id, "_")[0]
		parts := strings.Split(datePart, ".")
		if len(parts) >= 2 && len(parts[1]) == 2 {
			return parts[1]
		}
	}
	if game.CreatedAt != "" {
		date := timestampDate(game.CreatedAt)
		if len(date) >= 7 {
			return date[5:7]
		}
	}
	if game.Date != "" {
		normalized := strings.ReplaceAll(game.Date, ".", "-")
		if len(normalized) >= 7 {
			return normalized[5:7]
		}
	}
	return ""
}

func calculatePoints(timeline *database.TimelineEntry, requirements map[string]*database.Requirement) float32 {
	requirement := requirements[timeline.RequirementId]
	if requirement == nil {
		return 0
	}

	originalScore := requirement.CalculateScoreCount(timeline.Cohort, timeline.PreviousCount)
	newScore := requirement.CalculateScoreCount(timeline.Cohort, timeline.NewCount)
	return newScore - originalScore
}

func setPercentiles(review *database.YearReview) {
	for rs, data := range review.Ratings {
		if rs.IsCustom() {
			continue
		}

		allRatings := percentiles.ratings[string(rs)][database.AllCohorts]
		cohortRatings := percentiles.ratings[string(rs)][review.CurrentCohort]

		if data.IsPreferred {
			allRatings = percentiles.ratings[PREFERRED][database.AllCohorts]
			cohortRatings = percentiles.ratings[PREFERRED][review.CurrentCohort]
		}

		currentRating := float32(data.CurrentRating.Value)
		if data.IsPreferred {
			currentRating = getNormalizedRating(data.CurrentRating.Value, rs)
		}
		review.Ratings[rs].CurrentRating.Percentile = calculatePercentile(allRatings, currentRating)
		review.Ratings[rs].CurrentRating.CohortPercentile = calculatePercentile(cohortRatings, currentRating)
	}

	review.Total.MinutesSpent.Total.Percentile = calculatePercentile(percentiles.timeSpent[database.AllCohorts], float32(review.Total.MinutesSpent.Total.Value))
	review.Total.MinutesSpent.Total.CohortPercentile = calculatePercentile(percentiles.timeSpent[review.CurrentCohort], float32(review.Total.MinutesSpent.Total.Value))

	review.Total.DojoPoints.Total.Percentile = calculatePercentile(percentiles.dojoPoints[database.AllCohorts], review.Total.DojoPoints.Total.Value)
	review.Total.DojoPoints.Total.CohortPercentile = calculatePercentile(percentiles.dojoPoints[review.CurrentCohort], review.Total.DojoPoints.Total.Value)

	review.Total.Games.Total.Percentile = calculatePercentile(percentiles.games[database.AllCohorts], float32(review.Total.Games.Total.Value))
	review.Total.Games.Total.CohortPercentile = calculatePercentile(percentiles.games[review.CurrentCohort], float32(review.Total.Games.Total.Value))

	review.Total.Games.Published.Percentile = calculatePercentile(percentiles.published[database.AllCohorts], float32(review.Total.Games.Published.Value))
	review.Total.Games.Published.CohortPercentile = calculatePercentile(percentiles.published[review.CurrentCohort], float32(review.Total.Games.Published.Value))

	review.Total.Games.Win.Percentile = calculatePercentile(percentiles.win[database.AllCohorts], float32(review.Total.Games.Win.Value))
	review.Total.Games.Win.CohortPercentile = calculatePercentile(percentiles.win[review.CurrentCohort], float32(review.Total.Games.Win.Value))

	review.Total.Games.Draw.Percentile = calculatePercentile(percentiles.draw[database.AllCohorts], float32(review.Total.Games.Draw.Value))
	review.Total.Games.Draw.CohortPercentile = calculatePercentile(percentiles.draw[review.CurrentCohort], float32(review.Total.Games.Draw.Value))

	review.Total.Games.Loss.Percentile = calculatePercentile(percentiles.loss[database.AllCohorts], float32(review.Total.Games.Loss.Value))
	review.Total.Games.Loss.CohortPercentile = calculatePercentile(percentiles.loss[review.CurrentCohort], float32(review.Total.Games.Loss.Value))

	review.Total.Games.Analysis.Percentile = calculatePercentile(percentiles.analysis[database.AllCohorts], float32(review.Total.Games.Analysis.Value))
	review.Total.Games.Analysis.CohortPercentile = calculatePercentile(percentiles.analysis[review.CurrentCohort], float32(review.Total.Games.Analysis.Value))
}

func printTotalDojoStats(reviews []*database.YearReview) {
	games := 0
	dojoPoints := float32(0)
	minutesSpent := 0
	graduations := 0

	for _, r := range reviews {
		games += r.Total.Games.Total.Value
		dojoPoints += r.Total.DojoPoints.Total.Value
		minutesSpent += r.Total.MinutesSpent.Total.Value
		graduations += len(r.Graduations)
	}

	log.Debugf("Total Games: %v", games)
	log.Debugf("Total Dojo Points: %v", dojoPoints)
	log.Debugf("Total Minutes Spent: %v", minutesSpent)
	log.Debugf("Total Graduations: %v", graduations)
}

func sortPercentileDatasets() {
	for _, byCohort := range percentiles.ratings {
		sortPercentileMap(byCohort)
	}
	sortPercentileMap(percentiles.dojoPoints)
	sortPercentileMap(percentiles.timeSpent)
	sortPercentileMap(percentiles.games)
	sortPercentileMap(percentiles.published)
	sortPercentileMap(percentiles.win)
	sortPercentileMap(percentiles.loss)
	sortPercentileMap(percentiles.draw)
	sortPercentileMap(percentiles.analysis)
}

func sortPercentileMap(valuesByCohort map[database.DojoCohort][]float32) {
	for cohort, values := range valuesByCohort {
		sort.Slice(values, func(i, j int) bool {
			return values[i] < values[j]
		})
		valuesByCohort[cohort] = values
	}
}

func calculatePercentile(dataset []float32, value float32) float32 {
	if len(dataset) == 0 {
		return 100
	}

	lower := sort.Search(len(dataset), func(i int) bool {
		return dataset[i] > value
	})
	return float32(lower) / float32(len(dataset)) * 100
}

func getNormalizedRating(rating int, ratingSystem database.RatingSystem) float32 {
	if ratingSystem == database.Custom {
		return -1
	}

	for _, cohort := range database.Cohorts {
		x2 := getRatingBoundary(cohort, ratingSystem)
		if x2 <= 0 {
			continue
		}

		if x2 >= rating {
			x1 := getMinRatingBoundary(cohort, ratingSystem)

			y1, y2 := getCohortRangeInt(cohort)

			if y1 == -1 {
				y1 = 0
			}
			if y2 == -1 {
				y2 = 0
			}

			result := (float32(y2-y1)/float32(x2-x1))*float32(rating-x1) + float32(y1)
			return result
		}
	}

	// We are in the 2400+ cohort if we make it here, so we just extrapolate from the 2300-2400 line
	x1 := getMinRatingBoundary("2300-2400", ratingSystem)
	x2 := getRatingBoundary("2300-2400", ratingSystem)
	y1 := 2300
	y2 := 2400
	result := (float32(y2-y1)/float32(x2-x1))*float32(rating-x1) + float32(y1)
	return result
}

func getRatingBoundary(cohort database.DojoCohort, ratingSystem database.RatingSystem) int {
	cohortBoundaries := ratingBoundaries[cohort]
	if cohortBoundaries == nil {
		return -1
	}

	boundary := cohortBoundaries[ratingSystem]
	if boundary <= 0 {
		return -1
	}
	return boundary
}

func getMinRatingBoundary(cohort database.DojoCohort, ratingSystem database.RatingSystem) int {
	cohortIdx := 0
	for i, c := range database.Cohorts {
		if c == cohort {
			cohortIdx = i
			break
		}
	}

	if cohortIdx <= 0 {
		return 0
	}
	boundary := getRatingBoundary(database.Cohorts[cohortIdx-1], ratingSystem)
	if boundary < 0 {
		return 0
	}
	return boundary
}

func getCohortRangeInt(cohort database.DojoCohort) (int, int) {
	strCohort := strings.ReplaceAll(string(cohort), "+", "")
	tokens := strings.Split(strCohort, "-")

	minCohort, err := strconv.Atoi(tokens[0])
	if err != nil {
		return -1, -1
	}

	if len(tokens) < 2 {
		return minCohort, 2500
	}

	maxCohort, err := strconv.Atoi((tokens[1]))
	if err != nil {
		return minCohort, 2500
	}

	return minCohort, maxCohort
}

// ratingBoundaries matches common/src/ratings/ratings.ts as of 2026-08-30.
var ratingBoundaries = map[database.DojoCohort]map[database.RatingSystem]int{
	"0-300": {
		database.Chesscom: 500,
		database.Lichess:  1220,
		database.Fide:     0,
		database.Uscf:     440,
		database.Ecf:      300,
		database.Cfc:      350,
		database.Dwz:      805,
		database.Acf:      300,
		database.Knsb:     400,
		database.Custom:   -1,
	},
	"300-400": {
		database.Chesscom: 600,
		database.Lichess:  1280,
		database.Fide:     0,
		database.Uscf:     520,
		database.Ecf:      510,
		database.Cfc:      460,
		database.Dwz:      895,
		database.Acf:      395,
		database.Knsb:     600,
		database.Custom:   -1,
	},
	"400-500": {
		database.Chesscom: 700,
		database.Lichess:  1340,
		database.Fide:     0,
		database.Uscf:     610,
		database.Ecf:      745,
		database.Cfc:      570,
		database.Dwz:      985,
		database.Acf:      490,
		database.Knsb:     800,
		database.Custom:   -1,
	},
	"500-600": {
		database.Chesscom: 800,
		database.Lichess:  1400,
		database.Fide:     0,
		database.Uscf:     700,
		database.Ecf:      930,
		database.Cfc:      680,
		database.Dwz:      1080,
		database.Acf:      585,
		database.Knsb:     1000,
		database.Custom:   -1,
	},
	"600-700": {
		database.Chesscom: 900,
		database.Lichess:  1470,
		database.Fide:     0,
		database.Uscf:     790,
		database.Ecf:      1070,
		database.Cfc:      780,
		database.Dwz:      1170,
		database.Acf:      680,
		database.Knsb:     1140,
		database.Custom:   -1,
	},
	"700-800": {
		database.Chesscom: 1000,
		database.Lichess:  1525,
		database.Fide:     0,
		database.Uscf:     880,
		database.Ecf:      1175,
		database.Cfc:      880,
		database.Dwz:      1265,
		database.Acf:      775,
		database.Knsb:     1280,
		database.Custom:   -1,
	},
	"800-900": {
		database.Chesscom: 1100,
		database.Lichess:  1575,
		database.Fide:     0,
		database.Uscf:     970,
		database.Ecf:      1240,
		database.Cfc:      980,
		database.Dwz:      1375,
		database.Acf:      870,
		database.Knsb:     1400,
		database.Custom:   -1,
	},
	"900-1000": {
		database.Fide:     1420,
		database.Uscf:     1060,
		database.Chesscom: 1200,
		database.Lichess:  1630,
		database.Ecf:      1295,
		database.Cfc:      1090,
		database.Dwz:      1445,
		database.Acf:      990,
		database.Knsb:     1450,
		database.Custom:   -1,
	},
	"1000-1100": {
		database.Fide:     1475,
		database.Uscf:     1150,
		database.Chesscom: 1300,
		database.Lichess:  1700,
		database.Ecf:      1355,
		database.Cfc:      1200,
		database.Dwz:      1495,
		database.Acf:      1100,
		database.Knsb:     1500,
		database.Custom:   -1,
	},
	"1100-1200": {
		database.Fide:     1525,
		database.Uscf:     1250,
		database.Chesscom: 1400,
		database.Lichess:  1765,
		database.Ecf:      1420,
		database.Cfc:      1300,
		database.Dwz:      1540,
		database.Acf:      1210,
		database.Knsb:     1550,
		database.Custom:   -1,
	},
	"1200-1300": {
		database.Fide:     1575,
		database.Uscf:     1350,
		database.Chesscom: 1500,
		database.Lichess:  1825,
		database.Ecf:      1495,
		database.Cfc:      1390,
		database.Dwz:      1590,
		database.Acf:      1320,
		database.Knsb:     1600,
		database.Custom:   -1,
	},
	"1300-1400": {
		database.Fide:     1625,
		database.Uscf:     1450,
		database.Chesscom: 1600,
		database.Lichess:  1880,
		database.Ecf:      1565,
		database.Cfc:      1480,
		database.Dwz:      1640,
		database.Acf:      1415,
		database.Knsb:     1650,
		database.Custom:   -1,
	},
	"1400-1500": {
		database.Fide:     1675,
		database.Uscf:     1550,
		database.Chesscom: 1700,
		database.Lichess:  1940,
		database.Ecf:      1630,
		database.Cfc:      1570,
		database.Dwz:      1685,
		database.Acf:      1510,
		database.Knsb:     1700,
		database.Custom:   -1,
	},
	"1500-1600": {
		database.Fide:     1725,
		database.Uscf:     1650,
		database.Chesscom: 1800,
		database.Lichess:  2000,
		database.Ecf:      1700,
		database.Cfc:      1645,
		database.Dwz:      1730,
		database.Acf:      1605,
		database.Knsb:     1750,
		database.Custom:   -1,
	},
	"1600-1700": {
		database.Fide:     1775,
		database.Uscf:     1750,
		database.Chesscom: 1900,
		database.Lichess:  2060,
		database.Ecf:      1770,
		database.Cfc:      1730,
		database.Dwz:      1785,
		database.Acf:      1700,
		database.Knsb:     1800,
		database.Custom:   -1,
	},
	"1700-1800": {
		database.Fide:     1825,
		database.Uscf:     1850,
		database.Chesscom: 2000,
		database.Lichess:  2120,
		database.Ecf:      1840,
		database.Cfc:      1825,
		database.Dwz:      1840,
		database.Acf:      1790,
		database.Knsb:     1850,
		database.Custom:   -1,
	},
	"1800-1900": {
		database.Fide:     1900,
		database.Uscf:     1970,
		database.Chesscom: 2100,
		database.Lichess:  2180,
		database.Ecf:      1950,
		database.Cfc:      1925,
		database.Dwz:      1920,
		database.Acf:      1900,
		database.Knsb:     1910,
		database.Custom:   -1,
	},
	"1900-2000": {
		database.Fide:     2000,
		database.Uscf:     2100,
		database.Chesscom: 2190,
		database.Lichess:  2245,
		database.Ecf:      2060,
		database.Cfc:      2060,
		database.Dwz:      2000,
		database.Acf:      2000,
		database.Knsb:     2000,
		database.Custom:   -1,
	},
	"2000-2100": {
		database.Fide:     2100,
		database.Uscf:     2200,
		database.Chesscom: 2280,
		database.Lichess:  2315,
		database.Ecf:      2160,
		database.Cfc:      2185,
		database.Dwz:      2080,
		database.Acf:      2105,
		database.Knsb:     2100,
		database.Custom:   -1,
	},
	"2100-2200": {
		database.Fide:     2200,
		database.Uscf:     2300,
		database.Chesscom: 2370,
		database.Lichess:  2375,
		database.Ecf:      2260,
		database.Cfc:      2290,
		database.Dwz:      2170,
		database.Acf:      2215,
		database.Knsb:     2200,
		database.Custom:   -1,
	},
	"2200-2300": {
		database.Fide:     2300,
		database.Uscf:     2400,
		database.Chesscom: 2460,
		database.Lichess:  2430,
		database.Ecf:      2360,
		database.Cfc:      2395,
		database.Dwz:      2275,
		database.Acf:      2330,
		database.Knsb:     2300,
		database.Custom:   -1,
	},
	"2300-2400": {
		database.Fide:     2400,
		database.Uscf:     2500,
		database.Chesscom: 2550,
		database.Lichess:  2470,
		database.Ecf:      2450,
		database.Cfc:      2500,
		database.Dwz:      2380,
		database.Acf:      2450,
		database.Knsb:     2400,
		database.Custom:   -1,
	},
}
