import DrillSession from '@/components/openings/DrillSession';
import { Metadata } from 'next';
import { Suspense } from 'react';

export const metadata: Metadata = {
    title: 'Openings Drill | ChessDojo',
    description: 'Spaced-repetition drill for your active opening repertoires.',
};

export default function Page() {
    return (
        <Suspense>
            <DrillSession />
        </Suspense>
    );
}
