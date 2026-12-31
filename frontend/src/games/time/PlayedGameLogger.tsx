'use client';

import { EventType, trackEvent } from '@/analytics/events';
import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import { CLASSICAL_GAMES_TASK_ID } from '@/components/profile/trainingPlan/suggestedTasks';
import { logger } from '@/logging/logger';
import { useTranslations } from 'next-intl';
import { useEffect, useEffectEvent } from 'react';
import { syncPlayedGame } from './gameProgress';
import { inTurn } from './inTurn';
import { finishPlayedGame, listPendingGames, PLAYED_GAME_EVENT } from './playedGameStore';

/** Logs the games found by usePlayedGame to the user's training plan. */
export function PlayedGameLogger() {
    const t = useTranslations('games.playedGame');
    const api = useApi();
    const username = useAuth().user?.username;
    const request = useRequest<string>();

    const flush = useEffectEvent(async () => {
        if (!username || !listPendingGames(username).length) {
            return;
        }
        await inTurn(async () => {
            for (const record of listPendingGames(username)) {
                try {
                    const result = await syncPlayedGame(api, record);
                    finishPlayedGame(record, true);
                    if (result === 'logged') {
                        trackEvent(EventType.UpdateProgress, {
                            requirement_id: CLASSICAL_GAMES_TASK_ID,
                            incremental_minutes: record.game?.minutes,
                            source: 'played_game',
                        });
                        request.onSuccess(t('gameLogged'));
                    }
                } catch (err) {
                    finishPlayedGame(record, false);
                    logger.error?.('Failed to log a played game: ', err);
                }
            }
        });
    });

    useEffect(() => {
        const onPlayedGame = () => void flush();
        onPlayedGame();
        window.addEventListener(PLAYED_GAME_EVENT, onPlayedGame);
        return () => window.removeEventListener(PLAYED_GAME_EVENT, onPlayedGame);
    }, [username]);

    return <RequestSnackbar request={request} showSuccess />;
}
