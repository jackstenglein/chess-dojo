import type { Metadata } from 'next';
import { COUPON, TACTICS_PAGE_PATH } from './content';
import { TacticsLandingPage } from './TacticsLandingPage';

const title = 'Get your real tactics rating | ChessDojo';
const description = `Three free 12-puzzle tactics tests, Openings, Middlegames and Endgames, no account needed. Get a rating for each and an overall tactics rating, see how you compare with players around your level, and get ${COUPON.percentOff}% off a ChessDojo membership.`;

export const metadata: Metadata = {
    title,
    description,
    alternates: { canonical: TACTICS_PAGE_PATH },
    openGraph: {
        title,
        description,
        url: TACTICS_PAGE_PATH,
        type: 'website',
        siteName: 'ChessDojo.club',
    },
    twitter: {
        card: 'summary',
        site: '@chessdojo',
        title,
        description,
    },
};

export default function Page() {
    return <TacticsLandingPage />;
}
