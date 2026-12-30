import { useAuth } from '@/auth/Auth';
import { TimerContext } from '@/components/timer/TimerContext';
import { Game } from '@/database/game';
import { Chess, EventType } from '@jackstenglein/chess';
import { use, useCallback, useEffect, useRef } from 'react';
import {
    addAnnotationTime,
    ANNOTATION_VISIT_END_EVENT,
    CarriedTime,
    takeCarriedTime,
} from './annotationTimeStore';
import { getGameNotes } from './gameProgress';
import { getTrainingLinks } from './trainingLinks';
import { useActiveTime } from './useActiveTime';

/** The changes to a game that count as annotating it. */
const ANNOTATION_EVENTS = [
    EventType.NewVariation,
    EventType.UpdateComment,
    EventType.UpdateNags,
    EventType.UpdateDrawables,
    EventType.DeleteMove,
    EventType.DeleteBeforeMove,
    EventType.PromoteVariation,
];

/** Calls onAnnotate each time the game is annotated. */
export function observeAnnotations(chess: Chess, onAnnotate: () => void) {
    const observer = { types: ANNOTATION_EVENTS, handler: onAnnotate };
    chess.addObserver(observer);
    return () => chess.removeObserver(observer);
}

/**
 * Tracks the time the user spends annotating their own game in My Games, for
 * AnnotationTimeLogger to log. A visit counts once the user annotates something, from its
 * start. Nothing counts while the work timer runs, as that time is logged from the timer.
 * @param game The open game.
 * @param chess The chess instance of the open game.
 * @param isInMyGames Whether the game is in My Games.
 * @returns A function to call each time the user annotates the game.
 */
export function useAnnotationTime(
    game: Game | undefined,
    chess: Chess | undefined,
    isInMyGames: boolean,
): () => void {
    const { user } = useAuth();
    const timer = use(TimerContext);
    const isOwner = Boolean(user) && game?.owner === user?.username;
    const visit = useRef<CarriedTime>({ ms: 0, edited: false });

    const gameId = game?.id;
    const latest = useRef({ game, chess, user, isInMyGames });
    useEffect(() => {
        latest.current = { game, chess, user, isInMyGames };
    });

    const save = useCallback(() => {
        const { game, chess, user, isInMyGames } = latest.current;
        if (!game || !user || !isInMyGames || !visit.current.edited) {
            return;
        }
        if (chess && !getTrainingLinks(chess, game.createdAt).annotate) {
            visit.current.ms = 0;
            return;
        }
        addAnnotationTime({
            username: user.username,
            gameId: game.id,
            notes: getGameNotes(game),
            ms: visit.current.ms,
        });
        visit.current.ms = 0;
    }, []);

    // Before the effect below, so that the last of a visit is saved before the visit ends.
    useActiveTime(isOwner && !timer?.isRunning, (ms) => {
        visit.current.ms += ms;
        save();
    });

    useEffect(() => {
        if (!isOwner || !gameId) {
            return;
        }
        const carried = takeCarriedTime(gameId);
        visit.current.ms += carried.ms;
        visit.current.edited ||= carried.edited;
        return () => {
            visit.current = { ms: 0, edited: false };
            window.dispatchEvent(new Event(ANNOTATION_VISIT_END_EVENT));
        };
    }, [isOwner, gameId]);

    return useCallback(() => {
        visit.current.edited = true;
    }, []);
}
