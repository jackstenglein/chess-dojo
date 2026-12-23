import { hasAuthSession } from '@/auth/hasAuthSession';
import type { Metadata } from 'next';
import { Suspense } from 'react';
import { PricesPage } from './PricesPage';

export const metadata: Metadata = {
    title: 'ChessDojo Pricing',
    description:
        'Membership plans for ChessDojo — train with the structure used by titled players.',
};

function first(value: string | string[] | undefined): string | undefined {
    return Array.isArray(value) ? value[0] : value;
}

/**
 * The plans carry the January Starter Cohort offer while it runs, so the server passes
 * its clock down and the browser's clock takes over from there.
 */
export default async function Page({
    searchParams,
}: {
    searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
    const params = await searchParams;

    return (
        <Suspense>
            <PricesPage
                serverNow={Date.now()}
                serverAt={first(params.at)}
                hasSession={await hasAuthSession()}
            />
        </Suspense>
    );
}
