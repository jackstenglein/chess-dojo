import SharedOpeningsPage from '@/components/openings/SharedOpeningsPage';
import { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Shared Openings | ChessDojo',
    description: 'Opening repertoires shared with you.',
};

export default function Page() {
    return <SharedOpeningsPage />;
}
