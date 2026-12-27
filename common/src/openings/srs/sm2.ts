import { OpeningSrsCard } from '../database';
import { SrsModule } from './types';

/** Default starting ease factor (SM-2). */
export const SM2_DEFAULT_EASE = 2.5;

/** Minimum ease factor (SM-2). */
export const SM2_MIN_EASE = 1.3;

export interface Sm2Options {
    /** Starting ease for new cards. Defaults to 2.5. */
    defaultEase?: number;
    /** Floor for ease. Defaults to 1.3. */
    minEase?: number;
}

function addDays(now: Date, days: number): string {
    const next = new Date(now.getTime());
    next.setUTCDate(next.getUTCDate() + days);
    return next.toISOString();
}

/**
 * Classic SuperMemo 2 scheduling.
 * Quality < 3 resets the repetition streak (lapse); quality ≥ 3 advances the interval.
 */
export function createSm2Module(options: Sm2Options = {}): SrsModule {
    const defaultEase = options.defaultEase ?? SM2_DEFAULT_EASE;
    const minEase = options.minEase ?? SM2_MIN_EASE;

    const createCard: SrsModule['createCard'] = ({ pk, fen, now = new Date() }) => {
        const iso = now.toISOString();
        return {
            pk,
            fen,
            ease: defaultEase,
            intervalDays: 0,
            dueAt: iso,
            reps: 0,
            lapses: 0,
            updatedAt: iso,
        };
    };

    const getDue: SrsModule['getDue'] = (cards, now = new Date()) => {
        const nowMs = now.getTime();
        return cards
            .filter((card) => Date.parse(card.dueAt) <= nowMs)
            .slice()
            .sort((a, b) => Date.parse(a.dueAt) - Date.parse(b.dueAt));
    };

    const schedule: SrsModule['schedule'] = (card, rating, now = new Date()) => {
        const updatedAt = now.toISOString();

        // Ease update (SM-2): EF' = EF + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
        const easeDelta = 0.1 - (5 - rating) * (0.08 + (5 - rating) * 0.02);
        const ease = Math.max(minEase, card.ease + easeDelta);

        if (rating < 3) {
            return {
                ...card,
                ease,
                intervalDays: 1,
                dueAt: addDays(now, 1),
                reps: 0,
                lapses: card.lapses + 1,
                updatedAt,
            } satisfies OpeningSrsCard;
        }

        let intervalDays: number;
        const reps = card.reps + 1;
        if (reps === 1) {
            intervalDays = 1;
        } else if (reps === 2) {
            intervalDays = 6;
        } else {
            intervalDays = Math.max(1, Math.round(card.intervalDays * ease));
        }

        return {
            ...card,
            ease,
            intervalDays,
            dueAt: addDays(now, intervalDays),
            reps,
            lapses: card.lapses,
            updatedAt,
        } satisfies OpeningSrsCard;
    };

    return { createCard, getDue, schedule };
}
