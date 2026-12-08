import { z } from 'zod';
import { dojoCohorts } from '../database/cohort';
import { SubscriptionTier } from '../database/user';

/** The partition key shared by every What's New card. */
export const WHATS_NEW_TYPE = 'WHATS_NEW';

/** The partition key of the per-card view and click counts. */
export const WHATS_NEW_STATS_TYPE = 'WHATS_NEW_STATS';

/** The prefix of the partition key holding one member's views and clicks. */
export const WHATS_NEW_EVENT_TYPE_PREFIX = 'WHATS_NEW_EVENT#';

/** Max lengths keep the cards compact in the navbar popover. */
export const WHATS_NEW_TITLE_MAX = 80;
export const WHATS_NEW_DESCRIPTION_MAX = 200;

/** The most days a card can be limited to new members for. */
export const WHATS_NEW_NEW_MEMBER_DAYS_MAX = 365;

/**
 * The icons a card can show. Each names what it suits, e.g. puzzle for tactics.
 * The frontend maps each to an icon; cards without one show sparkle.
 */
export const WHATS_NEW_ICONS = [
    'sparkle',
    'puzzle',
    'timer',
    'rocket',
    'training',
    'book',
    'video',
    'trophy',
    'calendar',
    'community',
    'chart',
] as const;

/** Verifies a card's icon. */
export const WhatsNewIconSchema = z.enum(WHATS_NEW_ICONS);

/** The icon a What's New card shows. */
export type WhatsNewIcon = z.infer<typeof WhatsNewIconSchema>;

/** Who sees a card: every member, only free members or only paid members. */
export const WhatsNewAudienceSchema = z.enum(['all', 'free', 'paid']);

/** Who sees a What's New card. */
export type WhatsNewAudience = z.infer<typeof WhatsNewAudienceSchema>;

/** The paid tiers a card can be limited to, cheapest first. */
export const WHATS_NEW_PAID_TIERS = [
    SubscriptionTier.Basic,
    SubscriptionTier.Lecture,
    SubscriptionTier.GameReview,
] as const;

/** Verifies the paid tiers a card is limited to. */
const paidTiersSchema = z.array(z.enum(WHATS_NEW_PAID_TIERS));

/** Verifies a cohort a card's cohort range starts or ends at. */
const cohortSchema = z.string().refine((c) => dojoCohorts.includes(c), {
    message: 'Unknown cohort',
});

/** Verifies an ISO 8601 date-time. */
const dateTimeSchema = z.iso.datetime({ offset: true });

/** Verifies the number of days a card is limited to new members for. */
const newMemberDaysSchema = z.number().int().min(1).max(WHATS_NEW_NEW_MEMBER_DAYS_MAX);

/**
 * Returns whether a member on the given tier sees the card. Cards without an audience are
 * shown to everyone; paid cards without paidTiers are shown to every paid tier.
 */
export function isWhatsNewCardForTier(
    card: Pick<WhatsNewCard, 'audience' | 'paidTiers'>,
    tier: SubscriptionTier,
): boolean {
    switch (card.audience ?? 'all') {
        case 'all':
            return true;
        case 'free':
            return tier === SubscriptionTier.Free;
        case 'paid':
            return (
                tier !== SubscriptionTier.Free &&
                (!card.paidTiers?.length || card.paidTiers.includes(tier))
            );
    }
}

/** When a card goes live for members: its publishAt, or else when it was created. */
export function whatsNewCardDate(card: Pick<WhatsNewCard, 'publishAt' | 'createdAt'>): string {
    return card.publishAt ?? card.createdAt;
}

/** Where a card is in its schedule. Hidden cards are hidden whatever their dates. */
export type WhatsNewCardStatus = 'hidden' | 'scheduled' | 'live' | 'expired';

/** Returns where the card is in its schedule at the given time. */
export function getWhatsNewCardStatus(
    card: Pick<WhatsNewCard, 'active' | 'publishAt' | 'expiresAt'>,
    now = new Date().toISOString(),
): WhatsNewCardStatus {
    if (!card.active) {
        return 'hidden';
    }
    if (card.publishAt && card.publishAt > now) {
        return 'scheduled';
    }
    if (card.expiresAt && card.expiresAt <= now) {
        return 'expired';
    }
    return 'live';
}

/** What the server knows about the member a card might be shown to. */
export interface WhatsNewViewer {
    tier: SubscriptionTier;
    /** The member's cohort. Members without a Dojo cohort never match a cohort range. */
    cohort?: string;
    /** When the member's account was created, in ISO 8601. */
    createdAt?: string;
    /** The ids of the cards the member has clicked. */
    clickedIds: ReadonlySet<string>;
}

/** Returns whether the member's cohort is inside the card's cohort range. */
export function isWhatsNewCardForCohort(
    card: Pick<WhatsNewCard, 'minCohort' | 'maxCohort'>,
    cohort?: string,
): boolean {
    if (!card.minCohort && !card.maxCohort) {
        return true;
    }
    const index = cohort ? dojoCohorts.indexOf(cohort) : -1;
    if (index < 0) {
        return false;
    }
    const min = card.minCohort ? dojoCohorts.indexOf(card.minCohort) : 0;
    const max = card.maxCohort ? dojoCohorts.indexOf(card.maxCohort) : dojoCohorts.length - 1;
    return index >= min && index <= max;
}

/**
 * Returns whether the card is live and meant for the member: their tier, cohort and
 * account age, and not already clicked when the card hides after a click.
 */
export function isWhatsNewCardForViewer(
    card: WhatsNewCard,
    viewer: WhatsNewViewer,
    now = new Date().toISOString(),
): boolean {
    if (getWhatsNewCardStatus(card, now) !== 'live') {
        return false;
    }
    if (!isWhatsNewCardForTier(card, viewer.tier)) {
        return false;
    }
    if (!isWhatsNewCardForCohort(card, viewer.cohort)) {
        return false;
    }
    if (card.newMemberDays) {
        if (!viewer.createdAt) {
            return false;
        }
        const ageMs = new Date(now).getTime() - new Date(viewer.createdAt).getTime();
        if (ageMs > card.newMemberDays * 24 * 60 * 60 * 1000) {
            return false;
        }
    }
    if (card.hideAfterClick && viewer.clickedIds.has(card.id)) {
        return false;
    }
    return true;
}

/** Sorts cards pinned first, then newest first by when they go live. Returns a new array. */
export function sortWhatsNewCards<
    T extends Pick<WhatsNewCard, 'pinned' | 'publishAt' | 'createdAt'>,
>(cards: T[]): T[] {
    return [...cards].sort(
        (a, b) =>
            Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) ||
            whatsNewCardDate(b).localeCompare(whatsNewCardDate(a)),
    );
}

/**
 * A link is either a site-relative path (e.g. /puzzles/rush) or an absolute http(s) URL.
 */
const linkSchema = z
    .string()
    .trim()
    .min(1)
    .refine((v) => v.startsWith('/') || /^https?:\/\//.test(v), {
        message: 'Link must start with / or http(s)://',
    });

/** Verifies the shape of a What's New card. */
export const WhatsNewCardSchema = z.object({
    /** The partition key. Always WHATS_NEW. */
    type: z.literal(WHATS_NEW_TYPE),
    /** The unique id of the card. */
    id: z.string(),
    /** The short title of the card. */
    title: z.string(),
    /** A one or two sentence description of the new feature. */
    description: z.string(),
    /** Where the card navigates when clicked. */
    link: z.string(),
    /** The icon shown on the card. Defaults to sparkle. */
    icon: WhatsNewIconSchema.optional(),
    /** Whether the card is shown to members. Hidden cards are seen only by admins. */
    active: z.boolean(),
    /** Who sees the card. Defaults to all. */
    audience: WhatsNewAudienceSchema.optional(),
    /** When audience is paid, the paid tiers that see it. Empty or missing means every paid tier. */
    paidTiers: paidTiersSchema.optional(),
    /** Whether the card is kept above the others. */
    pinned: z.boolean().optional(),
    /** When the card goes live, in ISO 8601. Missing means as soon as it is created. */
    publishAt: dateTimeSchema.optional(),
    /** When the card stops being shown, in ISO 8601. Missing means never. */
    expiresAt: dateTimeSchema.optional(),
    /** The lowest cohort that sees the card. Missing means no lower limit. */
    minCohort: cohortSchema.optional(),
    /** The highest cohort that sees the card. Missing means no upper limit. */
    maxCohort: cohortSchema.optional(),
    /** If set, only members whose account is at most this many days old see the card. */
    newMemberDays: newMemberDaysSchema.optional(),
    /** Whether a member stops seeing the card once they have clicked it. */
    hideAfterClick: z.boolean().optional(),
    /** When the card was created, in ISO 8601. */
    createdAt: z.string(),
    /** When the card was last updated, in ISO 8601. */
    updatedAt: z.string(),
});

/** A What's New card. */
export type WhatsNewCard = z.infer<typeof WhatsNewCardSchema>;

/** The fields of a card that can be cleared on update by sending null. */
export const WHATS_NEW_CLEARABLE_FIELDS = [
    'publishAt',
    'expiresAt',
    'minCohort',
    'maxCohort',
    'newMemberDays',
] as const;

/** Checks that a card's dates and cohort range are in order. */
function checkRanges(
    request: {
        publishAt?: string | null;
        expiresAt?: string | null;
        minCohort?: string | null;
        maxCohort?: string | null;
    },
    ctx: z.RefinementCtx,
) {
    if (request.publishAt && request.expiresAt && request.expiresAt <= request.publishAt) {
        ctx.addIssue({
            code: 'custom',
            path: ['expiresAt'],
            message: 'expiresAt must be after publishAt',
        });
    }
    if (
        request.minCohort &&
        request.maxCohort &&
        dojoCohorts.indexOf(request.maxCohort) < dojoCohorts.indexOf(request.minCohort)
    ) {
        ctx.addIssue({
            code: 'custom',
            path: ['maxCohort'],
            message: 'maxCohort must not be below minCohort',
        });
    }
}

/** Verifies a request to create a What's New card. */
export const createWhatsNewCardRequestSchema = z
    .object({
        title: z.string().trim().min(1).max(WHATS_NEW_TITLE_MAX),
        description: z.string().trim().max(WHATS_NEW_DESCRIPTION_MAX),
        link: linkSchema,
        icon: WhatsNewIconSchema.optional(),
        active: z.boolean().default(true),
        audience: WhatsNewAudienceSchema.default('all'),
        paidTiers: paidTiersSchema.optional(),
        pinned: z.boolean().optional(),
        publishAt: dateTimeSchema.optional(),
        expiresAt: dateTimeSchema.optional(),
        minCohort: cohortSchema.optional(),
        maxCohort: cohortSchema.optional(),
        newMemberDays: newMemberDaysSchema.optional(),
        hideAfterClick: z.boolean().optional(),
    })
    .superRefine(checkRanges);

/** A request to create a What's New card. */
export type CreateWhatsNewCardRequest = z.input<typeof createWhatsNewCardRequestSchema>;

/**
 * Verifies a request to update a What's New card. Omitted fields are unchanged; the
 * schedule, cohort range and new member limit are cleared by sending null.
 */
export const updateWhatsNewCardRequestSchema = z
    .object({
        id: z.string().min(1),
        title: z.string().trim().min(1).max(WHATS_NEW_TITLE_MAX).optional(),
        description: z.string().trim().max(WHATS_NEW_DESCRIPTION_MAX).optional(),
        link: linkSchema.optional(),
        icon: WhatsNewIconSchema.optional(),
        active: z.boolean().optional(),
        audience: WhatsNewAudienceSchema.optional(),
        paidTiers: paidTiersSchema.optional(),
        pinned: z.boolean().optional(),
        publishAt: dateTimeSchema.nullable().optional(),
        expiresAt: dateTimeSchema.nullable().optional(),
        minCohort: cohortSchema.nullable().optional(),
        maxCohort: cohortSchema.nullable().optional(),
        newMemberDays: newMemberDaysSchema.nullable().optional(),
        hideAfterClick: z.boolean().optional(),
    })
    .superRefine(checkRanges);

/** A request to update a What's New card. */
export type UpdateWhatsNewCardRequest = z.input<typeof updateWhatsNewCardRequestSchema>;

/** Verifies a request to delete a What's New card. */
export const deleteWhatsNewCardRequestSchema = z.object({
    id: z.string().min(1),
});

/** Verifies a request to list What's New cards. */
export const listWhatsNewCardsRequestSchema = z.object({
    /** If true and the caller is an admin, inactive cards are included. */
    includeInactive: z
        .enum(['true', 'false'])
        .transform((v) => v === 'true')
        .optional(),
});

/** The things a member can do with a card that admins see counts of. */
export const WhatsNewEventSchema = z.enum(['view', 'click']);

/** A view or click of a What's New card. */
export type WhatsNewEvent = z.infer<typeof WhatsNewEventSchema>;

/** The most cards one tracking request can name. */
export const WHATS_NEW_TRACK_MAX = 50;

/** Verifies a request recording that the caller viewed or clicked cards. */
export const trackWhatsNewRequestSchema = z.object({
    event: WhatsNewEventSchema,
    cardIds: z.array(z.string().min(1)).min(1).max(WHATS_NEW_TRACK_MAX),
});

/** A request recording that the caller viewed or clicked cards. */
export type TrackWhatsNewRequest = z.infer<typeof trackWhatsNewRequestSchema>;

/** How many members viewed and clicked a card. Each member counts once. */
export interface WhatsNewCardStats {
    views: number;
    clicks: number;
}

/** The response to listing What's New cards. */
export interface ListWhatsNewCardsResponse {
    cards: WhatsNewCard[];
    /** The ids of the returned cards the caller has already viewed. */
    viewedIds?: string[];
    /** Admins listing every card: the view and click counts, by card id. */
    stats?: Record<string, WhatsNewCardStats>;
}
