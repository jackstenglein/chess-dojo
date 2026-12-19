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
 * Resolves which color the signed-in member played in a game (by username/display match).
 */
export function colorPlayedByUser(game: Game | undefined, username?: string): OpeningColor | null {
    if (!game || !username) {
        return null;
    }
    const white = game.headers?.White || '';
    const black = game.headers?.Black || '';
    const owner = game.owner || '';
    if (game.headers?.White === username || (owner === username && white)) {
        // Prefer explicit player fields when present on game object.
    }
    const players = (game as { players?: { white?: string; black?: string } }).players;
    if (players?.white === username) {
        return 'white';
    }
    if (players?.black === username) {
        return 'black';
    }
    if (white.toLowerCase().includes(username.toLowerCase())) {
        return 'white';
    }
    if (black.toLowerCase().includes(username.toLowerCase())) {
        return 'black';
    }
    // Non-owned games: still mark using owner's color if the viewer is the owner.
    if (game.owner === username) {
        // Fall back to white if we cannot tell — callers may override.
        return 'white';
    }
    // Viewer comparing opponent games: default to white unless Black matches display.
    return 'white';
}

/**
 * Loads active repertoires for the played color (session-cached) and computes first deviation.
 */
export function useOpeningDeviation(game: Game | undefined, colorOverride?: OpeningColor | null) {
    const api = useApi();
    const { user } = useAuth();
    const [cached, setCached] = useState<CachedOpeningRepertoire[]>([]);
    const color = colorOverride ?? colorPlayedByUser(game, user?.username) ?? 'white';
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
        if (!user) {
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
        if (!game?.pgn || cached.length === 0) {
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
