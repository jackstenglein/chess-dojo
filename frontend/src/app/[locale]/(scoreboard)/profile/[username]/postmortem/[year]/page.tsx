import { Metadata } from 'next';
import { postmortemPageMetadata } from './postmortemMetadata';
import YearReviewPage from './YearReviewPage';

export function generateStaticParams() {
    return [{ year: '2023' }, { year: '2024' }];
}

export async function generateMetadata(props: {
    params: Promise<{ year: string }>;
}): Promise<Metadata> {
    const { year } = await props.params;
    return postmortemPageMetadata(year);
}

export default async function Page(props: { params: Promise<{ username: string; year: string }> }) {
    const params = await props.params;
    return <YearReviewPage {...params} />;
}
