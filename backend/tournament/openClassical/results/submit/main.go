package main

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"strings"
	"sync"

	"github.com/aws/aws-lambda-go/lambda"
	"github.com/aws/aws-sdk-go/aws/session"
	"github.com/aws/aws-sdk-go/service/secretsmanager"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/errors"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/api/log"
	"github.com/jackstenglein/chess-dojo-scheduler/backend/database"
)

var repository openClassicalRepository = database.DynamoDB
var mediaStore database.MediaStore = database.S3

// lichessHTTPClient does not follow redirects. Lichess redirects game downloads it
// refuses to its sign-up page, and that page is not a game.
var lichessHTTPClient = &http.Client{
	CheckRedirect: func(req *http.Request, via []*http.Request) error {
		return http.ErrUseLastResponse
	},
}

// lichessAPIToken returns ChessDojo's Lichess API token. Without it, Lichess only
// returns games that are recent or between players rated 2200+ on average.
var lichessAPIToken = fetchLichessAPIToken

var (
	cachedLichessAPIToken string
	lichessTokenOnce      sync.Once
)

type openClassicalRepository interface {
	GetOpenClassical(startsAt string) (*database.OpenClassical, error)
	UpdateOpenClassicalResult(update *database.OpenClassicalPairingUpdate) (*database.OpenClassical, error)
}

type SubmitResultsRequest struct {
	Region          string   `json:"region"`
	Section         string   `json:"section"`
	Round           int      `json:"-"`
	GameUrl         string   `json:"gameUrl"`
	White           string   `json:"white"`
	Black           string   `json:"black"`
	Result          string   `json:"result"`
	ReportOppponent bool     `json:"reportOpponent"`
	Notes           string   `json:"notes"`
	ScreenshotsData []string `json:"screenshotsData,omitempty"`
	Verified        bool     `json:"-"`
}

type LichessGameResponse struct {
	Status  string `json:"status"`
	Winner  string `json:"winner"`
	Players struct {
		White struct {
			Username string `json:"userId"`
		} `json:"white"`
		Black struct {
			Username string `json:"userId"`
		} `json:"black"`
	} `json:"players"`
}

type ChesscomGameResponse struct {
	Game struct {
		PgnHeaders struct {
			White  string `json:"white"`
			Black  string `json:"black"`
			Result string `json:"result"`
		} `json:"pgnHeaders"`
	} `json:"game"`
}

func main() {
	lambda.Start(Handler)
}

func Handler(ctx context.Context, event api.Request) (api.Response, error) {
	log.SetRequestId(event.RequestContext.RequestID)
	log.Infof("Event: %#v", event)

	info := api.GetUserInfo(event)
	if info.Username == "" {
		return api.Failure(errors.New(403, "Invalid request: not signed in", "")), nil
	}

	request := &SubmitResultsRequest{Verified: false}
	if err := json.Unmarshal([]byte(event.Body), request); err != nil {
		err = errors.Wrap(400, "Invalid request: unable to unmarshal request body", "", err)
		return api.Failure(err), nil
	}

	if err := getGameUrl(request); err != nil {
		return api.Failure(err), nil
	}

	if err := checkRequest(request); err != nil {
		return api.Failure(err), nil
	}

	openClassical, err := repository.GetOpenClassical(database.CurrentLeaderboard)
	if err != nil {
		return api.Failure(err), nil
	}

	update, err := getPairingUpdate(openClassical, request)
	if err != nil {
		return api.Failure(err), nil
	}

	if len(request.ScreenshotsData) > 0 {
		keys, err := uploadScreenshots(openClassical, update, request.ScreenshotsData)
		if err != nil {
			return api.Failure(err), nil
		}
		update.Pairing.Screenshots = keys
	}

	openClassical, err = repository.UpdateOpenClassicalResult(update)
	if err != nil {
		return api.Failure(err), nil
	}

	return api.Success(openClassical), nil
}

func checkRequest(request *SubmitResultsRequest) error {
	if strings.TrimSpace(request.Region) == "" {
		return errors.New(400, "Invalid request: region is required", "")
	}
	if strings.TrimSpace(request.Section) == "" {
		return errors.New(400, "Invalid request: section is required", "")
	}
	if strings.TrimSpace(request.White) == "" {
		return errors.New(400, "Invalid request: white is required", "")
	}
	if strings.TrimSpace(request.Black) == "" {
		return errors.New(400, "Invalid request: black is required", "")
	}
	if strings.TrimSpace(request.Result) == "" {
		return errors.New(400, "Invalid request: result is required", "")
	}
	return nil
}

// Returns the pairing update for the given open classical and result request.
func getPairingUpdate(openClassical *database.OpenClassical, request *SubmitResultsRequest) (*database.OpenClassicalPairingUpdate, error) {
	section, ok := openClassical.Sections[fmt.Sprintf("%s_%s", request.Region, request.Section)]
	if !ok {
		return nil, errors.New(400, fmt.Sprintf("Invalid request: region/section combo `%s/%s` does not exist", request.Region, request.Section), "")
	}
	white := strings.ToLower(request.White)
	black := strings.ToLower(request.Black)

	roundIdx := len(section.Rounds) - 1
	request.Round = roundIdx + 1

	round := section.Rounds[roundIdx]
	for idx, pairing := range round.Pairings {
		if strings.ToLower(pairing.White.LichessUsername) == white && strings.ToLower(pairing.Black.LichessUsername) == black {
			return &database.OpenClassicalPairingUpdate{
				Region:       request.Region,
				Section:      request.Section,
				Round:        roundIdx,
				PairingIndex: idx,
				Pairing: &database.OpenClassicalPairing{
					White:          pairing.White,
					Black:          pairing.Black,
					Result:         request.Result,
					GameUrl:        request.GameUrl,
					Verified:       request.Verified,
					ReportOpponent: request.ReportOppponent,
					Notes:          request.Notes,
				},
			}, nil
		}
	}
	return nil, errors.New(400, fmt.Sprintf("Invalid request: round %d does not contain a pairing for %s (white) vs %s (black)", roundIdx+1, request.White, request.Black), "")
}

func getScreenshotKey(openClassical *database.OpenClassical, update *database.OpenClassicalPairingUpdate, index int) string {
	return fmt.Sprintf(
		"/open-classical/%s/%s/%s/r%d/%s_%s_%d",
		openClassical.StartMonth,
		update.Region,
		update.Section,
		update.Round+1,
		strings.ToLower(update.Pairing.White.LichessUsername),
		strings.ToLower(update.Pairing.Black.LichessUsername),
		index,
	)
}

func uploadScreenshots(openClassical *database.OpenClassical, update *database.OpenClassicalPairingUpdate, screenshotsData []string) ([]string, error) {
	keys := make([]string, 0, len(screenshotsData))
	for i, data := range screenshotsData {
		if strings.TrimSpace(data) == "" {
			continue
		}
		key := getScreenshotKey(openClassical, update, i+1)
		if err := mediaStore.UploadImage(key, data); err != nil {
			return nil, err
		}
		keys = append(keys, key)
	}
	return keys, nil
}

func getGameUrl(request *SubmitResultsRequest) error {
	if request.GameUrl == "" {
		return nil
	}

	if strings.HasPrefix(request.GameUrl, "https://lichess.org/") {
		return getLichessGame(request)
	}

	if strings.HasPrefix(request.GameUrl, "https://www.chess.com/") {
		return getChesscomGame(request)
	}

	return nil
}

func getLichessGame(request *SubmitResultsRequest) error {
	gameId := lichessGameId(request.GameUrl)
	if gameId == "" {
		return nil
	}

	log.Debugf("Fetching Lichess game with ID %q\n", gameId)
	resp, err := fetchLichessGame(gameId)
	if err != nil {
		log.Errorf("Failed to get Lichess game: %v", err)
		return nil
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		log.Errorf("Lichess game returned status %d", resp.StatusCode)
		return nil
	}

	var game LichessGameResponse
	if err = json.NewDecoder(resp.Body).Decode(&game); err != nil {
		log.Errorf("Failed to unmarshal Lichess response: %v", err)
		return nil
	}

	if request.White != "" && !strings.EqualFold(request.White, game.Players.White.Username) {
		return errors.New(400, fmt.Sprintf("Invalid request: provided game has white %q but form specified white %q", game.Players.White.Username, request.White), "")
	}
	if request.Black != "" && !strings.EqualFold(request.Black, game.Players.Black.Username) {
		return errors.New(400, fmt.Sprintf("Invalid request: provided game has black %q but form specified black %q", game.Players.Black.Username, request.Black), "")
	}

	request.White = game.Players.White.Username
	request.Black = game.Players.Black.Username
	switch game.Winner {
	case "white":
		if request.Result != "" && request.Result != "1-0" {
			return errors.New(400, fmt.Sprintf("Invalid request: provided game has result %q but form specified result %q", "1-0", request.Result), "")
		}
		request.Result = "1-0"
	case "black":
		if request.Result != "" && request.Result != "0-1" {
			return errors.New(400, fmt.Sprintf("Invalid request: provided game has result %q but form specified result %q", "0-1", request.Result), "")
		}
		request.Result = "0-1"
	default:
		if request.Result != "" && request.Result != "1/2-1/2" {
			return errors.New(400, fmt.Sprintf("Invalid request: provided game has result %q but form specified result %q", "1/2-1/2", request.Result), "")
		}
		request.Result = "1/2-1/2"
	}
	request.Verified = true
	return nil
}

// lichessGameId extracts the game ID from a Lichess game URL. It supports both
// the current format (https://lichess.org/game/{id}) and the legacy format
// (https://lichess.org/{id}), with or without a trailing color, move anchor or
// query string. Player-specific 12-character IDs are truncated to the 8-character
// game ID, since the API returns 404 for the longer form. Returns an empty string
// if no game ID can be found.
func lichessGameId(gameUrl string) string {
	u, err := url.Parse(strings.TrimSpace(gameUrl))
	if err != nil {
		return ""
	}

	segments := make([]string, 0, 3)
	for _, s := range strings.Split(u.Path, "/") {
		if s != "" {
			segments = append(segments, s)
		}
	}
	if len(segments) > 0 && segments[0] == "game" {
		segments = segments[1:]
	}
	if len(segments) == 0 {
		return ""
	}

	gameId := segments[0]
	if len(gameId) > 8 {
		gameId = gameId[:8]
	}
	return gameId
}

func getChesscomGame(request *SubmitResultsRequest) error {
	gameId := strings.TrimPrefix(request.GameUrl, "https://www.chess.com/game/live/")
	gameId = strings.TrimPrefix(gameId, "https://www.chess.com/live/game/")
	if gameId == "" {
		return nil
	}

	log.Debugf("Fetching Chesscom game with ID %q\n", gameId)
	resp, err := http.Get(fmt.Sprintf("https://www.chess.com/callback/live/game/%s", gameId))
	if err != nil {
		log.Errorf("Failed to get Chesscom game: %v", err)
		return nil
	}
	defer resp.Body.Close()
	if resp.StatusCode != 200 {
		log.Errorf("Chesscom game returned status %d", resp.StatusCode)
		return nil
	}

	var game ChesscomGameResponse
	if err = json.NewDecoder(resp.Body).Decode(&game); err != nil {
		log.Errorf("Failed to unmarshal Chesscom response: %v", err)
		return nil
	}

	if request.Result != "" && request.Result != game.Game.PgnHeaders.Result {
		return errors.New(400, fmt.Sprintf("Invalid request: provided game has result %q but form specified result %q", game.Game.PgnHeaders.Result, request.Result), "")
	}

	request.Result = game.Game.PgnHeaders.Result
	request.Verified = true
	return nil
}

// fetchLichessGame requests one game from the Lichess API, sending ChessDojo's API
// token when one is configured.
func fetchLichessGame(gameId string) (*http.Response, error) {
	req, err := http.NewRequestWithContext(context.Background(), http.MethodGet, fmt.Sprintf("https://lichess.org/api/game/%s", gameId), nil)
	if err != nil {
		return nil, err
	}
	if token := lichessAPIToken(); token != "" {
		req.Header.Set("Authorization", "Bearer "+token)
	}
	return lichessHTTPClient.Do(req)
}

// fetchLichessAPIToken loads ChessDojo's Lichess API token from Secrets Manager and
// caches it for the life of the process. A missing token is not fatal: the request
// continues anonymously.
func fetchLichessAPIToken() string {
	lichessTokenOnce.Do(func() {
		secretID := fmt.Sprintf("chess-dojo-%s-lichessApiToken", os.Getenv("stage"))
		client := secretsmanager.New(session.Must(session.NewSession()))
		result, err := client.GetSecretValue(&secretsmanager.GetSecretValueInput{
			SecretId: new(secretID),
		})
		if err != nil || result.SecretString == nil || *result.SecretString == "" {
			log.Errorf("Failed to get the Lichess API token: %v", err)
			return
		}
		cachedLichessAPIToken = *result.SecretString
	})
	return cachedLichessAPIToken
}
