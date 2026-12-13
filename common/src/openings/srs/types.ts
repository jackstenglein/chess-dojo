import { OpeningSrsRating } from '../api';
import { OpeningSrsCard } from '../database';

/** An SRS review rating (SM-2 quality 0–5). */
export type SrsRating = OpeningSrsRating;

/** Card fields owned by the SRS module (persisted on `{stage}-openings-srs`). */
export type SrsCard = OpeningSrsCard;

/**
 * Swappable spaced-repetition engine for Openings drills.
 * Algorithms and parameters can change without rewriting Openings UI.
 */
export interface SrsModule {
    /** Creates a new card for a repertoire position (due immediately). */
    createCard(params: { pk: string; fen: string; now?: Date }): SrsCard;

    /** Returns cards whose `dueAt` is at or before `now`, ordered soonest-first. */
    getDue(cards: readonly SrsCard[], now?: Date): SrsCard[];

    /**
     * Schedules the next review from a 0–5 quality rating.
     * Returns a new card object; does not mutate the input.
     */
    schedule(card: SrsCard, rating: SrsRating, now?: Date): SrsCard;
}
