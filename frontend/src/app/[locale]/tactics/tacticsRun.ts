import { axiosService } from '@/api/axiosService';
import { TacticsRun } from '@jackstenglein/chess-dojo-common/src/lead/tactics';
import { getAttribution } from '../class/classLead';
import { AssessmentResponse, estimate, TestKind } from './assessment/model';

const VISITOR_KEY = 'tacticsAssessment.visitor';

/** A random id of letters, digits and dashes. */
function randomId(): string {
    if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) {
        return crypto.randomUUID();
    }
    return `${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`;
}

/**
 * This browser's id for the visitor, made on first use and kept. Their runs and their
 * guide request both carry it, so runs can be matched to an email once one is given.
 */
export function tacticsVisitorId(): string {
    try {
        const saved = localStorage.getItem(VISITOR_KEY);
        if (saved && /^[A-Za-z0-9-]{8,64}$/.test(saved)) {
            return saved;
        }
        const id = randomId();
        localStorage.setItem(VISITOR_KEY, id);
        return id;
    } catch {
        return randomId();
    }
}

/** The run to send for a finished test: the rating shown and every answer. */
export function tacticsRun(test: TestKind, responses: AssessmentResponse[]): TacticsRun {
    const result = estimate(responses, test);
    const areas =
        test === 'middlegames'
            ? Object.fromEntries(
                  Object.entries(result.areas).map(([area, value]) => [area, value.rating]),
              )
            : undefined;
    return {
        visitorId: tacticsVisitorId(),
        // Starts with the time, so runs sort by when they finished.
        runId: `${Date.now().toString(36)}-${randomId()}`.slice(0, 64),
        test,
        rating: result.overall.rating,
        sd: result.overall.sd,
        areas,
        answers: responses.map((response) => ({
            area: response.area,
            puzzleId: response.puzzleId,
            rating: response.rating,
            solverMoves: response.solverMoves,
            solved: response.solved,
            seconds: Math.round(response.seconds * 10) / 10,
            referenceSeconds:
                response.referenceSeconds === undefined
                    ? undefined
                    : Math.round(response.referenceSeconds * 10) / 10,
        })),
        attribution: getAttribution(),
    };
}

/**
 * Saves a finished run with the lead service, email or not. Best effort: the visitor
 * sees their result either way, so a failure is only logged.
 */
export function submitTacticsRun(test: TestKind, responses: AssessmentResponse[]): void {
    axiosService
        .post('/public/tactics-assessment/run', tacticsRun(test, responses), {
            functionName: 'saveTacticsRun',
        })
        .catch(() => undefined);
}
