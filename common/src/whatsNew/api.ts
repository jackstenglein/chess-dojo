import { z } from 'zod';

/** The partition key shared by every What's New card. */
export const WHATS_NEW_TYPE = 'WHATS_NEW';

/** Max lengths keep the cards compact in the navbar popover. */
export const WHATS_NEW_TITLE_MAX = 80;
export const WHATS_NEW_DESCRIPTION_MAX = 200;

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
    icon: WhatsNewIconSchema.optional(),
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
    icon: WhatsNewIconSchema.optional(),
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
