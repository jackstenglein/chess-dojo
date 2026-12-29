'use client';

import { EventType, trackEvent } from '@/analytics/events';
import { useApi } from '@/api/Api';
import { CreateGameResponse, isGame } from '@/api/gameApi';
import { Request, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import { useFolderError } from '@/components/games/edit/FolderErrorSnackbar';
import useGame from '@/context/useGame';
import { Game } from '@/database/game';
import { claimUnsavedTime } from '@/games/time/annotationTimeStore';
import { getGameNotes } from '@/games/time/gameProgress';
import { useRouter } from '@/hooks/useRouter';
import { MY_GAMES_DIRECTORY_ID } from '@jackstenglein/chess-dojo-common/src/database/directory';
import {
    CreateGameRequest,
    UpdateGameRequest,
} from '@jackstenglein/chess-dojo-common/src/database/game';
import { AppRouterInstance } from 'next/dist/shared/lib/app-router-context.shared-runtime';
import { useSessionStorage } from 'usehooks-ts';

const STAGED_CREATE_GAME_KEY = 'useSaveGame:stageCreateGame';

export interface UseSaveGameFields {
    createGame: (req: CreateGameRequest, onNavigate?: () => void) => Promise<boolean>;
    updateGame: (req: UpdateGameRequest) => Promise<Game | undefined>;
    setStagedGame: (req: CreateGameRequest) => void;
    stagedGame: CreateGameRequest | null;
    request: Request<string>;
}

export default function useSaveGame(): UseSaveGameFields {
    const api = useApi();
    const { user } = useAuth();
    const request = useRequest<string>();
    const [stagedGame, setStagedGame] = useSessionStorage<CreateGameRequest | null>(
        STAGED_CREATE_GAME_KEY,
        null,
    );
    const { game, updatedAtRef } = useGame();
    const router = useRouter();
    const { showFolderError } = useFolderError();

    const createGame = async (createReq: CreateGameRequest, onNavigate?: () => void) => {
        request.onStart();
        try {
            const response = await api.createGame(createReq);
            showFolderError(response.data);
            if (user && isGame(response.data)) {
                const { directory } = createReq;
                claimUnsavedTime(
                    {
                        username: user.username,
                        gameId: response.data.id,
                        notes: getGameNotes(response.data),
                    },
                    directory?.owner === user.username &&
                        directory.id === MY_GAMES_DIRECTORY_ID &&
                        !response.data.directoryError,
                );
            }
            onCreateGame(createReq, response.data, router, onNavigate);

            if (isGame(response.data)) {
                request.onSuccess();
            } else {
                request.onSuccess(`Created ${response.data.count} games`);
            }
            setStagedGame(null);
            return true;
        } catch (err) {
            request.onFailure(err);
            return false;
        }
    };

    const updateGame = async (updateReq: UpdateGameRequest) => {
        if (!game) {
            return;
        }

        request.onStart();
        try {
            const response = await api.updateGame(game.cohort, game.id, {
                ...updateReq,
                updatedAt:
                    updatedAtRef?.current ||
                    updateReq.updatedAt ||
                    game.updatedAt ||
                    game.createdAt ||
                    '',
            });
            request.onSuccess();
            return response.data;
        } catch (err) {
            request.onFailure(err);
        }
    };

    return {
        setStagedGame,
        stagedGame,
        createGame,
        updateGame,
        request,
    };
}

function onCreateGame(
    req: CreateGameRequest,
    data: CreateGameResponse,
    router: AppRouterInstance,
    onNavigate?: () => void,
) {
    if (isGame(data)) {
        const game = data;
        trackEvent(EventType.SubmitGame, {
            count: 1,
            method: req.type,
        });

        if (onNavigate) {
            onNavigate();
            return;
        }

        const urlSafeId = game.id.replaceAll('?', '%3F');
        let newUrl = `/games/${game.cohort.replaceAll('+', '%2B')}/${urlSafeId}`;

        if (req.directory && !data.directoryError) {
            newUrl += `?directory=${req.directory.id}&directoryOwner=${req.directory.owner}`;
        }

        router.push(newUrl);
    } else {
        const count = data.count;
        trackEvent(EventType.SubmitGame, {
            count: count,
            method: req.type,
        });
        setTimeout(() => router.push('/profile?view=games'), 1500);
    }
}
