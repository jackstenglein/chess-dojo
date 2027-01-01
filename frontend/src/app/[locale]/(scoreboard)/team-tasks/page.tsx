import { Metadata } from 'next';
import { Suspense } from 'react';
import { TeamTasksPage } from './TeamTasksPage';

export const metadata: Metadata = {
    title: 'Team Tasks | ChessDojo',
    robots: { index: false },
};

export default function Page() {
    return (
        <Suspense>
            <TeamTasksPage />
        </Suspense>
    );
}
