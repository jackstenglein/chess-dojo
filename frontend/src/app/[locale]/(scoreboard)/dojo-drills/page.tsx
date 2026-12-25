import { DojoDrillsFrame } from './DojoDrillsFrame';
import { DOJO_DRILLS_VERSION } from './version';

/**
 * Dojo Drills, called Visualization Training on the site: Blindfold Puzzles and Opponent's Resource, a self-contained static app in
 * public/static/dojo-drills/<version>, shown under the site navbar. The version folder changes
 * on every export, so the long-lived cache on /static never serves an old copy.
 */
export default function DojoDrillsPage() {
    return <DojoDrillsFrame src={`/static/dojo-drills/${DOJO_DRILLS_VERSION}/index.html`} />;
}
