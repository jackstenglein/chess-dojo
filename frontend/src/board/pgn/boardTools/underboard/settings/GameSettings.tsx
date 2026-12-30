import { EventType, trackEvent } from '@/analytics/events';
import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { isMissingData } from '@/api/gameApi';
import { useAuth, useFreeTier } from '@/auth/Auth';
import useGame from '@/context/useGame';
import { Game, PgnHeaders } from '@/database/game';
import { GameInfoFields } from '@/games/edit/GameInfoFields';
import { MissingGameDataPreflight } from '@/games/edit/MissingGameDataPreflight';
import { EditableGameInfo, getChangedHeaders, readGameInfo } from '@/games/edit/gameInfo';
import {
    formatTrainingLinks,
    getTrainingLinks,
    TRAINING_LOG_TAG,
    TrainingLinks,
} from '@/games/time/trainingLinks';
import DeleteGameButton from '@/games/view/DeleteGameButton';
import { useIsInMyGames } from '@/hooks/useIsInMyGames';
import { useRouter } from '@/hooks/useRouter';
import { Chess, EventType as ChessEventType } from '@jackstenglein/chess';
import {
    GameHeader,
    GameImportTypes,
    GameOrientation,
    GameOrientations,
    UpdateGameRequest,
} from '@jackstenglein/chess-dojo-common/src/database/game';
import {
    Button,
    Checkbox,
    FormControl,
    FormControlLabel,
    FormGroup,
    FormHelperText,
    FormLabel,
    Radio,
    RadioGroup,
    Stack,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useReducer, useState } from 'react';
import { useChess } from '../../../PgnBoard';
import AnnotationWarnings from '../../../annotations/AnnotationWarnings';
import RequestReviewDialog from './RequestReviewDialog';

interface GameSettingsProps {
    game: Game;
    onSaveGame?: (g: Game) => void;
}

const GameSettings: React.FC<GameSettingsProps> = ({ game, onSaveGame }) => {
    const t = useTranslations('analysisBoard.underboard.settings');
    const initialVisibility = game.unlisted ? 'unlisted' : 'published';
    const initialOrientation = game.orientation ?? GameOrientations.white;

    const isFreeTier = useFreeTier();
    const [visibility, setVisibility] = useState(initialVisibility);
    const [orientation, setOrientation] = useState<GameOrientation>(initialOrientation);
    const { user } = useAuth();
    const router = useRouter();

    useEffect(() => {
        setVisibility(initialVisibility);
        setOrientation(initialOrientation);
    }, [initialVisibility, initialOrientation, setVisibility, setOrientation]);

    const { info, onChangeInfo, links, onChangeLinks, headerChanges, reset } = useGameDetails(game);
    const canLog = useIsInMyGames(game, game.owner === user?.username);

    const unlisted = visibility === 'unlisted';
    const dirty =
        Object.keys(headerChanges).length > 0 ||
        orientation !== game.orientation ||
        (game.unlisted ?? false) !== unlisted;

    return (
        <Stack
            spacing={5}
            sx={{
                mt: 1,
            }}
        >
            <AnnotationWarnings />

            <Stack spacing={3}>
                <Typography variant='h5'>{t('gameSettingsTitle')}</Typography>

                <Stack spacing={2}>
                    <GameInfoFields narrow info={info} onChange={onChangeInfo} />

                    {canLog && (
                        <FormControl>
                            <FormLabel>{t('trainingLogLabel')}</FormLabel>
                            <FormGroup row>
                                <FormControlLabel
                                    control={
                                        <Checkbox
                                            checked={links.classical}
                                            onChange={(e) =>
                                                onChangeLinks({ classical: e.target.checked })
                                            }
                                        />
                                    }
                                    label={t('classicalGamesLabel')}
                                />
                                <FormControlLabel
                                    control={
                                        <Checkbox
                                            checked={links.annotate}
                                            onChange={(e) =>
                                                onChangeLinks({ annotate: e.target.checked })
                                            }
                                        />
                                    }
                                    label={t('annotateGamesLabel')}
                                />
                            </FormGroup>
                        </FormControl>
                    )}

                    <FormControl>
                        <FormLabel>{t('defaultOrientationLabel')}</FormLabel>
                        <RadioGroup
                            row
                            value={orientation}
                            onChange={(e) => setOrientation(e.target.value as GameOrientation)}
                        >
                            <FormControlLabel
                                value={GameOrientations.white}
                                control={<Radio />}
                                label={t('whiteOrientationLabel')}
                            />
                            <FormControlLabel
                                value={GameOrientations.black}
                                control={<Radio />}
                                label={t('blackOrientationLabel')}
                            />
                        </RadioGroup>
                    </FormControl>

                    <FormControl disabled={isFreeTier}>
                        <FormLabel>{t('visibilityLabel')}</FormLabel>
                        <RadioGroup
                            row
                            value={visibility}
                            onChange={(e) => setVisibility(e.target.value)}
                        >
                            <FormControlLabel
                                value='published'
                                control={<Radio disabled={isFreeTier} />}
                                label={t('publishedLabel')}
                            />
                            <FormControlLabel
                                value='unlisted'
                                control={<Radio disabled={isFreeTier} />}
                                label={t('unlistedLabel')}
                            />
                        </RadioGroup>
                        {isFreeTier && (
                            <FormHelperText>{t('freeTierUnlistedOnlyMessage')}</FormHelperText>
                        )}
                    </FormControl>
                </Stack>
            </Stack>

            <Stack spacing={2}>
                <SaveGameButton
                    game={game}
                    dirty={dirty}
                    headerChanges={headerChanges}
                    orientation={orientation}
                    unlisted={unlisted}
                    onSaveGame={(game) => {
                        reset();
                        onSaveGame?.(game);
                    }}
                />

                <RequestReviewDialog game={game} />

                <Button
                    variant='outlined'
                    onClick={() => router.push(`/games/${game.cohort}/${game.id}/edit`)}
                >
                    {t('replacePgnButton')}
                </Button>
                <DeleteGameButton
                    variant='contained'
                    games={[{ cohort: game.cohort, id: game.id }]}
                />
            </Stack>
        </Stack>
    );
};

/** Returns the game's details with the user's unsaved changes, and the headers they change. */
function useGameDetails(game: Game) {
    const { chess: boardChess } = useChess();
    const chess = useMemo(() => boardChess ?? new Chess({ pgn: game.pgn }), [boardChess, game.pgn]);
    const [infoChanges, setInfoChanges] = useState<Partial<EditableGameInfo>>({});
    const [linkChanges, setLinkChanges] = useState<Partial<TrainingLinks>>({});

    // The headers can also change outside of the settings, such as in the tags.
    const [, onHeadersChanged] = useReducer((count: number) => count + 1, 0);
    useEffect(() => {
        const observer = { types: [ChessEventType.UpdateHeader], handler: onHeadersChanged };
        chess.addObserver(observer);
        return () => chess.removeObserver(observer);
    }, [chess]);

    const oldInfo = readGameInfo(chess);
    const info = { ...oldInfo, ...infoChanges };
    const oldLinks = getTrainingLinks(chess, game.createdAt);
    const links = { ...oldLinks, ...linkChanges };
    const headerChanges = getChangedHeaders(info, oldInfo);
    if (links.classical !== oldLinks.classical || links.annotate !== oldLinks.annotate) {
        headerChanges[TRAINING_LOG_TAG] = formatTrainingLinks(links);
    }

    return {
        info,
        onChangeInfo: (values: Partial<EditableGameInfo>) =>
            setInfoChanges((old) => ({ ...old, ...values })),
        links,
        onChangeLinks: (values: Partial<TrainingLinks>) =>
            setLinkChanges((old) => ({ ...old, ...values })),
        headerChanges,
        reset: () => {
            setInfoChanges({});
            setLinkChanges({});
        },
    };
}

interface SaveGameButtonProps {
    game: Game;
    unlisted: boolean;
    orientation: GameOrientation;
    /** The headers changed in the settings, by name. */
    headerChanges: Record<string, string>;
    dirty: boolean;
    onSaveGame?: (g: Game) => void;
}

const SaveGameButton = ({
    game,
    unlisted,
    orientation,
    headerChanges,
    dirty,
    onSaveGame,
}: SaveGameButtonProps) => {
    const t = useTranslations('analysisBoard.underboard.settings');
    const { chess } = useChess();
    const api = useApi();
    const request = useRequest();
    const [showPreflight, setShowPreflight] = useState<boolean>(false);
    const loading = request.isLoading();
    const { updatedAtRef } = useGame();

    const { White, Black, Date } = headerChanges;
    const headers: PgnHeaders = {
        ...game.headers,
        ...(White !== undefined && { White }),
        ...(Black !== undefined && { Black }),
        ...(Date !== undefined && { Date }),
    };

    const isPublishing = (game.unlisted ?? false) && !unlisted;
    const needsPreflight = !unlisted && isMissingData({ ...game, headers });

    const onShowPreflight = () => {
        setShowPreflight(true);
    };

    const onClosePreflight = () => {
        setShowPreflight(false);
        request.reset();
    };

    const onSave = (newHeaders?: GameHeader, newOrientation?: GameOrientation) => {
        request.onStart();

        if (!newHeaders && Object.keys(headerChanges).length > 0) {
            newHeaders = {
                white: headers.White || '?',
                black: headers.Black || '??',
                result: headers.Result,
                date: headers.Date,
            };
        }

        const update: Partial<UpdateGameRequest> = {
            type: newHeaders ? GameImportTypes.editor : undefined,
            cohort: game.cohort,
            id: game.id,
            updatedAt: updatedAtRef?.current || game.updatedAt || game.createdAt || '',
            orientation: newOrientation || orientation,
            timelineId: game.timelineId,
        };

        if (isPublishing) {
            update.unlisted = false;
        } else if (!game.unlisted && unlisted) {
            update.unlisted = true;
        }

        if (newHeaders) {
            const pgnHeaders = {
                White: newHeaders.white,
                Black: newHeaders.black,
                Date: newHeaders.date,
            };

            for (const [name, value] of Object.entries({ ...headerChanges, ...pgnHeaders })) {
                chess?.setHeader(name, value);
            }

            update.headers = newHeaders;
            update.pgnText = chess?.renderPgn();
        }

        api.updateGame(game.cohort, game.id, update)
            .then((resp) => {
                trackEvent(EventType.UpdateGame, {
                    method: 'settings',
                    dojo_cohort: game.cohort,
                });

                if (updatedAtRef && resp.data.updatedAt) {
                    // Otherwise the next autosave looks like it is from an outdated tab.
                    updatedAtRef.current = resp.data.updatedAt;
                }
                onSaveGame?.(resp.data);
                request.onSuccess();
                setShowPreflight(false);
            })
            .catch((err) => {
                request.onFailure(err);
            });
    };

    return (
        <>
            <RequestSnackbar request={request} showSuccess />
            <Button
                variant='contained'
                disabled={!dirty}
                loading={loading}
                onClick={() => (needsPreflight ? onShowPreflight() : onSave())}
            >
                {isPublishing ? t('publishButton') : t('saveChangesButton')}
            </Button>
            <MissingGameDataPreflight
                open={showPreflight}
                onClose={onClosePreflight}
                initHeaders={headers}
                initOrientation={orientation}
                onSubmit={onSave}
                loading={loading}
            >
                {t('missingGameDataMessage')}
            </MissingGameDataPreflight>
        </>
    );
};

export default GameSettings;
