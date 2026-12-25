import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';
import { WrappedPage } from './WrappedPage';

export async function generateMetadata(props: {
    params: Promise<{ year: string }>;
}): Promise<Metadata> {
    const { year } = await props.params;
    const t = await getTranslations('wrapped');
    const title = `${t('name')} ${year}`;
    const description = t('metaDescription');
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

export default async function Page(props: { params: Promise<{ username: string; year: string }> }) {
    const params = await props.params;
    return (
        <Suspense fallback={null}>
            <WrappedPage {...params} />
        </Suspense>
    );
}
