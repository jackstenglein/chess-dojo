import { TimeFormat } from '@/database/user';
import { getTimeZonedDate } from '@jackstenglein/chess-dojo-common/src/dates/dates';
import { datetime } from 'rrule';

export { getTimeZonedDate };

export function toDojoDateString(
    date: Date,
    timezone: string | undefined,
    timezoneDirection: 'forward' | 'backward' = 'backward',
    options?: Intl.DateTimeFormatOptions,
): string {
    date = getTimeZonedDate(date, timezone, timezoneDirection);
    return date.toLocaleDateString(undefined, options);
}

export function toDojoTimeString(
    date: Date,
    timezone: string | undefined,
    timeFormat: TimeFormat | undefined,
    timezoneDirection: 'forward' | 'backward' = 'backward',
    options?: Intl.DateTimeFormatOptions,
): string {
    date = getTimeZonedDate(date, timezone, timezoneDirection);
    timeFormat = timeFormat || TimeFormat.TwelveHour;
    return date.toLocaleTimeString(undefined, {
        hour12: timeFormat === TimeFormat.TwelveHour,
        hour: 'numeric',
        minute: 'numeric',
        ...options,
    });
}

/**
 * Converts the given date to an RRule date. See https://github.com/aldabil21/react-scheduler/pull/404.
 * @param date The date to convert.
 * @returns An RRule date which can be passed to the react-scheduler library.
 */
export function toRRuleDate(date: Date) {
    return datetime(
        date.getFullYear(),
        date.getMonth() + 1,
        date.getDate(),
        date.getHours(),
        date.getMinutes(),
    );
}
