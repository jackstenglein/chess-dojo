import type { Metadata } from 'next';
import { COUPON, TACTICS_PAGE_PATH } from './content';
import { TacticsLandingPage } from './TacticsLandingPage';

const title = 'What is your middlegame tactics rating? | ChessDojo';
const description = `A free 12-puzzle middlegame tactics test, no account needed. Get a provisional middlegame tactics rating, with one for tactical themes and one for checkmates, see how you compare with Dojoers, and get ${COUPON.percentOff}% off a ChessDojo membership.`;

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
