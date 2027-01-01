'use client';

import { useApi } from '@/api/Api';
import { useAuth } from '@/auth/Auth';
import { Game } from '@/database/game';
import { OpeningColor } from '@/database/openings';
import { Chess } from '@jackstenglein/chess';
import {
    findFirstDeviationAcross,
    FirstDeviation,
} from '@jackstenglein/chess-dojo-common/src/openings/compare';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
    CachedOpeningRepertoire,
    clearCachedOpeningRepertoiresForUser,
    syncActiveOpeningRepertoires,
} from './openingRepertoireCache';

/**
 * Resolves which color the signed-in member played in a game. Only the member's own games
 * count, and the saved orientation is the side they played.
 * @returns The color, or null if the game is not the member's.
 */
export function colorPlayedByUser(game: Game | undefined, username?: string): OpeningColor | null {
    if (!game || !username || game.owner !== username) {
        return null;
    }
    return game.orientation === 'black' ? 'black' : 'white';
}

/**
 * Loads active repertoires for the played color (session-cached) and computes first deviation.
 * Games the member did not play are never compared with their repertoires.
 */
export function useOpeningDeviation(game: Game | undefined, colorOverride?: OpeningColor | null) {
    const api = useApi();
    const { user } = useAuth();
    const [cached, setCached] = useState<CachedOpeningRepertoire[]>([]);
    const color = colorOverride ?? colorPlayedByUser(game, user?.username);
    const previousUsername = useRef<string | undefined>(user?.username);

    useEffect(() => {
        const prev = previousUsername.current;
        const next = user?.username;
        if (prev && prev !== next) {
            clearCachedOpeningRepertoiresForUser(prev);
        }
        if (!next && prev) {
            clearCachedOpeningRepertoiresForUser(prev);
        }
        previousUsername.current = next;
    }, [user?.username]);

    useEffect(() => {
        if (!user || !color) {
            setCached([]);
            return;
        }
        let cancelled = false;
        api.listOpenings(color)
            .then(async (resp) => {
                const next = await syncActiveOpeningRepertoires(
                    user.username,
                    resp.data.repertoires,
                    async (owner, id) => {
                        const detail = await api.getOpening(owner, id);
                        return detail.data.repertoire;
                    },
                    { color },
                );
                if (!cancelled) {
                    setCached(next);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setCached([]);
                }
            });
        return () => {
            cancelled = true;
        };
    }, [api, user, color, game?.cohort, game?.id]);

    const deviation: FirstDeviation | null = useMemo(() => {
        if (!game?.pgn || !color || cached.length === 0) {
            return null;
        }
        try {
            const chess = new Chess({ pgn: game.pgn });
            const sans = chess.history().map((m) => m.san);
            return findFirstDeviationAcross(
                cached.map((r) => ({
                    owner: r.owner,
                    id: r.id,
                    color: r.color,
                    active: r.active,
                    pgn: r.pgn,
                    chess: r.chess,
                })),
                sans,
                color,
            );
        } catch {
            return null;
        }
    }, [game?.pgn, cached, color]);

    return {
        deviation,
        color,
        repertoires: cached,
    };
}
