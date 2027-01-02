import { TACTICS_FORGER_VERSION } from '@/app/[locale]/(scoreboard)/tactics-forger/version';

/**
 * Only reached when the file isn't in public/: each Tactics Forger release replaces the last one's
 * folder, so a page opened before an update (e.g. a tab iOS Safari brings back) asks for a folder
 * that is gone. It gets the current version instead of a 404.
 */
export async function GET(_: Request, { params }: { params: Promise<{ version: string }> }) {
    const { version } = await params;
    if (version === TACTICS_FORGER_VERSION) return new Response('Not found', { status: 404 });
    return new Response(null, {
        status: 307,
        headers: { Location: `/static/tactics-forger/${TACTICS_FORGER_VERSION}/index.html` },
    });
}
