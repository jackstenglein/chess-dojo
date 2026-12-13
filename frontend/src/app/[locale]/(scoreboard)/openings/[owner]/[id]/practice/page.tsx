import OpeningsPracticePage from '@/components/openings/OpeningsPracticePage';
import { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Practice Opening | ChessDojo',
    description: 'Practice your repertoire against a constrained bot.',
};

export default async function Page({
    params,
}: {
    params: Promise<{ owner: string; id: string }>;
}) {
    const { owner, id } = await params;
    return (
        <OpeningsPracticePage
            owner={decodeURIComponent(owner)}
            id={decodeURIComponent(id)}
        />
    );
}
