import { DOJO_DRILLS } from '@jackstenglein/chess-dojo-common/src/dojoDrills/api';
import { redirect } from 'next/navigation';
import { DojoDrillsFrame } from './DojoDrillsFrame';
import { DOJO_DRILLS_VERSION } from './version';

/**
 * Opens one of the Dojo Drills: ?drill=puzzles for Blindfold Puzzles or ?drill=resource for
 * Opponent's Resource. Without a drill it goes to the Puzzles page, where both are listed. The
 * drills are a self-contained static app in public/static/dojo-drills/<version>. The version
 * folder changes on every export, so the long-lived cache on /static never serves an old copy.
 */
export default async function DojoDrillsPage({
    searchParams,
}: {
    searchParams: Promise<{ drill?: string | string[] }>;
}) {
    const { drill } = await searchParams;
    if (!DOJO_DRILLS.some((d) => d === drill)) redirect('/tests');
    return (
        <DojoDrillsFrame
            src={`/static/dojo-drills/${DOJO_DRILLS_VERSION}/index.html#${String(drill)}`}
        />
    );
}
