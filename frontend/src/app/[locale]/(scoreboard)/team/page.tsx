import { Metadata } from 'next';
import { Suspense } from 'react';
import { TeamTasksPage } from './TeamTasksPage';

export const metadata: Metadata = {
    title: 'Team | ChessDojo',
    robots: { index: false },
};

export default function Page() {
    return (
        <Suspense>
            <TeamTasksPage />
        </Suspense>
    );
}
