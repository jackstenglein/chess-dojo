import { PlayBotPage } from '@/components/playbot/PlayBotPage';
import { Suspense } from 'react';

export default function Page() {
    return (
        <Suspense>
            <PlayBotPage />
        </Suspense>
    );
}
