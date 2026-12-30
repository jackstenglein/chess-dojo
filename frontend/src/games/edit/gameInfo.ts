import { parsePgnDate, stripTagValue, toPgnDate } from '@/api/gameApi';
import { Chess } from '@jackstenglein/chess';
import { DateTime } from 'luxon';

/** The info about a game that the user can fill in. */
export interface EditableGameInfo {
    white: string;
    black: string;
    tournament: string;
    date: DateTime | null;
    /** The minutes each player starts with. */
    minutes: string;
    /** The seconds added each move. */
    increment: string;
}

export const EMPTY_GAME_INFO: EditableGameInfo = {
    white: '',
    black: '',
    tournament: '',
    date: null,
    minutes: '',
    increment: '',
};

/** Reads the info from the game's headers. A time control the form can't show is left empty. */
export function readGameInfo(chess: Chess): EditableGameInfo {
    const { tags } = chess.header();
    const timeControl = /^(\d+)(?:\+(\d+))?$/.exec(chess.header().getRawValue('TimeControl') ?? '');
    const seconds = parseInt(timeControl?.[1] ?? '0');
    const hasMinutes = seconds > 0 && seconds % 60 === 0;
    return {
        white: stripTagValue(tags.White),
        black: stripTagValue(tags.Black),
        tournament: stripTagValue(tags.Event),
        date: parsePgnDate(chess.header().getRawValue('Date')),
        minutes: hasMinutes ? `${seconds / 60}` : '',
        increment: hasMinutes ? (timeControl?.[2] ?? '') : '',
    };
}

/**
 * Returns the headers to change for the game to have the new info. Headers whose info did not
 * change are left out, so that what the form can't show is kept.
 */
export function getChangedHeaders(
    info: EditableGameInfo,
    old: EditableGameInfo,
): Record<string, string> {
    const headers: Record<string, string> = {};
    if (info.white.trim() !== old.white) {
        headers.White = info.white.trim();
    }
    if (info.black.trim() !== old.black) {
        headers.Black = info.black.trim();
    }
    if (info.tournament.trim() !== old.tournament) {
        headers.Event = info.tournament.trim();
    }
    const date = toHeaderDate(info.date);
    if (date !== toHeaderDate(old.date)) {
        headers.Date = date;
    }
    if (info.minutes !== old.minutes || info.increment !== old.increment) {
        const seconds = 60 * (parseInt(info.minutes) || 0);
        const increment = parseInt(info.increment) || 0;
        const suffix = increment ? `+${increment}` : '';
        headers.TimeControl = seconds ? `${seconds}${suffix}` : '';
    }
    return headers;
}

function toHeaderDate(date: DateTime | null): string {
    return (date?.isValid && toPgnDate(date)) || '';
}
