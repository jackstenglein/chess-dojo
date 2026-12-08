import { getConfig } from '@/config';
import type { Metadata } from 'next';
import { PAGE_META } from './content/metadata';
import { PAGE_PATH } from './content/shared';
import { SenseiReviewPage } from './SenseiReviewPage';

const { title, description } = PAGE_META;

// The share image is made in the finishing pass (ticket 11); until then the site default is used.
export const metadata: Metadata = {
    metadataBase: new URL(getConfig().baseUrl),
    title: { absolute: title },
    description,
    alternates: { canonical: PAGE_PATH },
    openGraph: { title, description, url: PAGE_PATH, type: 'website', siteName: 'ChessDojo' },
    twitter: { card: 'summary_large_image', title, description },
};

export default function Page() {
    return <SenseiReviewPage />;
}
