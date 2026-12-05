import { z } from 'zod';

/** The max length of the banner's message, which keeps it to about one line. */
export const SALE_BANNER_MESSAGE_MAX = 160;

/** The max length of the banner's discount code. */
export const SALE_BANNER_CODE_MAX = 40;

/** The fields an admin sets on the sale banner. */
export const saleBannerFieldsSchema = z
    .object({
        /** Whether the banner is shown at all. It still shows only between startsAt and endsAt. */
        enabled: z.boolean(),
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
