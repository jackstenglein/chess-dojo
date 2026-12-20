import { axiosService } from '@/api/axiosService';
import { LeadType, RegisterLeadRequest } from '@jackstenglein/chess-dojo-common/src/lead/api';
import { tacticsAssessmentResultSchema } from '@jackstenglein/chess-dojo-common/src/lead/tactics';
import { z } from 'zod';
import { tacticsVisitorId } from './tacticsRun';

/** What the guide form collects. */
export const tacticsLeadSchema = z.object({
    email: z.email().max(254),
    consent: z.literal(true),
    ratings: tacticsAssessmentResultSchema,
    attribution: z.record(z.string(), z.string().max(200)).optional(),
    /** Honeypot field. Hidden from people, so only bots fill it in. */
    website: z.string().max(0).optional(),
});

export type TacticsLead = z.infer<typeof tacticsLeadSchema>;

/**
 * Sends the lead to the lead service, which saves it and emails the guide and the
 * code. Resolves to true only when the service took it, so the page never unlocks
 * the guide on a promise that nothing was stored.
 */
export async function submitTacticsLead(lead: TacticsLead): Promise<boolean> {
    const request: RegisterLeadRequest = {
        type: LeadType.enum.TACTICS_ASSESSMENT,
        email: lead.email,
        tactics: lead.ratings,
        attribution: lead.attribution,
        visitorId: tacticsVisitorId(),
    };
    try {
        await axiosService.post('/public/lead', request, { functionName: 'registerLead' });
        return true;
    } catch {
        return false;
    }
}
