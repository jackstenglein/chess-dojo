import { endOfLocalDay, localDate } from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { useEffect, useState } from 'react';

/** Calls back when the page is looked at again, as timers can be late after a device has slept. */
function onReturn(callback: () => void): () => void {
    document.addEventListener('visibilitychange', callback);
    window.addEventListener('focus', callback);
    return () => {
        document.removeEventListener('visibilitychange', callback);
        window.removeEventListener('focus', callback);
    };
}

/** Returns the day it is for the player (YYYY-MM-DD). It changes at their midnight. */
export function useToday(): string {
    const [today, setToday] = useState(() => localDate(new Date()));

    useEffect(() => {
        let timer: ReturnType<typeof setTimeout>;
        const update = () => {
            clearTimeout(timer);
            const now = new Date();
            setToday(localDate(now));
            timer = setTimeout(
                update,
                endOfLocalDay(localDate(now)).getTime() - now.getTime() + 50,
            );
        };
        update();
        const stop = onReturn(update);
        return () => {
            clearTimeout(timer);
            stop();
        };
    }, []);

    return today;
}

/** Returns the time left until a day (YYYY-MM-DD) ends for the player, in milliseconds. */
export function useTimeLeft(day: string): number {
    const [now, setNow] = useState(() => Date.now());

    useEffect(() => {
        const update = () => setNow(Date.now());
        const timer = setInterval(update, 1000);
        const stop = onReturn(update);
        return () => {
            clearInterval(timer);
            stop();
        };
    }, []);

    return Math.max(0, endOfLocalDay(day).getTime() - now);
}
