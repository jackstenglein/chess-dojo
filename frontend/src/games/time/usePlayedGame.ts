import { Game } from '@/database/game';
import { Chess, EventType } from '@jackstenglein/chess';
import { useEffect, useRef } from 'react';
import { estimateGameDuration, getGameDuration, isShortGame } from './gameDuration';
import { getGameDate, getGameNotes } from './gameProgress';
import { PlayedGame, setPlayedGame } from './playedGameStore';
import { getTrainingLinks } from './trainingLinks';

/** Headers often change together, such as when the settings are saved. */
const HEADER_DELAY_MS = 1000;

/**
 * Returns how the game should be logged, undefined if it should not be, or null if that is
 * unknown because the game has no date.
 */
export function getPlayedGame(
    game: Pick<Game, 'unlisted' | 'headers' | 'createdAt'>,
    chess: Chess,
): PlayedGame | undefined | null {
    if (!getTrainingLinks(chess, game.createdAt).classical || isShortGame(chess)) {
        return undefined;
    }
    const date = getGameDate(chess.header().getRawValue('Date'))?.toISODate();
    if (!date) {
        return null;
    }
    const headers = {
        ...game.headers,
        White: chess.header().tags.White ?? '',
        Black: chess.header().tags.Black ?? '',
    };
    return {
        date,
        minutes: getGameDuration(chess) ?? estimateGameDuration(chess) ?? 0,
        notes: getGameNotes({ unlisted: game.unlisted, headers }),
    };
}

/**
 * Keeps the user's game in My Games logged as a played classical game, for PlayedGameLogger to
 * save. The game is checked when it is opened, when its headers change and when the user leaves,
 * so moves and clock times count once the user is done.
 * @param game The open game.
 * @param chess The chess instance of the open game.
 * @param enabled Whether the game is the user's own and in My Games.
 */
export function usePlayedGame(game: Game | undefined, chess: Chess | undefined, enabled: boolean) {
    const latest = useRef(game);
    useEffect(() => {
        latest.current = game;
    });

    const gameId = game?.id;
    const username = game?.owner;
    useEffect(() => {
        if (!enabled || !chess || !gameId || !username) {
            return;
        }

        const check = () => {
            const current = latest.current;
            const played = current?.id === gameId ? getPlayedGame(current, chess) : null;
            if (played !== null) {
                setPlayedGame(username, gameId, played);
            }
        };
        let timeout: ReturnType<typeof setTimeout> | undefined;
        const observer = {
            types: [EventType.UpdateHeader],
            handler: () => {
                clearTimeout(timeout);
                timeout = setTimeout(check, HEADER_DELAY_MS);
            },
        };

        check();
        chess.addObserver(observer);
        window.addEventListener('pagehide', check);
        return () => {
            clearTimeout(timeout);
            chess.removeObserver(observer);
            window.removeEventListener('pagehide', check);
            check();
        };
    }, [enabled, chess, gameId, username]);
}
