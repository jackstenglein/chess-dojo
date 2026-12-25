'use client';

import { recordDojoDrillsEvents } from '@/api/dojoDrillsApi';
import { useAuth } from '@/auth/Auth';
import { Box } from '@mui/material';
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { UsageQueue } from './usageQueue';

/** How often waiting events are sent. */
const FLUSH_MS = 15_000;

/**
 * Shows the static Dojo Drills app in a full-height frame and saves what the member does in it.
 * The app runs in a same-origin iframe and reports each event over postMessage.
 */
export function DojoDrillsFrame({ src }: { src: string }) {
    const frame = useRef<HTMLIFrameElement>(null);
    const router = useRouter();
    const username = useAuth().user?.username;

    useEffect(() => {
        if (!username) return;
        const queue = new UsageQueue(username, (events) => recordDojoDrillsEvents({ events }));
        const flush = () => void queue.flush();
        const onMessage = (
            e: MessageEvent<{ source?: string; event?: unknown; home?: boolean } | null>,
        ) => {
            if (
                e.origin === window.location.origin &&
                e.source === frame.current?.contentWindow &&
                e.data?.source === 'dojo-drills'
            ) {
                if (e.data.home) router.push('/tests');
                else queue.add(e.data.event);
            }
        };
        // Leaving the page: the app's last events arrive just after it is hidden.
        const onHide = () => {
            if (document.hidden) setTimeout(flush, 50);
        };
        window.addEventListener('message', onMessage);
        document.addEventListener('visibilitychange', onHide);
        const timer = setInterval(flush, FLUSH_MS);
        flush();
        return () => {
            window.removeEventListener('message', onMessage);
            document.removeEventListener('visibilitychange', onHide);
            clearInterval(timer);
            flush();
        };
    }, [username, router]);

    // The app is opened once the member is known, so its first event is not missed.
    return username ? (
        <Box
            component='iframe'
            ref={frame}
            title='Visualization Training'
            src={src}
            sx={{
                display: 'block',
                width: 1,
                height: 'calc(100dvh - var(--navbar-height))',
                border: 0,
            }}
        />
    ) : null;
}
