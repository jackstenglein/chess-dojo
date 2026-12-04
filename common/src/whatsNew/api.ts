import { z } from 'zod';

/** The partition key shared by every What's New card. */
export const WHATS_NEW_TYPE = 'WHATS_NEW';

/** Max lengths keep the cards compact in the navbar popover. */
export const WHATS_NEW_TITLE_MAX = 80;
export const WHATS_NEW_DESCRIPTION_MAX = 200;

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

/**
 * What happens when a member clicks a card:
 *   LINK                opens the card's link
 *   START_STARTER_PLAN  switches the member to the Starter Plan (keeping all their
 *                       progress), then opens their training plan
 */
export const WhatsNewActionSchema = z.enum(['LINK', 'START_STARTER_PLAN']);
/** What's New action values (e.g. WhatsNewActions.LINK). */
export const WhatsNewActions = WhatsNewActionSchema.enum;
/** What's New action type. */
export type WhatsNewAction = z.infer<typeof WhatsNewActionSchema>;

/** Where a Starter Plan card takes the member: their training plan. */
export const STARTER_PLAN_LINK = '/profile?view=progress';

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
    /** What clicking the card does. Missing means LINK. */
    action: WhatsNewActionSchema.optional(),
    /** Optional thumbnail image URL. */
    imageUrl: z.string().optional(),
    /** Whether the card is shown to members. */
    active: z.boolean(),
    /** When the card was created, in ISO 8601. Cards are sorted newest first by this. */
    createdAt: z.string(),
    /** When the card was last updated, in ISO 8601. */
    updatedAt: z.string(),
});

/** A What's New card. */
export type WhatsNewCard = z.infer<typeof WhatsNewCardSchema>;

/** Verifies a request to create a What's New card. */
export const createWhatsNewCardRequestSchema = z.object({
    title: z.string().trim().min(1).max(WHATS_NEW_TITLE_MAX),
    description: z.string().trim().max(WHATS_NEW_DESCRIPTION_MAX),
    link: linkSchema,
    action: WhatsNewActionSchema.default('LINK'),
    imageUrl: z.url().optional(),
    active: z.boolean().default(true),
});

/** A request to create a What's New card. */
export type CreateWhatsNewCardRequest = z.input<typeof createWhatsNewCardRequestSchema>;

/** Verifies a request to update a What's New card. Omitted fields are unchanged. */
export const updateWhatsNewCardRequestSchema = z.object({
    id: z.string().min(1),
    title: z.string().trim().min(1).max(WHATS_NEW_TITLE_MAX).optional(),
    description: z.string().trim().max(WHATS_NEW_DESCRIPTION_MAX).optional(),
    link: linkSchema.optional(),
    action: WhatsNewActionSchema.optional(),
    /** Pass null to remove the image. */
    imageUrl: z.url().nullable().optional(),
    active: z.boolean().optional(),
});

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

/** The image types a What's New thumbnail can be uploaded as. */
export const WhatsNewImageTypeSchema = z.enum(['image/webp', 'image/png', 'image/jpeg']);

/** The largest thumbnail upload, in bytes, after the browser shrinks it. */
export const WHATS_NEW_IMAGE_MAX_BYTES = 1024 * 1024;

/** Verifies a request to upload a What's New thumbnail. */
export const uploadWhatsNewImageRequestSchema = z.object({
    /** The image's MIME type. */
    contentType: WhatsNewImageTypeSchema,
    /** The image, base64 encoded. */
    data: z
        .string()
        .min(1)
        .max(Math.ceil((WHATS_NEW_IMAGE_MAX_BYTES * 4) / 3) + 4),
});

/** A request to upload a What's New thumbnail. */
export type UploadWhatsNewImageRequest = z.infer<typeof uploadWhatsNewImageRequestSchema>;

/** The response to an image upload: the image's key in the public pictures bucket. */
export interface UploadWhatsNewImageResponse {
    key: string;
}
