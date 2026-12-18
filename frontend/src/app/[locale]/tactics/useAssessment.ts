import { useCallback, useRef, useState } from 'react';
import { AssessmentResponse, nextArea, nextPuzzleRating } from './assessment/model';
import { AssessmentPack, AssessmentPuzzle, loadPack, pickPuzzle } from './assessment/selection';

/**
 * The board plays the opponent's first move this long after the puzzle appears
 * (the solitaire board's default). The Forger starts its clock at that move, so the
 * test does too, and its times compare with Dojoers' Forger times.
 */
const OPPONENT_MOVE_MS = 500;

export type AssessmentPhase = 'idle' | 'loading' | 'playing' | 'done';

/** What happened on the current puzzle, once something has. */
export type PuzzleOutcome = 'solved' | 'missed';

export interface UseAssessmentResponse {
    phase: AssessmentPhase;
    puzzle?: AssessmentPuzzle;
    /** 0-based index of the current puzzle. */
    index: number;
    outcome?: PuzzleOutcome;
    responses: AssessmentResponse[];
    /** The answer to the current puzzle, once it is solved or missed. */
    lastResponse?: AssessmentResponse;
    loadFailed: boolean;
    start: () => Promise<void>;
    /** The visitor found the whole solution. */
    solve: () => void;
    /** The visitor played a wrong move or gave up. */
    miss: () => void;
    /** Moves on to the next puzzle, or finishes the test after the last. */
    next: () => void;
    /** Leaves the test without a result. */
    quit: () => void;
}

/**
 * Runs the test: picks each puzzle from the visitor's answers so far, and times
 * each one from the moment it is shown until it is solved or missed.
 */
export function useAssessment({
    onFinish,
}: {
    onFinish: (responses: AssessmentResponse[]) => void;
}): UseAssessmentResponse {
    const [phase, setPhase] = useState<AssessmentPhase>('idle');
    const [puzzle, setPuzzle] = useState<AssessmentPuzzle>();
    const [outcome, setOutcome] = useState<PuzzleOutcome>();
    const [responses, setResponses] = useState<AssessmentResponse[]>([]);
    const [loadFailed, setLoadFailed] = useState(false);
    const pack = useRef<AssessmentPack>(undefined);
    const shownAt = useRef(0);

    const show = useCallback(
        (answers: AssessmentResponse[]) => {
            const area = nextArea(answers);
            const next =
                area && pack.current
                    ? pickPuzzle(
                          pack.current,
                          area,
                          nextPuzzleRating(answers),
                          answers.map((answer) => answer.puzzleId),
                      )
                    : undefined;
            if (!next) {
                setPhase('done');
                setPuzzle(undefined);
                onFinish(answers);
                return;
            }
            setOutcome(undefined);
            setPuzzle(next);
            shownAt.current = Date.now();
        },
        [onFinish],
    );

    const start = useCallback(async () => {
        setLoadFailed(false);
        setPhase('loading');
        try {
            pack.current ??= await loadPack();
        } catch {
            setLoadFailed(true);
            setPhase('idle');
            return;
        }
        setResponses([]);
        setPhase('playing');
        show([]);
    }, [show]);

    const record = useCallback(
        (solved: boolean) => {
            if (!puzzle || outcome) {
                return;
            }
            const response: AssessmentResponse = {
                area: puzzle.area,
                puzzleId: puzzle.id,
                rating: puzzle.rating,
                solverMoves: puzzle.solverMoves,
                referenceSeconds: puzzle.referenceSeconds,
                solved,
                seconds: Math.max(
                    0.1,
                    Math.round((Date.now() - shownAt.current - OPPONENT_MOVE_MS) / 100) / 10,
                ),
            };
            setOutcome(solved ? 'solved' : 'missed');
            setResponses((previous) => [...previous, response]);
        },
        [puzzle, outcome],
    );

    const next = useCallback(() => {
        show(responses);
    }, [show, responses]);

    const quit = useCallback(() => {
        setPhase('idle');
        setPuzzle(undefined);
        setResponses([]);
    }, []);

    return {
        phase,
        puzzle,
        index: outcome ? responses.length - 1 : responses.length,
        outcome,
        responses,
        lastResponse: outcome ? responses.at(-1) : undefined,
        loadFailed,
        start,
        solve: () => record(true),
        miss: () => record(false),
        next,
        quit,
    };
}
