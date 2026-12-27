import { tacticsRunSchema } from '@jackstenglein/chess-dojo-common/src/lead/tactics';
import { beforeEach, describe, expect, it } from 'vitest';
import { AssessmentResponse } from './assessment/model';
import { tacticsRun, tacticsVisitorId } from './tacticsRun';

const answer = (area: AssessmentResponse['area'], solved: boolean): AssessmentResponse => ({
    area,
    puzzleId: `${area}-${solved ? 'a' : 'b'}`,
    rating: 1200,
    solverMoves: 2,
    solved,
    seconds: 13.37,
    referenceSeconds: 20.04,
});

beforeEach(() => localStorage.clear());

describe('tactics runs', () => {
    it('keeps one visitor id per browser', () => {
        const first = tacticsVisitorId();
        expect(first).toMatch(/^[A-Za-z0-9-]{8,64}$/);
        expect(tacticsVisitorId()).toBe(first);
    });

    it('sends a run the lead service accepts, with the rating shown and every answer', () => {
        const responses = [answer('endgames', true), answer('endgames', false)];
        const run = tacticsRun('endgames', responses);
        expect(tacticsRunSchema.safeParse(run).success).toBe(true);
        expect(run.visitorId).toBe(tacticsVisitorId());
        expect(run.answers).toHaveLength(2);
        expect(run.answers[0]).toMatchObject({ seconds: 13.4, referenceSeconds: 20 });
        expect(run.areas).toBeUndefined();
    });

    it('includes the themes and mates ratings for Middlegames', () => {
        const run = tacticsRun('middlegames', [answer('themes', true), answer('mates', false)]);
        expect(tacticsRunSchema.safeParse(run).success).toBe(true);
        expect(Object.keys(run.areas ?? {}).sort()).toEqual(['mates', 'themes']);
    });
});
