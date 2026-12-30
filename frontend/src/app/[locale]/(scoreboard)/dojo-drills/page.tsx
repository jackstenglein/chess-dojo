import { redirect } from 'next/navigation';
import { DojoDrillsFrame } from './DojoDrillsFrame';
import { DOJO_DRILLS_VERSION } from './version';

/** What can be opened by a link. */
const PAGES = ['vision', 'puzzles', 'resource'];

/**
 * Opens the Vision Trainer (?drill=vision), or one of its drills: ?drill=puzzles for Blindfold
 * Puzzles or ?drill=resource for Opponent's Resource. Anything else goes to the Puzzles page. The
 * drills are a self-contained static app in public/static/dojo-drills/<version>. The version
 * folder changes on every export, so the long-lived cache on /static never serves an old copy.
 */
export default async function DojoDrillsPage({
    searchParams,
}: {
    searchParams: Promise<{ drill?: string | string[] }>;
}) {
    const { drill } = await searchParams;
    if (!PAGES.some((d) => d === drill)) redirect('/tests');
    return (
        <DojoDrillsFrame
            src={`/static/dojo-drills/${DOJO_DRILLS_VERSION}/index.html#${String(drill)}`}
        />
    );
}
