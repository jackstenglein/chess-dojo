import { useApi } from '@/api/Api';
import { useAuth } from '@/auth/Auth';
import { RenderPlayers } from '@/components/games/list/GameListItem';
import { DirectoryBreadcrumbs } from '@/components/profile/directories/DirectoryBreadcrumbs';
import {
    DirectoryCacheProvider,
    useDirectory,
    useDirectoryCache,
} from '@/components/profile/directories/DirectoryCache';
import { GameInfo } from '@/database/game';
import LoadingPage from '@/loading/LoadingPage';
import CohortIcon from '@/scoreboard/CohortIcon';
import {
    ALL_MY_UPLOADS_DIRECTORY_ID,
    Directory,
    DirectoryItem,
    DirectoryItemTypes,
    DirectoryVisibility,
    HOME_DIRECTORY_ID,
} from '@jackstenglein/chess-dojo-common/src/database/directory';
import { ChevronRight, Folder, Upload } from '@mui/icons-material';
import {
    Badge,
    Box,
    Checkbox,
    FormControlLabel,
    List,
    ListItem,
    ListItemButton,
    ListItemIcon,
    ListItemText,
    Stack,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import {
    createMyGamesSource,
    gameName,
    MyGamesImport,
    MyGamesPick,
    MyGamesProgress,
    readMyGames,
    rowsOf,
    uploadsFolder,
} from './myGames';

export type MyGamesReading =
    | { kind: 'none' }
    | { kind: 'reading' }
    | ({ kind: 'games' } & Pick<MyGamesImport, 'loose' | 'sections'>);

type ReadState = MyGamesProgress | ({ phase: 'done' } & MyGamesImport);

const NAMED_PROBLEMS = 5;

/** The index is the folder's row in its parent. */
interface Step {
    id: string;
    index: number;
}

function pickKey(parent: string, item: DirectoryItem): string {
    return item.type === DirectoryItemTypes.DIRECTORY ? item.id : `${parent}/${item.id}`;
}

/** Keep `onChange` stable so rendering the preview does not restart the import. */
export function MyGamesTab({ onChange }: { onChange: (reading: MyGamesReading) => void }) {
    return (
        <DirectoryCacheProvider>
            <MyGamesBrowser onChange={onChange} />
        </DirectoryCacheProvider>
    );
}

function MyGamesBrowser({ onChange }: { onChange: (reading: MyGamesReading) => void }) {
    const t = useTranslations('study.manage.add');
    const owner = useAuth().user?.username ?? '';
    const api = useApi();
    const source = useMemo(
        () =>
            createMyGamesSource(
                async (id) => (await api.getDirectory(owner, id)).data.directory,
                async (game) => {
                    const { data } = await api.getGame(game.cohort, game.id);
                    return data.unlisted && data.owner !== owner ? undefined : data.pgn;
                },
            ),
        [api, owner],
    );

    const [path, setPath] = useState<Step[]>([{ id: HOME_DIRECTORY_ID, index: -1 }]);
    const [picks, setPicks] = useState<ReadonlyMap<string, MyGamesPick>>(new Map());
    const [split, setSplit] = useState(true);
    const hasFolder = [...picks.values()].some((pick) => pick.kind === 'folder');
    const splitFolders = split && hasFolder;
    const [read, setRead] = useState<{
        picks: typeof picks;
        split: boolean;
        state: ReadState;
    }>();
    useEffect(() => {
        const list = [...picks.values()];
        if (!list.length) {
            onChange({ kind: 'none' });
            return;
        }
        onChange({ kind: 'reading' });
        const load = new AbortController();
        const show = (state: ReadState) => {
            if (!load.signal.aborted) setRead({ picks, split: splitFolders, state });
        };
        void readMyGames(list, splitFolders, source, show, load.signal).then(
            (result) => {
                if (load.signal.aborted) return;
                show({ phase: 'done', ...result });
                onChange({ kind: 'games', loose: result.loose, sections: result.sections });
            },
            (error: unknown) => {
                if (!load.signal.aborted) throw error;
            },
        );
        return () => load.abort();
    }, [picks, splitFolders, source, onChange]);
    const shown = read?.picks === picks && read.split === splitFolders ? read.state : undefined;

    const open = path[path.length - 1];
    const inUploads = open.id === ALL_MY_UPLOADS_DIRECTORY_ID;
    const stored = useDirectory(owner, inUploads ? HOME_DIRECTORY_ID : open.id);
    const uploads = useUploads(owner, inUploads, api);
    const directory = inUploads ? uploads.directory : stored.directory;
    const failed = inUploads ? uploads.failed : stored.request.isFailure();

    const { putBreadcrumb } = useDirectoryCache();
    const tDir = useTranslations('profile.directories');
    const uploadsName = tDir('navigationMenu.allMyUploads');
    useEffect(() => {
        putBreadcrumb({
            owner,
            id: ALL_MY_UPLOADS_DIRECTORY_ID,
            name: uploadsName,
            parent: HOME_DIRECTORY_ID,
        });
    }, [putBreadcrumb, owner, uploadsName]);

    const ancestors = path.slice(1).map((step) => step.id);
    const insideChecked = ancestors.some((id) => picks.has(id));
    const rows = directory ? rowsOf(directory) : [];
    if (open.id === HOME_DIRECTORY_ID && directory) {
        const firstGame = rows.findIndex((row) => row.type !== DirectoryItemTypes.DIRECTORY);
        rows.splice(firstGame < 0 ? rows.length : firstGame, 0, uploadsRow(uploadsName));
    }

    const toggle = (item: DirectoryItem, index: number) => {
        const key = pickKey(open.id, item);
        const place = [...path.slice(1).map((step) => step.index), index];
        setPicks((current) => {
            const next = new Map(current);
            if (next.has(key)) next.delete(key);
            else if (item.type === DirectoryItemTypes.DIRECTORY)
                next.set(key, {
                    kind: 'folder',
                    id: item.id,
                    name: item.metadata.name,
                    place,
                    ancestors,
                });
            else next.set(key, { kind: 'game', game: item.metadata, place, ancestors });
            return next;
        });
    };

    return (
        <Stack sx={{ gap: 1 }}>
            <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                {t('myGames.copied')}
            </Typography>
            <DirectoryBreadcrumbs
                owner={owner}
                id={open.id}
                variant='body1'
                currentProfile={owner}
                onClick={(crumb) => {
                    const at = path.findIndex((step) => step.id === crumb.id);
                    setPath(at >= 0 ? path.slice(0, at + 1) : [path[0]]);
                }}
            />
            <List
                dense
                sx={{
                    border: 1,
                    borderColor: 'divider',
                    borderRadius: 1,
                    maxHeight: 320,
                    overflowY: 'auto',
                    py: 0,
                }}
                data-testid='my-games-list'
            >
                {rows.map((item, index) => (
                    <MyGamesRow
                        key={item.id}
                        item={item}
                        checked={insideChecked || picks.has(pickKey(open.id, item))}
                        disabled={insideChecked}
                        checkable={item.id !== ALL_MY_UPLOADS_DIRECTORY_ID}
                        onToggle={() => toggle(item, index)}
                        onOpen={() => setPath([...path, { id: item.id, index }])}
                    />
                ))}
                {directory && rows.length === 0 && <EmptyRow />}
                {!directory && failed && (
                    <Typography variant='body2' sx={{ p: 2, color: 'text.secondary' }}>
                        {t('myGames.unavailable')}
                    </Typography>
                )}
                {!directory && !failed && <LoadingPage />}
            </List>
            {hasFolder && (
                <FormControlLabel
                    control={
                        <Checkbox checked={split} onChange={(_, checked) => setSplit(checked)} />
                    }
                    label={t('myGames.splitFolders')}
                />
            )}
            {shown && <MyGamesReadLine state={shown} />}
        </Stack>
    );
}

/** Users can check games inside All My Uploads but cannot check the folder itself. */
function uploadsRow(name: string): DirectoryItem {
    return {
        type: DirectoryItemTypes.DIRECTORY,
        id: ALL_MY_UPLOADS_DIRECTORY_ID,
        metadata: { name, visibility: DirectoryVisibility.PRIVATE, createdAt: '', updatedAt: '' },
    };
}

/** Load all pages of the owner's games the first time they open All My Uploads. */
function useUploads(
    owner: string,
    open: boolean,
    api: ReturnType<typeof useApi>,
): { directory?: Directory; failed: boolean } {
    const [uploads, setUploads] = useState<{ directory?: Directory; failed: boolean }>({
        failed: false,
    });
    const loaded = !!uploads.directory;
    useEffect(() => {
        if (!open || loaded) return;
        let current = true;
        const load = async () => {
            const games: GameInfo[] = [];
            let startKey: string | undefined;
            do {
                const page = await api.listGamesByOwner(owner, startKey);
                games.push(...page.data.games);
                startKey = page.data.lastEvaluatedKey;
            } while (startKey);
            return uploadsFolder(owner, games);
        };
        load().then(
            (directory) => current && setUploads({ directory, failed: false }),
            () => current && setUploads({ failed: true }),
        );
        return () => {
            current = false;
        };
    }, [open, loaded, owner, api]);
    return uploads;
}

function EmptyRow() {
    const t = useTranslations('profile.directories');
    return (
        <Typography variant='body2' sx={{ p: 2, color: 'text.secondary', textAlign: 'center' }}>
            {t('folderEmpty')}
        </Typography>
    );
}

function MyGamesRow({
    item,
    checked,
    disabled,
    checkable,
    onToggle,
    onOpen,
}: {
    item: DirectoryItem;
    checked: boolean;
    disabled: boolean;
    checkable: boolean;
    onToggle: () => void;
    onOpen: () => void;
}) {
    const folder = item.type === DirectoryItemTypes.DIRECTORY;
    const name = folder ? item.metadata.name : gameName(item.metadata);
    return (
        <ListItem disablePadding divider>
            {checkable ? (
                <Checkbox
                    checked={checked}
                    disabled={disabled}
                    onChange={onToggle}
                    sx={{ ml: 0.5 }}
                    slotProps={{ input: { 'aria-label': name } }}
                />
            ) : (
                <Box sx={{ width: 42, ml: 0.5, flexShrink: 0 }} />
            )}
            <ListItemButton
                onClick={folder ? onOpen : onToggle}
                disabled={!folder && disabled}
                sx={{ pl: 1 }}
            >
                <ListItemIcon sx={{ minWidth: 44 }}>
                    {!checkable ? (
                        <Upload />
                    ) : folder ? (
                        <Badge
                            badgeContent={item.metadata.gameCount || 0}
                            color='secondary'
                            sx={{
                                '& .MuiBadge-badge': {
                                    fontSize: '0.65rem',
                                    minWidth: 16,
                                    height: 16,
                                },
                            }}
                            showZero
                            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
                            overlap='circular'
                        >
                            <Folder />
                        </Badge>
                    ) : (
                        <CohortIcon
                            cohort={item.metadata.cohort}
                            tooltip={item.metadata.cohort}
                            size={25}
                        />
                    )}
                </ListItemIcon>
                <ListItemText
                    primary={
                        folder ? (
                            item.metadata.name
                        ) : (
                            <RenderPlayers
                                white={item.metadata.white}
                                whiteElo={item.metadata.whiteElo}
                                black={item.metadata.black}
                                blackElo={item.metadata.blackElo}
                                result={item.metadata.result}
                            />
                        )
                    }
                />
                {folder && <ChevronRight color='action' />}
            </ListItemButton>
        </ListItem>
    );
}

function MyGamesReadLine({ state }: { state: ReadState }) {
    const t = useTranslations('study.manage.add');
    if (state.phase !== 'done') {
        return (
            <Typography variant='body2' sx={{ mt: 0.5 }} data-testid='add-read-line'>
                {state.phase === 'folders'
                    ? t('myGames.readingFolders')
                    : t('myGames.readingGames', { done: state.done, total: state.total })}
            </Typography>
        );
    }
    const count =
        state.loose.length + state.sections.reduce((n, section) => n + section.games.length, 0);
    const named = state.problems
        .slice(0, NAMED_PROBLEMS)
        .map((problem) =>
            problem.kind === 'cutShort'
                ? t('myGames.cutShort', { name: problem.name, count: problem.readMoves })
                : t(`myGames.${problem.kind}`, { name: problem.name }),
        );
    const more = state.problems.length - named.length;
    return (
        <Typography
            variant='body2'
            sx={{ mt: 0.5, color: state.problems.length ? 'warning.main' : 'text.secondary' }}
            data-testid='add-read-line'
        >
            {[t('read', { count }), ...named, more > 0 ? t('moreLeftOut', { count: more }) : '']
                .filter(Boolean)
                .join(' ')}
        </Typography>
    );
}
