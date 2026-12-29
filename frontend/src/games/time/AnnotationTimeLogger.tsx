'use client';

import { EventType, trackEvent } from '@/analytics/events';
import { useApi } from '@/api/Api';
import { useAuth } from '@/auth/Auth';
import { EDIT_TIME_FLUSH_MINUTES } from '@/components/openings/editTimeTracker';
import { logger } from '@/logging/logger';
import { useEffect, useRef } from 'react';
import {
    ANNOTATION_VISIT_END_EVENT,
    listAnnotationTimes,
    returnAnnotationMinutes,
    takeAnnotationMinutes,
} from './annotationTimeStore';
import { logAnnotationTime } from './gameProgress';

const CHECK_INTERVAL_MS = 60_000;

/** Runs the function while no other tab is running one. */
function inTurn(fn: () => Promise<void>): Promise<void> {
    return navigator.locks ? navigator.locks.request('annotationTime', fn) : fn();
}

/**
 * Logs the time tracked by useAnnotationTime to the user's training plan. Renders nothing.
 *
 * Time is logged every EDIT_TIME_FLUSH_MINUTES, and whole minutes also when a visit to a game
 * ends, the tab is hidden, or the site is opened with time left over from before.
 */
export function AnnotationTimeLogger() {
    const api = useApi();
    const username = useAuth().user?.username;
    const latestApi = useRef(api);
    useEffect(() => {
        latestApi.current = api;
    });

    useEffect(() => {
        if (!username) {
            return;
        }

        let running = false;
        const flush = async (minimumMinutes: number) => {
            if (running || !listAnnotationTimes(username, minimumMinutes).length) {
                return;
            }
            running = true;
            try {
                await inTurn(async () => {
                    for (const [key, time] of listAnnotationTimes(username, minimumMinutes)) {
                        let minutes = 0;
                        try {
                            await logAnnotationTime({
                                api: latestApi.current,
                                gameId: time.gameId,
                                notes: time.notes,
                                at: time.at,
                                takeMinutes: () => (minutes = takeAnnotationMinutes(key)),
                            });
                            trackEvent(EventType.UpdateProgress, {
                                incremental_minutes: minutes,
                                source: 'game_annotation',
                            });
                        } catch (err) {
                            // Kept for the next try.
                            returnAnnotationMinutes(key, time, minutes);
                            logger.error?.('Failed to log annotation time: ', err);
                        }
                    }
                });
            } finally {
                running = false;
            }
        };

        const flushAll = () => void flush(1);
        const onVisibilityChange = () => {
            if (document.visibilityState === 'hidden') {
                flushAll();
            }
        };

        flushAll();
        document.addEventListener('visibilitychange', onVisibilityChange);
        window.addEventListener(ANNOTATION_VISIT_END_EVENT, flushAll);
        const interval = setInterval(() => void flush(EDIT_TIME_FLUSH_MINUTES), CHECK_INTERVAL_MS);
        return () => {
            document.removeEventListener('visibilitychange', onVisibilityChange);
            window.removeEventListener(ANNOTATION_VISIT_END_EVENT, flushAll);
            clearInterval(interval);
        };
    }, [username]);

    return null;
}
