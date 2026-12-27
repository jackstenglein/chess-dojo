import { z } from 'zod';
import { REACTION_TYPES } from '../reactions/reactions';
import { DailyMixMember, getDailyMixSetSchema } from './dailyMix';

/** The most characters a comment can have. */
export const DAILY_MIX_COMMENT_LENGTH = 2000;

/** Verifies a new comment on a set. */
export const createDailyMixCommentSchema = getDailyMixSetSchema.extend({
    text: z.string().trim().min(1).max(DAILY_MIX_COMMENT_LENGTH),
});
export type CreateDailyMixCommentRequest = z.infer<typeof createDailyMixCommentSchema>;

/** Verifies a request to delete a comment. */
export const deleteDailyMixCommentSchema = getDailyMixSetSchema.extend({ id: z.uuid() });
export type DeleteDailyMixCommentRequest = z.infer<typeof deleteDailyMixCommentSchema>;

/** Verifies everything the member thinks of a comment. It replaces what they chose before. */
export const reactToDailyMixCommentSchema = deleteDailyMixCommentSchema.extend({
    upvoted: z.boolean(),
    types: z.array(z.enum(REACTION_TYPES)).max(REACTION_TYPES.length),
});
export type ReactToDailyMixCommentRequest = z.infer<typeof reactToDailyMixCommentSchema>;

/** What one member thinks of a comment. */
export interface DailyMixReaction {
    displayName: string;
    upvoted: boolean;
    types: string[];
}

/** A comment on a set. */
export interface DailyMixComment extends DailyMixMember {
    id: string;
    text: string;
    /** When it was written, in ISO format. */
    createdAt: string;
    /** The reactions and upvotes, by username. */
    reactions: Record<string, DailyMixReaction>;
}

/** Counts the upvotes of a comment. */
export function countUpvotes({ reactions }: Pick<DailyMixComment, 'reactions'>): number {
    return Object.values(reactions).filter((r) => r.upvoted).length;
}

/** Sorts comments: most upvotes first, then the newest. */
export function sortDailyMixComments(comments: DailyMixComment[]): DailyMixComment[] {
    return [...comments].sort(
        (a, b) => countUpvotes(b) - countUpvotes(a) || b.createdAt.localeCompare(a.createdAt),
    );
}
