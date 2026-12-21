import { useCallback, useRef, useState } from 'react';
import { AssessmentResponse, nextArea, nextPuzzleRating, TestKind } from './assessment/model';
import { AssessmentPack, AssessmentPuzzle, loadPack, pickPuzzle } from './assessment/selection';

/**
 * The board plays the opponent's first move this long after the puzzle appears
 * (the solitaire board's default). The Forger starts its clock at that move, so the
 * test does too, and its times compare with Dojoers' Forger times.
 */
/** The opponent's move is shown for this long before the visitor's time starts. */
export const OPPONENT_MOVE_MS = 500;

export type AssessmentPhase = 'idle' | 'loading' | 'playing' | 'done';

/** What happened on the current puzzle, once something has. */
export type PuzzleOutcome = 'solved' | 'missed';

export interface UseAssessmentResponse {
    phase: AssessmentPhase;
    /** The test being taken, or the last one started. */
    test: TestKind;
    puzzle?: AssessmentPuzzle;
    /** 0-based index of the current puzzle. */
    index: number;
    outcome?: PuzzleOutcome;
    responses: AssessmentResponse[];
    /** The answer to the current puzzle, once it is solved or missed. */
    lastResponse?: AssessmentResponse;
    loadFailed: boolean;
    start: (test: TestKind) => Promise<void>;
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
    onFinish: (test: TestKind, responses: AssessmentResponse[]) => void;
}): UseAssessmentResponse {
    const [phase, setPhase] = useState<AssessmentPhase>('idle');
    const [puzzle, setPuzzle] = useState<AssessmentPuzzle>();
    const [outcome, setOutcome] = useState<PuzzleOutcome>();
    const [responses, setResponses] = useState<AssessmentResponse[]>([]);
    const [loadFailed, setLoadFailed] = useState(false);
    const [test, setTest] = useState<TestKind>('middlegames');
    const testRef = useRef<TestKind>('middlegames');
    const packs = useRef<Partial<Record<TestKind, AssessmentPack>>>({});
    const shownAt = useRef(0);

    const show = useCallback(
        (answers: AssessmentResponse[]) => {
            const current = testRef.current;
            const pack = packs.current[current];
            const area = nextArea(answers, current);
            const next =
                area && pack
                    ? pickPuzzle(
                          pack,
                          area,
                          nextPuzzleRating(answers, current),
                          answers.map((answer) => answer.puzzleId),
                      )
                    : undefined;
            if (!next) {
                setPhase('done');
                setPuzzle(undefined);
                onFinish(current, answers);
                return;
            }
            setOutcome(undefined);
            setPuzzle(next);
            shownAt.current = Date.now();
        },
        [onFinish],
    );

    const start = useCallback(
        async (next: TestKind) => {
            testRef.current = next;
            setTest(next);
            setLoadFailed(false);
            setPhase('loading');
            try {
                packs.current[next] ??= await loadPack(next);
            } catch {
                setLoadFailed(true);
                setPhase('idle');
                return;
            }
            setResponses([]);
            setPhase('playing');
            show([]);
        },
        [show],
    );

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
        test,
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
