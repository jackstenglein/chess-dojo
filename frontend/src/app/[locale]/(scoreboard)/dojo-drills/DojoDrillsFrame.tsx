'use client';

import { useApi } from '@/api/Api';
import { recordDojoDrillsEvents } from '@/api/dojoDrillsApi';
import { useAuth } from '@/auth/Auth';
import { DojoDrillsEvent } from '@jackstenglein/chess-dojo-common/src/dojoDrills/api';
import { Box } from '@mui/material';
import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { ActivityLog } from './activityLog';
import { UsageQueue } from './usageQueue';

/** How often waiting events are sent. */
const FLUSH_MS = 15_000;

/**
 * Shows the static Dojo Drills app in a full-height frame, saves what the member does in it and
 * logs the time to their training plan.
 * The app runs in a same-origin iframe and reports each event over postMessage.
 */
export function DojoDrillsFrame({ src }: { src: string }) {
    const frame = useRef<HTMLIFrameElement>(null);
    const router = useRouter();
    const { user } = useAuth();
    const api = useApi();
    const username = user?.username;
    // The log outlives renders, so it reads the latest user and API through a ref.
    const latest = useRef({ user, api });
    useEffect(() => {
        latest.current = { user, api };
    }, [user, api]);

    useEffect(() => {
        if (!username) return;
        const queue = new UsageQueue(username, (events) => recordDojoDrillsEvents({ events }));
        const log = new ActivityLog(username, () => latest.current);
        const flush = () => void queue.flush();
        const flushAll = () => {
            flush();
            void log.save();
        };
        const onMessage = (
            e: MessageEvent<{
                source?: string;
                event?: Partial<DojoDrillsEvent>;
                home?: boolean;
            } | null>,
        ) => {
            if (
                e.origin === window.location.origin &&
                e.source === frame.current?.contentWindow &&
                e.data?.source === 'dojo-drills'
            ) {
                if (e.data.home) router.push('/tests');
                else if (e.data.event) {
                    queue.add(e.data.event);
                    log.add(e.data.event);
                }
            }
        };
        // Leaving the page: the app's last events arrive just after it is hidden.
        const onHide = () => {
            if (document.hidden) setTimeout(flushAll, 50);
        };
        window.addEventListener('message', onMessage);
        document.addEventListener('visibilitychange', onHide);
        const timer = setInterval(flush, FLUSH_MS);
        flushAll();
        return () => {
            window.removeEventListener('message', onMessage);
            document.removeEventListener('visibilitychange', onHide);
            clearInterval(timer);
            flushAll();
        };
    }, [username, router]);

    // The app is opened once the member is known, so its first event is not missed.
    return username ? (
        <Box
            component='iframe'
            ref={frame}
            title='Drills'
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
