import { DailyMixPage } from '@/components/puzzles/dailyMix/DailyMixPage';
import { Metadata } from 'next';
import { Suspense } from 'react';

export const metadata: Metadata = {
    title: 'Daily Mix | ChessDojo',
    description: 'Three sets of tactical and positional puzzles, new every day.',
};

export default function Page() {
    return (
        <Suspense>
            <DailyMixPage />
        </Suspense>
    );
}
