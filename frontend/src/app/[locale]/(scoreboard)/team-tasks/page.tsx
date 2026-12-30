import { Metadata } from 'next';
import { TeamTasksPage } from './TeamTasksPage';

export const metadata: Metadata = {
    title: 'Team Tasks | ChessDojo',
    robots: { index: false },
};

export default function Page() {
    return <TeamTasksPage />;
}
