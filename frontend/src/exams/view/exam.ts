import { Chess, Move } from '@jackstenglein/chess';
import { getCohortRangeInt } from '@jackstenglein/chess-dojo-common/src/database/cohort';
import { Exam, ExamAnswer, ExamType } from '@jackstenglein/chess-dojo-common/src/database/exam';
import {
    getPuzzleOverview,
    PROVISIONAL_PUZZLE_RATING_DEVIATION,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import { useEffect } from 'react';
import { useApi } from '../../api/Api';
import { useRequest } from '../../api/Request';
import { isCohortInRange, isCohortLess, User } from '../../database/user';

/**
 * Fetches the exam and current user's answer based on the current page's
 * params. The page is expected to have type and id params.
 * @returns The type, id, request, exam and answer.
 */
export function useExam({ type, id }: { type: ExamType; id: string }) {
    const api = useApi();
    const request = useRequest<{ exam: Exam; answer?: ExamAnswer }>();

    useEffect(() => {
        if (!request.isSent() && type && id) {
            request.onStart();
            api.getExam(type, id)
                .then((resp) => {
                    request.onSuccess(resp.data);
                })
                .catch((err) => {
                    request.onFailure(err);
                });
        }
    }, [request, type, id, api]);

    return {
        request,
        type,
        id,
        exam: request.data?.exam,
        answer: request.data?.answer,
    };
}

/**
 * Returns the cohort range that is used to calculate the best fit line
 * of the exam. This is the exam's recommended cohort range +-100.
 * @param examRange The exam cohort range.
 * @returns The best fit cohort range.
 */
export function getBestFitCohortRange(examRange: string): string {
    let [minCohort, maxCohort] = getCohortRangeInt(examRange);
    minCohort = Math.max(0, minCohort - 100);
    maxCohort += 100;

    if (maxCohort === Infinity) {
        return `${minCohort}+`;
    }
    return `${minCohort}-${maxCohort}`;
}

export function getMoveDescription({
    found,
    score,
    altFound,
}: {
    found?: boolean;
    score?: number;
    altFound?: boolean;
}): string {
    if (found) {
        if (score) {
            return `Great job finding this move! You earned ${score} point${score !== 1 ? 's' : ''}.`;
        }
        return `You found this move, but it's worth 0 points.`;
    }

    if (altFound) {
        if (score) {
            return `You found an alternative to this move. You earned ${score} point${score !== 1 ? 's' : ''}.`;
        }
        return `You found an alternative to this move, but it's worth 0 points.`;
    }

    if (score) {
        return `You didn't find this move and lost ${score} point${score !== 1 ? 's' : ''}.`;
    }
    return `You didn't find this move, but it's worth 0 points.`;
}

/**
 * Returns the starting position FEN from the given PGN.
 * @param pgn The PGN to get the FEN for.
 */
export function getFen(pgn: string): string {
    const fenIndex = pgn.indexOf('[FEN "');
    const endFenIndex = pgn.indexOf('"]', fenIndex);
    return pgn.substring(fenIndex, endFenIndex).replace('[FEN "', '');
}

/**
 * Returns the starting orientation from the given PGN.
 * @param pgn The PGN to get the orientation for.
 */
export function getOrientation(pgn: string): 'white' | 'black' {
    const fen = getFen(pgn);
    const tokens = fen.split(' ');
    const color = tokens[1];
    if (color === 'b') {
        return 'black';
    }
    return 'white';
}

/**
 * Returns the Event header from the given PGN.
 * @param pgn The PGN to get the Event header from.
 */
export function getEventHeader(pgn: string): string {
    const eventIndex = pgn.indexOf('[Event "');
    if (eventIndex < 0) {
        return '';
    }
    const endEventIndex = pgn.indexOf('"]', eventIndex);
    if (endEventIndex < 0) {
        return '';
    }
    return pgn.substring(eventIndex, endEventIndex).replace('[Event "', '');
}

/**
 * Adds extra variations present in the given answer but not the solution to the solution.
 * Each move in the extra variation has its userData.extra field set to true.
 * @param answer The user's answer to the tactics test.
 * @param currentSolutionMove The current move to start from in the solution.
 * @param solution The solution's Chess instance.
 */
export function addExtraVariation(
    answer: Move[],
    currentSolutionMove: Move | null,
    solution: Chess,
) {
    for (const move of answer) {
        if (move.variations.length > 0) {
            for (const variation of move.variations) {
                addExtraVariation(variation, currentSolutionMove, solution);
            }
        }

        let existingMove = solution.move(move.san, {
            previousMove: currentSolutionMove,
            existingOnly: true,
            skipSeek: true,
        });
        if (!existingMove) {
            existingMove = solution.move(move.san, {
                previousMove: currentSolutionMove,
                skipSeek: true,
            });
            if (!existingMove) {
                // This only happens if the user's answer has an invalid move.
                // IE: the test changed since they took it. In that case, we break, since
                // none of the following moves can be valid either.
                break;
            }

            existingMove.userData = {
                extra: true,
            };
        }
        currentSolutionMove = existingMove;
    }
}

export interface TacticsRating {
    /** The user's overall tactics rating. */
    overall: number;

    /** A list of components making up the tactics rating. */
    components: TacticsRatingComponent[];
}

export interface TacticsRatingComponent {
    /** The name of the component. */
    name: string;
    /** The user's rating for this specific component. If negative, the user doesn't have a rating for this component. */
    rating: number;
    /** Whether the rating is provisional. */
    provisional?: boolean;
    /** A description of the component to be displayed to users. */
    description: string;
    /** Link relevant to this component */
    link?: string;
    /** Number of tests used to calculate this rating */
    examCount?: number;
}

/**
 * Converts a Dojo Rush all-time best score into a Dojo tactics rating.
 * Scores up to 23 (all cohorts below 2000, up through 1900-2000 midpoint 1950)
 * remain linear at 100 points per puzzle (`Math.max(0, score * 100 - 350)`).
 * Above 23, the upper end tapers cleanly through 35 -> 2400 (+37.5/puzzle) and
 * 40 -> 2750 (+70/puzzle) so top scores don't inflate into the 3000s.
 *
 * @param score The user's best Dojo Rush score.
 * @returns The corresponding Dojo Rush tactics rating.
 */
export function dojoRushScoreToRating(score: number): number {
    if (score <= 23) {
        return Math.max(0, score * 100 - 350);
    }
    if (score <= 35) {
        return Math.round(1950 + (score - 23) * 37.5);
    }
    return Math.round(2400 + (score - 35) * 70);
}

/**
 * Calculates the user's tactics rating.
 *
 * @param user The user to calculate the tactics rating for.
 * @param dojoRushBestScore The user's all-time best Dojo Rush score, if they have completed a run.
 * @returns The user's tactics rating.
 */
export function calculateTacticsRating(user: User, dojoRushBestScore?: number): TacticsRating {
    const rating: TacticsRating = {
        overall: 0,
        components: [],
    };

    if (isCohortLess(user.dojoCohort, '2100-2200')) {
        const overview = getPuzzleOverview(user, 'mate');
        rating.components.push({
            name: 'Checkmate Puzzles',
            rating: overview.rating,
            provisional: overview.ratingDeviation >= PROVISIONAL_PUZZLE_RATING_DEVIATION,
            description: 'Your rating on the checkmate puzzles',
            link: '/puzzles/checkmate',
        });
    }

    rating.components.push({
        name: 'Dojo Rush',
        rating: dojoRushBestScore !== undefined ? dojoRushScoreToRating(dojoRushBestScore) : -1,
        description: 'Based on your all-time best score on Dojo Rush',
        link: '/puzzles/rush',
    });

    rating.components.push(...getExamRating(user, ExamType.Tactics));

    const countedComponents = rating.components.filter((c) => c.rating >= 0);
    if (countedComponents.length > 0) {
        rating.overall =
            countedComponents.reduce((sum, c) => sum + c.rating, 0) / countedComponents.length;
    }

    return rating;
}

/**
 * Gets the exam rating component for the given user.
 * @param user The user to get the rating component for.
 * @param examType The type of exam to get the rating for.
 * @returns The exam rating component.
 */
function getExamRating(user: User, examType: ExamType): TacticsRatingComponent[] {
    const numberOfExams = 3;
    const countedExams = Object.values(user.exams || {})
        .filter(
            (e) =>
                e.examType === examType &&
                // If a user is not in the cohort range for a series of tests,
                // we don't count it, as it could potentially give them an inflated/deflated score.
                isCohortInRange(user.dojoCohort, getBestFitCohortRange(e.cohortRange)),
        )
        .sort((lhs, rhs) => rhs.createdAt.localeCompare(lhs.createdAt))
        .slice(0, numberOfExams);

    if (isCohortLess(user.dojoCohort, '2100-2200')) {
        let rating = -1;
        if (countedExams.length > 0) {
            rating = countedExams.reduce((sum, e) => sum + e.rating, 0) / countedExams.length;
        }

        return [
            {
                name: `${displayExamType(examType)}s`,
                rating,
                description: `The average of the 3 most recent ${displayExamType(examType)} ratings. Only tests within the proper cohort range are counted.`,
                link: linkToExamType(examType),
                examCount: countedExams.length,
            },
        ];
    }

    return [
        {
            name: 'Test 1',
            rating: countedExams[0]?.rating ?? -1,
            description: `The most recent ${displayExamType(examType)} rating. Only tests within the proper cohort range are counted.`,
        },
        {
            name: 'Test 2',
            rating: countedExams[1]?.rating ?? -1,
            description: `The second-most recent ${displayExamType(examType)} rating. Only tests within the proper cohort range are counted.`,
        },
        {
            name: 'Test 3',
            rating: countedExams[2]?.rating ?? -1,
            description: `The third-most recent ${displayExamType(examType)} rating. Only tests within the proper cohort range are counted.`,
        },
    ];
}

/**
 * Returns URL to the particular exam
 */
function linkToExamType(examType: ExamType): string {
    switch (examType) {
        case ExamType.Tactics:
            return '/tests/tactics';
        case ExamType.Polgar:
            return '/tests/checkmate';
        case ExamType.Endgame:
            return '/tests/endgame';
    }
}

/**
 * Returns a UI display string for the given exam type.
 * @param examType The exam type to display.
 */
function displayExamType(examType: ExamType): string {
    switch (examType) {
        case ExamType.Tactics:
            return 'Tactics Test';
        case ExamType.Polgar:
            return 'Checkmate Test';
        case ExamType.Endgame:
            return 'Endgame Test';
    }
}
