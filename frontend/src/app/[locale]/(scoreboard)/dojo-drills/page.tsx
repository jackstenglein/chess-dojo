import { DOJO_DRILLS } from '@jackstenglein/chess-dojo-common/src/dojoDrills/api';
import { DojoDrillsFrame } from './DojoDrillsFrame';
import { DOJO_DRILLS_VERSION } from './version';

/**
 * Dojo Drills, called Visualization Training on the site: Blindfold Puzzles and Opponent's
 * Resource, a self-contained static app in public/static/dojo-drills/<version>, shown under the
 * site navbar. The version folder changes on every export, so the long-lived cache on /static
 * never serves an old copy.
 *
 * With ?drill=puzzles or ?drill=resource it opens that drill, and its Home button goes back to the
 * Puzzles page.
 */
export default async function DojoDrillsPage({
    searchParams,
}: {
    searchParams: Promise<{ drill?: string | string[] }>;
}) {
    const { drill } = await searchParams;
    const hash = DOJO_DRILLS.some((d) => d === drill) ? `#${String(drill)}` : '';
    return <DojoDrillsFrame src={`/static/dojo-drills/${DOJO_DRILLS_VERSION}/index.html${hash}`} />;
}
