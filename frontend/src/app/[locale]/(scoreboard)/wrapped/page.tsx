import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { WrappedGate } from './WrappedGate';

export async function generateMetadata(): Promise<Metadata> {
    const t = await getTranslations('wrapped');
    const title = t('name');
    const description = t('metaGateDescription');
    return {
        title,
        description,
        openGraph: {
            title,
            description,
            type: 'website',
            siteName: 'ChessDojo.club',
            images: [{ url: '/dojo-wrapped.png', width: 1200, height: 630 }],
        },
        twitter: {
            card: 'summary_large_image',
            site: '@chessdojo',
            title,
            description,
            images: ['/dojo-wrapped.png'],
        },
    };
}

export default function Page() {
    return (
        <Suspense fallback={null}>
            <WrappedGate />
        </Suspense>
    );
}
