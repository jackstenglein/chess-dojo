import { Metadata } from 'next';

/** Title and description from the year alone. No member name and no fetch. */
export function postmortemPageMetadata(year: string): Metadata {
    return {
        title: `ChessDojo Postmortem ${year}`,
        description: `A ChessDojo member's postmortem for ${year}: ratings, graduations, and the training they logged.`,
    };
}
