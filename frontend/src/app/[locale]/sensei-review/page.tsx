import { getConfig } from '@/config';
import type { Metadata } from 'next';
import { PAGE_META, PAGE_PATH } from './content';
import { SenseiReviewPage } from './SenseiReviewPage';

const { title, description, ogAlt } = PAGE_META;
const image = { url: '/static/sensei-review/share.png', width: 1200, height: 630, alt: ogAlt };

export const metadata: Metadata = {
    metadataBase: new URL(getConfig().baseUrl),
    title: { absolute: title },
    description,
    alternates: { canonical: PAGE_PATH },
    openGraph: {
        title,
        description,
        url: PAGE_PATH,
        type: 'website',
        siteName: 'ChessDojo',
        images: [image],
    },
    twitter: { card: 'summary_large_image', title, description, images: [image] },
};

export default function Page() {
    return <SenseiReviewPage />;
}
