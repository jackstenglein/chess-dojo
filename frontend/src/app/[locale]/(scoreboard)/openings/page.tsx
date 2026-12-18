import OpeningsHome from '@/components/openings/OpeningsHome';
import { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Openings | ChessDojo',
    description: 'Build, cover, and drill your opening repertoires.',
};

export default function Page() {
    return <OpeningsHome />;
}
