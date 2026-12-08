import { z } from 'zod';
import { SubscriptionTier } from '../database/user';

/** The partition key shared by every banner. */
export const BANNER_TYPE = 'BANNER';

/** The max length of a banner's message, which keeps it to about one line. */
export const BANNER_MESSAGE_MAX = 160;

/** The max length of a banner's discount code. */
export const BANNER_CODE_MAX = 40;

/** The max length of a banner's link button text. */
export const BANNER_LINK_LABEL_MAX = 30;

/** How long a banner closed by a member stays closed when it reappears daily. */
export const BANNER_REAPPEAR_MS = 24 * 60 * 60 * 1000;

/** The colors a banner can be. Banners shown together get different colors. */
export const BANNER_COLORS = ['orange', 'blue', 'green', 'purple'] as const;

/** The color of a banner. */
export type BannerColor = (typeof BANNER_COLORS)[number];

/** Who sees a banner: every member, only free members or only paid members. */
export const BannerAudienceSchema = z.enum(['all', 'free', 'paid']);

/** Who sees a banner. */
export type BannerAudience = z.infer<typeof BannerAudienceSchema>;

/** The paid tiers a banner can be limited to, cheapest first. */
export const BANNER_PAID_TIERS = [
    SubscriptionTier.Basic,
    SubscriptionTier.Lecture,
    SubscriptionTier.GameReview,
] as const;

/**
 * A link is empty (no button), a site-relative path (e.g. /prices) or an absolute
 * http(s) URL.
 */
const linkSchema = z
    .string()
    .trim()
    .max(500)
    .refine((v) => v === '' || v.startsWith('/') || /^https?:\/\//.test(v), {
        message: 'Link must be empty or start with / or http(s)://',
    });

/** The fields an admin sets on a banner. */
const bannerFieldsObject = z.object({
    /** Whether the banner is shown at all. It still shows only between startsAt and endsAt. */
    enabled: z.boolean(),
    /** Who sees the banner. */
    audience: BannerAudienceSchema,
    /** When audience is paid, the paid tiers that see it. Empty means every paid tier. */
    paidTiers: z.array(z.enum(BANNER_PAID_TIERS)),
    /** The message, e.g. "World Championship sale: any membership is 25% off with code". */
    message: z.string().trim().min(1).max(BANNER_MESSAGE_MAX),
    /** A discount code shown after the message, which members copy. Empty shows none. */
    code: z.string().trim().max(BANNER_CODE_MAX),
    /** Where the banner's button goes. Empty shows no button. */
    linkUrl: linkSchema,
    /** The button's text, e.g. "View prices". */
    linkLabel: z.string().trim().max(BANNER_LINK_LABEL_MAX),
    /** Whether members can close the banner. */
    dismissible: z.boolean(),
    /**
     * Whether a closed banner comes back after BANNER_REAPPEAR_MS, so members close it
     * once a day. When false, a closed banner stays closed. Banners saved before this
     * option lack it, which means false.
     */
    reappearsDaily: z.boolean().default(false),
    /**
     * Whether visitors who are not signed in see the banner too, on the home page,
     * besides the members in its audience. Banners saved before this option lack it,
     * which means false.
     */
    showToVisitors: z.boolean().default(false),
    /** The banner's color. */
    color: z.enum(BANNER_COLORS),
    /** When the banner starts showing, as an ISO 8601 timestamp. */
    startsAt: z.iso.datetime({ offset: true }),
    /** When the banner stops showing, as an ISO 8601 timestamp. */
    endsAt: z.iso.datetime({ offset: true }),
});

/** The fields an admin sets on a banner. */
export type BannerFields = z.infer<typeof bannerFieldsObject>;

/** Adds the checks across fields: dates in order, and a link has button text. */
function withBannerChecks<T extends z.ZodType<BannerFields>>(schema: T) {
    return schema
        .refine((b) => Date.parse(b.startsAt) < Date.parse(b.endsAt), {
            message: 'startsAt must be before endsAt',
            path: ['endsAt'],
        })
        .refine((b) => !b.linkUrl || b.linkLabel, {
            message: 'A link needs button text',
            path: ['linkLabel'],
        });
}

/** A banner as stored. */
export interface Banner extends BannerFields {
    /** The partition key. Always BANNER. */
    type: typeof BANNER_TYPE;
    /** The banner's id. */
    id: string;
    /** When the banner was created. */
    createdAt: string;
    /** When the banner was last saved. */
    updatedAt: string;
    /** The username of the admin who last saved it. */
    updatedBy: string;
}

/** The request to create a banner. Admins only. */
export const createBannerRequestSchema = withBannerChecks(bannerFieldsObject);

/** The request to create a banner. Admins only. */
export type CreateBannerRequest = z.input<typeof createBannerRequestSchema>;

/** The request to update a banner. Admins only. */
export const updateBannerRequestSchema = withBannerChecks(
    bannerFieldsObject.extend({ id: z.string().min(1) }),
);

/** The request to update a banner. Admins only. */
export type UpdateBannerRequest = z.input<typeof updateBannerRequestSchema>;

/** The request to delete a banner. Admins only. */
export const deleteBannerRequestSchema = z.object({ id: z.string().min(1) });

/**
 * The request to list banners. Members get the banners that are on and not over;
 * admins passing all=true get every banner.
 */
export const listBannersRequestSchema = z.object({
    all: z
        .enum(['true', 'false'])
        .optional()
        .transform((v) => v === 'true'),
});

/** The partition key of the per-banner view, click and close counts. */
export const BANNER_STATS_TYPE = 'BANNER_STATS';

/** The prefix of the partition key holding one member's (or visitor's) banner events. */
export const BANNER_EVENT_TYPE_PREFIX = 'BANNER_EVENT#';

/** The most banners one tracking request can name. */
export const BANNER_TRACK_MAX = 10;

/** What a member or visitor did with a banner: saw it, clicked its button or closed it. */
export const BannerEventSchema = z.enum(['view', 'click', 'close']);

/** What a member or visitor did with a banner. */
export type BannerEvent = z.infer<typeof BannerEventSchema>;

/** Verifies a request recording that the caller saw, clicked or closed banners. */
export const trackBannersRequestSchema = z.object({
    event: BannerEventSchema,
    bannerIds: z.array(z.string().min(1)).min(1).max(BANNER_TRACK_MAX),
});

/** A request recording that the caller saw, clicked or closed banners. */
export type TrackBannersRequest = z.infer<typeof trackBannersRequestSchema>;

/**
 * Verifies a request from a visitor who is not signed in. The visitor id is a random id
 * the browser keeps, so each visitor counts once per banner.
 */
export const trackPublicBannersRequestSchema = trackBannersRequestSchema.extend({
    visitorId: z.uuid(),
});

/** A request from a visitor who is not signed in. */
export type TrackPublicBannersRequest = z.infer<typeof trackPublicBannersRequestSchema>;

/**
 * How many members, and visitors who are not signed in, saw, clicked and closed a
 * banner. Each one counts once per banner and event.
 */
export interface BannerStats {
    views: number;
    clicks: number;
    closes: number;
    visitorViews: number;
    visitorClicks: number;
    visitorCloses: number;
}

/** The counts field of BannerStats for an event, for members or visitors. */
export function bannerStatsField(event: BannerEvent, visitor: boolean): keyof BannerStats {
    return BANNER_STATS_FIELDS[visitor ? 'visitor' : 'member'][event];
}

const BANNER_STATS_FIELDS: Record<'member' | 'visitor', Record<BannerEvent, keyof BannerStats>> = {
    member: { view: 'views', click: 'clicks', close: 'closes' },
    visitor: { view: 'visitorViews', click: 'visitorClicks', close: 'visitorCloses' },
};

/** Counts that are all zero, for a banner nobody has seen yet. */
export const EMPTY_BANNER_STATS: BannerStats = {
    views: 0,
    clicks: 0,
    closes: 0,
    visitorViews: 0,
    visitorClicks: 0,
    visitorCloses: 0,
};

/** The response to listing banners. */
export interface ListBannersResponse {
    banners: Banner[];
    /** Admins listing every banner: the view, click and close counts, by banner id. */
    stats?: Record<string, BannerStats>;
}

/** Returns whether the banner is shown to members at the given moment. */
export function isBannerLive(
    banner: Pick<BannerFields, 'enabled' | 'startsAt' | 'endsAt'>,
    now: Date = new Date(),
): boolean {
    const time = now.getTime();
    return (
        banner.enabled && time >= Date.parse(banner.startsAt) && time < Date.parse(banner.endsAt)
    );
}

/** Returns whether a member on the given tier is in the banner's audience. */
export function isBannerForTier(
    banner: Pick<BannerFields, 'audience' | 'paidTiers'>,
    tier: SubscriptionTier,
): boolean {
    switch (banner.audience) {
        case 'all':
            return true;
        case 'free':
            return tier === SubscriptionTier.Free;
        case 'paid':
            return (
                tier !== SubscriptionTier.Free &&
                (banner.paidTiers.length === 0 || banner.paidTiers.includes(tier))
            );
    }
}

/**
 * Returns the banners a member on the given tier sees now, newest start first. Banners
 * shown together get different colors: one whose color is taken by a banner above it
 * takes the first color not yet used.
 */
export function bannersForMember<T extends BannerFields>(
    banners: T[],
    tier: SubscriptionTier,
    now: Date = new Date(),
): T[] {
    return stackBanners(banners.filter((b) => isBannerLive(b, now) && isBannerForTier(b, tier)));
}

/**
 * Returns the banners visitors who are not signed in see now, stacked like a member's
 * (newest start first, each in a different color).
 */
export function bannersForVisitors<T extends BannerFields>(
    banners: T[],
    now: Date = new Date(),
): T[] {
    return stackBanners(banners.filter((b) => isBannerLive(b, now) && b.showToVisitors));
}

/** Sorts banners newest start first and gives a different color to each one. */
function stackBanners<T extends BannerFields>(banners: T[]): T[] {
    const shown = [...banners].sort((a, b) => Date.parse(b.startsAt) - Date.parse(a.startsAt));
    const used = new Set<BannerColor>();
    return shown.map((b) => {
        const color = used.has(b.color)
            ? (BANNER_COLORS.find((c) => !used.has(c)) ?? b.color)
            : b.color;
        used.add(color);
        return color === b.color ? b : { ...b, color };
    });
}
