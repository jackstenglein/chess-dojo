import { z } from 'zod';
import { SubscriptionTier } from '../database/user';

/** The max length of the banner's message, which keeps it to about one line. */
export const SALE_BANNER_MESSAGE_MAX = 160;

/** The max length of the banner's discount code. */
export const SALE_BANNER_CODE_MAX = 40;

/** The max length of the banner's link button text. */
export const SALE_BANNER_LINK_LABEL_MAX = 30;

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

/** Who sees the banner: every member, only free members or only paid members. */
export const SaleBannerAudienceSchema = z.enum(['all', 'free', 'paid']);

/** Who sees the banner. */
export type SaleBannerAudience = z.infer<typeof SaleBannerAudienceSchema>;

/** The paid tiers the banner can be limited to, cheapest first. */
export const SALE_BANNER_PAID_TIERS = [
    SubscriptionTier.Basic,
    SubscriptionTier.Lecture,
    SubscriptionTier.GameReview,
] as const;

/**
 * The fields an admin sets on the banner. Despite the name, it need not be a sale:
 * the code and the link are optional, so it can be a plain message.
 */
export const saleBannerFieldsSchema = z
    .object({
        /** Whether the banner is shown at all. It still shows only between startsAt and endsAt. */
        enabled: z.boolean(),
        /** Who sees the banner. */
        audience: SaleBannerAudienceSchema,
        /** When audience is paid, the paid tiers that see it. Empty means every paid tier. */
        paidTiers: z.array(z.enum(SALE_BANNER_PAID_TIERS)),
        /** The message, e.g. "Any membership is 25% off with code". */
        message: z.string().trim().min(1).max(SALE_BANNER_MESSAGE_MAX),
        /** A discount code shown after the message, which members copy. Empty shows none. */
        code: z.string().trim().max(SALE_BANNER_CODE_MAX),
        /** Where the banner's button goes. Empty shows no button. */
        linkUrl: linkSchema,
        /** The button's text, e.g. "View prices". */
        linkLabel: z.string().trim().max(SALE_BANNER_LINK_LABEL_MAX),
        /** Whether members can close the banner. */
        dismissible: z.boolean(),
        /** When the banner starts showing, as an ISO 8601 timestamp. */
        startsAt: z.iso.datetime({ offset: true }),
        /** When the banner stops showing, as an ISO 8601 timestamp. */
        endsAt: z.iso.datetime({ offset: true }),
    })
    .refine((b) => Date.parse(b.startsAt) < Date.parse(b.endsAt), {
        message: 'startsAt must be before endsAt',
        path: ['endsAt'],
    })
    .refine((b) => !b.linkUrl || b.linkLabel, {
        message: 'A link needs button text',
        path: ['linkLabel'],
    });

/** The fields an admin sets on the sale banner. */
export type SaleBannerFields = z.infer<typeof saleBannerFieldsSchema>;

/** The sale banner as stored. */
export interface SaleBanner extends SaleBannerFields {
    /** When the banner was last saved. */
    updatedAt: string;
    /** The username of the admin who last saved it. */
    updatedBy: string;
}

/** The request to save the sale banner. Admins only. */
export const setSaleBannerRequestSchema = saleBannerFieldsSchema;

/** The request to save the sale banner. Admins only. */
export type SetSaleBannerRequest = z.input<typeof setSaleBannerRequestSchema>;

/** The response to getting the sale banner. banner is null if none was ever saved. */
export interface GetSaleBannerResponse {
    banner: SaleBanner | null;
}

/** Returns whether the banner is shown to members at the given moment. */
export function isSaleBannerLive(
    banner: Pick<SaleBannerFields, 'enabled' | 'startsAt' | 'endsAt'>,
    now: Date = new Date(),
): boolean {
    const time = now.getTime();
    return (
        banner.enabled && time >= Date.parse(banner.startsAt) && time < Date.parse(banner.endsAt)
    );
}

/** Returns whether a member on the given tier is in the banner's audience. */
export function isSaleBannerForTier(
    banner: Pick<SaleBannerFields, 'audience' | 'paidTiers'>,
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
