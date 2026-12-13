'use client';

import { useApi } from '@/api/Api';
import { useAuth } from '@/auth/Auth';
import { Game } from '@/database/game';
import { OpeningColor, OpeningRepertoire } from '@/database/openings';
import {
    findFirstDeviationAcross,
    FirstDeviation,
} from '@jackstenglein/chess-dojo-common/src/openings/compare';
import { Chess } from '@jackstenglein/chess';
import { useEffect, useMemo, useState } from 'react';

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
    if (game.headers?.White === username || owner === username && white) {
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
 * Loads active repertoires for the played color and computes first deviation.
 */
export function useOpeningDeviation(game: Game | undefined, colorOverride?: OpeningColor | null) {
    const api = useApi();
    const { user } = useAuth();
    const [repertoires, setRepertoires] = useState<OpeningRepertoire[]>([]);
    const color =
        colorOverride ?? colorPlayedByUser(game, user?.username) ?? ('white' as OpeningColor);

    useEffect(() => {
        if (!user) {
            setRepertoires([]);
            return;
        }
        api.listOpenings(color)
            .then(async (resp) => {
                const summaries = resp.data.repertoires.filter((r) => r.active);
                const full: OpeningRepertoire[] = [];
                for (const s of summaries) {
                    try {
                        const detail = await api.getOpening(s.owner, s.id);
                        full.push(detail.data.repertoire);
                    } catch {
                        // skip inaccessible
                    }
                }
                setRepertoires(full);
            })
            .catch(() => setRepertoires([]));
    }, [api, user, color, game?.cohort, game?.id]);

    const deviation: FirstDeviation | null = useMemo(() => {
        if (!game?.pgn || repertoires.length === 0) {
            return null;
        }
        try {
            const chess = new Chess({ pgn: game.pgn });
            const sans = chess.history();
            return findFirstDeviationAcross(
                repertoires.map((r) => ({
                    owner: r.owner,
                    id: r.id,
                    color: r.color,
                    active: r.active,
                    pgn: r.pgn,
                })),
                sans,
                color,
            );
        } catch {
            return null;
        }
    }, [game?.pgn, repertoires, color]);

    return { deviation, color, repertoires };
}
