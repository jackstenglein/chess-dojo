import { hasAuthSession } from '@/auth/hasAuthSession';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import LiveClassesPage from './LiveClassesPage';

export const metadata: Metadata = {
    title: 'ChessDojo Live Classes',
    description:
        'Six live chess classes a week with GMs and IMs, with homework, recordings and a team at your rating.',
};

function first(value: string | string[] | undefined): string | undefined {
    return Array.isArray(value) ? value[0] : value;
}

/**
 * The page changes with the date (the January Starter Cohort opens and closes), so the
 * server passes its clock down and the browser's clock takes over from there.
 */
export default async function Page({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const params = await searchParams;

    return (
        <Suspense>
            <LiveClassesPage
                serverNow={Date.now()}
                serverAt={first(params.at)}
                angle={first(params.angle)}
                hasSession={await hasAuthSession()}
            />
        </Suspense>
    );
}
