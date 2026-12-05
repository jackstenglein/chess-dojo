import { z } from 'zod';
import { SubscriptionTier } from '../database/user';

/** The max length of the banner's message, which keeps it to about one line. */
export const SALE_BANNER_MESSAGE_MAX = 160;

/** The max length of the banner's discount code. */
export const SALE_BANNER_CODE_MAX = 40;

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

/** The fields an admin sets on the sale banner. */
export const saleBannerFieldsSchema = z
    .object({
        /** Whether the banner is shown at all. It still shows only between startsAt and endsAt. */
        enabled: z.boolean(),
        /** Who sees the banner. */
        audience: SaleBannerAudienceSchema,
        /** When audience is paid, the paid tiers that see it. Empty means every paid tier. */
        paidTiers: z.array(z.enum(SALE_BANNER_PAID_TIERS)),
        /** The sentence shown before the code, e.g. "Any membership is 25% off with code". */
        message: z.string().trim().min(1).max(SALE_BANNER_MESSAGE_MAX),
        /** The discount code members copy. Empty shows no code. */
        code: z.string().trim().max(SALE_BANNER_CODE_MAX),
        /** When the banner starts showing, as an ISO 8601 timestamp. */
        startsAt: z.iso.datetime({ offset: true }),
        /** When the banner stops showing, as an ISO 8601 timestamp. */
        endsAt: z.iso.datetime({ offset: true }),
    })
    .refine((b) => Date.parse(b.startsAt) < Date.parse(b.endsAt), {
        message: 'startsAt must be before endsAt',
        path: ['endsAt'],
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
