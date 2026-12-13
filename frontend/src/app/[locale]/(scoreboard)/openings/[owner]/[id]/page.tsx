import RepertoireEditor from '@/components/openings/RepertoireEditor';
import { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Opening Repertoire | ChessDojo',
    description: 'Edit and train an opening repertoire.',
};

export default async function Page({
    params,
}: {
    params: Promise<{ owner: string; id: string }>;
}) {
    const { owner, id } = await params;
    return <RepertoireEditor owner={decodeURIComponent(owner)} id={decodeURIComponent(id)} />;
}
