import { toPgnDate } from '@/api/gameApi';
import { useAuth } from '@/auth/Auth';
import { useChess } from '@/board/pgn/PgnBoard';
import { SaveGameForm } from '@/components/games/edit/SaveGameDialog';
import { Chess } from '@jackstenglein/chess';
import { MY_GAMES_DIRECTORY_ID } from '@jackstenglein/chess-dojo-common/src/database/directory';
import {
    CreateGameRequest,
    GameImportTypes,
} from '@jackstenglein/chess-dojo-common/src/database/game';
import { useState } from 'react';
import useSaveGame from './useSaveGame';

/**
 * A hook that encapsulates functionality for the UnsavedGameBanner and UnsavedGameIcon.
 */
export function useUnsavedGame(chessProp?: Chess) {
    const [showDialog, setShowDialog] = useState(false);
    const [showBanner, setShowBanner] = useState(true);
    const { user } = useAuth();
    const { createGame, stagedGame: savedStagedGame, setStagedGame, request } = useSaveGame();
    // The save dialog shows My Games until another folder is chosen.
    const stagedGame = {
        ...(savedStagedGame ?? { pgnText: '', type: GameImportTypes.manual }),
        directory:
            savedStagedGame?.directory ??
            (user && { owner: user.username, id: MY_GAMES_DIRECTORY_ID }),
    } as CreateGameRequest;
    const { chess: chessContext } = useChess();

    const chess = chessProp ?? chessContext;
    const onSubmit = async (form: SaveGameForm, onNavigate?: () => void) => {
        if (!chess) {
            return;
        }

        chess.setHeader('White', form.white);
        chess.setHeader('Black', form.black);
        chess.setHeader('Result', form.result);
        chess.setHeader('Date', toPgnDate(form.date) ?? '???.??.??');

        const pgnText = chess.pgn.render();
        const req: CreateGameRequest = { ...stagedGame };
        req.pgnText = pgnText;
        req.publish = form.publish;
        req.orientation = form.orientation;

        if (form.skipFolder) {
            req.directory = undefined;
        }

        const success = await createGame(req, onNavigate);
        if (success) {
            setShowDialog(false);
        }
    };

    return {
        showDialog,
        setShowDialog,
        showBanner,
        setShowBanner,
        request,
        onSubmit,
        stagedGame,
        setStagedGame,
    };
}
