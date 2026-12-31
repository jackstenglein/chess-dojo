import { UploadFile } from '@mui/icons-material';
import {
    Alert,
    Box,
    Button,
    Checkbox,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControl,
    FormControlLabel,
    FormHelperText,
    FormLabel,
    Radio,
    RadioGroup,
    Stack,
    Tab,
    Tabs,
    TextField,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { type ReactElement, useDeferredValue, useEffect, useMemo, useState } from 'react';
import {
    blankGame,
    CourseEditor,
    CourseOutline,
    CourseSummary,
    ImportPreview,
    ImportResult,
    ItemId,
    ItemSettings,
    PgnImport,
    readPgnImport,
    SectionId,
    STEP_KINDS,
    StepKind,
} from '../courseEditor';
import { previewMyGames } from './addMyGames';
import { AdvancedSwitch } from './AdvancedSwitch';
import { useDirtyDraft } from './CommitField';
import { editErrorText, invalidSaveText, kilobytes, saveLabel } from './CourseNotice';
import { FieldSelect, ModeSelect, SideSelect } from './ItemSelects';
import { MyGamesReading, MyGamesTab } from './MyGamesTab';

type Source = 'paste' | 'upload' | 'mygames' | 'empty' | 'fen';
const SOURCES: Source[] = ['paste', 'upload', 'mygames', 'empty', 'fen'];

const NAMED_PROBLEMS = 5;

const NEW_SECTION = 'new';

interface ImportOption {
    control: ReactElement;
    summary: string | false | undefined;
}

type Reading =
    | { kind: 'none' }
    | { kind: 'reading' }
    | { kind: 'fileUnreadable' }
    | ({ kind: 'games' } & PgnImport)
    | { kind: 'invalid'; detail: string };

function fromImport(read: PgnImport): Reading {
    return read.games.length || read.problems.length
        ? { kind: 'games', ...read }
        : { kind: 'none' };
}

export interface AddChaptersDialogProps {
    advanced: boolean;
    onAdvancedChange: (advanced: boolean) => void;
    initialSection?: SectionId;
    editor: Pick<CourseEditor, 'listImportCourses' | 'previewImport'>;
    outline: CourseOutline;
    onClose: () => void;
    onAdded: (items: ItemId[]) => void;
}

export function AddChaptersDialog({
    advanced,
    initialSection,
    onAdvancedChange,
    editor,
    outline,
    onClose,
    onAdded,
}: AddChaptersDialogProps) {
    const t = useTranslations('study.manage');
    const tSteps = useTranslations('study.edit.stepKinds');
    const [source, setSource] = useState<Source>('paste');
    const [text, setText] = useState('');
    const [file, setFile] = useState<{ chosen: File; reading: Reading }>();
    const [splitHeadings, setSplitHeadings] = useState(true);
    const [emptyPagesAsBook, setEmptyPagesAsBook] = useState(true);
    const [fen, setFen] = useState('');
    const [mode, setMode] = useState<ItemSettings['mode']>('inherit');
    const [side, setSide] = useState<ItemSettings['side']>('auto');
    const [defaultStep, setDefaultStep] = useState<StepKind>('guided');
    const lastOpen = outline.sections.findLast((section) => !section.locked);
    const [target, setTarget] = useState<SectionId | typeof NEW_SECTION>(
        initialSection ?? lastOpen?.id ?? NEW_SECTION,
    );
    const [sectionName, setSectionName] = useState<string>();
    const [myGames, setMyGames] = useState<MyGamesReading>();
    const [submission, setSubmission] = useState<{
        plan: ImportPreview;
        failure?: Extract<ImportResult, { kind: 'save' }>;
    }>();
    const [catalogue, setCatalogue] = useState<CourseSummary[] | 'failed'>();
    const [stale, setStale] = useState(false);

    useDirtyDraft(
        !!(text || fen || file || (myGames && myGames.kind !== 'none')) ||
            sectionName !== undefined ||
            target !== (initialSection ?? lastOpen?.id ?? NEW_SECTION) ||
            mode !== 'inherit' ||
            side !== 'auto' ||
            defaultStep !== 'guided',
    );

    const pasted = useDeferredValue(text);
    const pastedReading = useMemo(
        () => (pasted.trim() ? fromImport(readPgnImport(pasted)) : { kind: 'none' as const }),
        [pasted],
    );

    const reading = useMemo((): Reading => {
        switch (source) {
            case 'paste':
                return pasted === text ? pastedReading : { kind: 'none' };
            case 'upload':
                return file?.reading ?? { kind: 'none' };
            case 'mygames':
                return myGames?.kind === 'games'
                    ? {
                          kind: 'games',
                          games: [...myGames.loose, ...myGames.sections.flatMap((s) => s.games)],
                          problems: [],
                      }
                    : { kind: myGames?.kind ?? 'none' };
            case 'empty':
            case 'fen': {
                if (source === 'fen' && !fen.trim()) return { kind: 'none' };
                const blank = blankGame(source === 'fen' ? fen.trim() : undefined);
                return blank.ok
                    ? { kind: 'games', games: [blank.game], problems: [] }
                    : { kind: 'invalid', detail: blank.detail };
            }
        }
    }, [source, pasted, text, pastedReading, file, myGames, fen]);

    const chooseFile = async (chosen: File | undefined) => {
        if (!chosen) return;
        setSplitHeadings(true);
        setEmptyPagesAsBook(true);
        setSectionName(undefined);
        setFile({ chosen, reading: { kind: 'reading' } });
        let reading: Reading;
        try {
            reading = fromImport(readPgnImport(await chosen.text()));
        } catch {
            reading = { kind: 'fileUnreadable' };
        }
        setFile((current) => (current?.chosen === chosen ? { chosen, reading } : current));
    };

    const defaultSectionName =
        source === 'upload' && file
            ? (reading.kind === 'games' && reading.studyName) ||
              file.chosen.name.replace(/\.pgn$/i, '')
            : t('sectionNumber', { number: outline.sections.length + 1 });

    const sections = source === 'upload' && reading.kind === 'games' ? reading.sections : undefined;
    const groups = splitHeadings ? sections : undefined;
    const importGames =
        groups?.flatMap((group) => group.games) ?? (reading.kind === 'games' ? reading.games : []);
    const emptyPages =
        source === 'upload' || source === 'paste'
            ? importGames.filter((game) => game.emptyPage).length
            : 0;
    const applyBook = emptyPages > 0 && emptyPagesAsBook;
    const importName = sectionName?.trim() || defaultSectionName;
    const showName = groups ? !groups[0].heading : target === NEW_SECTION;
    const myGamesTarget = source === 'mygames' && myGames?.kind === 'games' ? myGames : undefined;
    const foldersOnly = !!myGamesTarget && !myGamesTarget.loose.length;
    const targetSection = outline.sections.find((section) => section.id === target);

    // Headings and folders start new sections, which have no default mode of their own.
    const joining = groups ? [] : (myGamesTarget?.loose ?? importGames);
    const importsLessons = importGames.some((game) => {
        if (game.settings.defaultStep || (applyBook && game.emptyPage)) return false;
        const own = game.settings.mode ?? mode;
        if (own !== 'inherit') return own === 'lesson';
        const section = joining.includes(game) ? targetSection : undefined;
        return (section?.defaultMode ?? outline.settings.defaultMode) === 'lesson';
    });

    const preview = useMemo(() => {
        if (submission) return submission.plan;
        if (reading.kind !== 'games' || !reading.games.length) return;
        const defaults = { mode, side, ...(importsLessons && { defaultStep }) };
        const untitled = t('untitledChapter');
        const destination =
            target === NEW_SECTION
                ? { name: importName }
                : {
                      section: target,
                      name: outline.sections.find((s) => s.id === target)?.name ?? '',
                  };
        const courses = catalogue === 'failed' ? undefined : catalogue;
        if (myGamesTarget)
            return previewMyGames(editor, myGamesTarget, destination, defaults, untitled, courses);
        const sections = groups?.map(({ heading, games }, i) => ({
            name: heading
                ? heading.title || t('sectionNumber', { number: outline.sections.length + i + 1 })
                : importName,
            games,
        })) ?? [{ ...destination, games: reading.games }];
        return editor.previewImport(
            sections,
            { ...defaults, emptyPagesAsBook: applyBook },
            untitled,
            courses,
        );
    }, [
        submission,
        editor,
        reading,
        mode,
        side,
        importsLessons,
        defaultStep,
        t,
        target,
        importName,
        outline,
        myGamesTarget,
        groups,
        applyBook,
        catalogue,
    ]);

    const error = preview?.ok === false ? preview.error : undefined;
    const needsCatalogue = error?.kind === 'catalogueRequired';
    useEffect(() => {
        if (!needsCatalogue || catalogue) return;
        let active = true;
        void editor.listImportCourses().then((result) => {
            if (active) setCatalogue(result.kind === 'ok' ? result.courses : 'failed');
        });
        return () => {
            active = false;
        };
    }, [editor, needsCatalogue, catalogue]);

    const failure = submission?.failure;
    const busy = !!submission && !failure;
    const plan = preview?.ok ? preview : undefined;
    const split = !!plan && plan.parts.some((part) => part.ref.id !== plan.source.id);
    const detailedSplit = advanced && split;
    const chapterCount = plan
        ? plan.parts.reduce((sum, part) => sum + part.count, 0)
        : (groups?.reduce((sum, group) => sum + group.games.length, 0) ??
          (reading.kind === 'games' ? reading.games.length : 0));

    const optionRows: Record<string, (ImportOption | false | undefined)[]> = {
        file: [
            sections && {
                control: (
                    <FormControlLabel
                        key='headings'
                        control={
                            <Checkbox
                                checked={splitHeadings}
                                onChange={(_, checked) => setSplitHeadings(checked)}
                            />
                        }
                        label={t('add.startSections')}
                    />
                ),
                summary: t(
                    splitHeadings ? 'add.sectionsSummary' : 'add.noSectionsFromHeadingsSummary',
                ),
            },
            emptyPages > 0 && {
                control: (
                    <FormControl key='textPages' sx={{ mt: 1 }}>
                        <FormControlLabel
                            label={t('add.emptyPagesAsBook')}
                            control={
                                <Checkbox
                                    checked={emptyPagesAsBook}
                                    onChange={(_, checked) => setEmptyPagesAsBook(checked)}
                                    slotProps={{
                                        input: { 'aria-describedby': 'empty-pages-help' },
                                    }}
                                />
                            }
                        />
                        <FormHelperText id='empty-pages-help'>
                            {t('add.emptyPagesHelp', { count: emptyPages })}
                        </FormHelperText>
                    </FormControl>
                ),
                summary: t(
                    !emptyPagesAsBook
                        ? 'add.noTextPagesSummary'
                        : plan?.skipped.length
                          ? 'add.textPagesWithSkipsSummary'
                          : 'add.textPagesSummary',
                    { count: emptyPages },
                ),
            },
        ],
        destination: [
            !foldersOnly &&
                !groups && {
                    control: (
                        <FieldSelect
                            key='target'
                            label={t('add.addTo')}
                            value={target}
                            choices={[...outline.sections.map((s) => s.id), NEW_SECTION]}
                            labelOf={(choice) =>
                                choice === NEW_SECTION
                                    ? t('add.newSection')
                                    : (outline.sections.find((s) => s.id === choice)?.name ?? '')
                            }
                            onChange={setTarget}
                        />
                    ),
                    summary:
                        outline.sections.length > 1 &&
                        targetSection &&
                        t('add.targetSummary', { name: targetSection.name }),
                },
            !foldersOnly &&
                showName && {
                    control: (
                        <TextField
                            key='sectionName'
                            fullWidth
                            label={t('add.sectionName')}
                            value={sectionName ?? defaultSectionName}
                            onChange={(event) => setSectionName(event.target.value)}
                        />
                    ),
                    summary:
                        importName !== defaultSectionName
                            ? t('add.namedSectionSummary', { name: importName })
                            : !groups && !!lastOpen && t('add.newSectionSummary'),
                },
        ],
        defaults: [
            {
                control: <ModeSelect key='mode' look='field' value={mode} onChange={setMode} />,
                summary:
                    mode !== 'inherit' &&
                    importGames.some(
                        (game) => !game.settings.mode && !(applyBook && game.emptyPage),
                    ) &&
                    t('add.modeSummary', { mode: t(`modes.${mode}`) }),
            },
            {
                control: <SideSelect key='side' look='field' value={side} onChange={setSide} />,
                summary:
                    side !== 'auto' &&
                    importGames.some((game) => !game.settings.side) &&
                    t('add.sideSummary', { side: t(`sides.${side}`) }),
            },
        ],
    };
    const partsNote = t(outline.family === 'dojo' ? 'add.dojoParts' : 'add.memberParts');
    const summaries = Object.values(optionRows)
        .flat()
        .flatMap((option) => (option && option.summary ? [option.summary] : []));
    if (split) summaries.push(t('add.splitSummary', { count: plan.parts.length }), partsNote);

    const add = () => {
        if (!plan?.canImport || busy) return;
        setStale(false);
        const finish = (result: ImportResult) => {
            if (result.ok) {
                onAdded(result.items);
                onClose();
            } else if (result.kind === 'stale') {
                setSubmission(undefined);
                setStale(true);
            } else {
                setSubmission({ plan, failure: result });
            }
        };
        const result = plan.confirm();
        if (result instanceof Promise) {
            setSubmission({ plan });
            void result.then(finish);
        } else {
            finish(result);
        }
    };

    let action = t('add.add');
    if (busy) action = t('add.importing');
    else if (failure) action = t('add.retry');
    else if (split) action = t('add.confirmSplit', { count: plan.parts.length });
    else if (chapterCount > 0) action = t('add.addCount', { count: chapterCount });
    else if (groups && !plan?.skipped.length)
        action = t('add.addSections', { count: groups.length });

    return (
        <Dialog open onClose={busy ? undefined : onClose} fullWidth maxWidth='sm'>
            <DialogTitle>{t('add.title')}</DialogTitle>
            <DialogContent>
                <Box hidden={!!submission}>
                    <Tabs
                        variant='scrollable'
                        scrollButtons='auto'
                        allowScrollButtonsMobile
                        value={source}
                        onChange={(_, value: Source) => setSource(value)}
                        sx={{ mb: 2.5 }}
                    >
                        {SOURCES.map((value) => (
                            <Tab key={value} value={value} label={t(`add.tabs.${value}`)} />
                        ))}
                    </Tabs>

                    {source === 'paste' && (
                        <TextField
                            multiline
                            minRows={8}
                            maxRows={14}
                            fullWidth
                            value={text}
                            onChange={(event) => setText(event.target.value)}
                            placeholder={t('add.pastePlaceholder')}
                            helperText={
                                advanced || reading.kind !== 'games' ? t('add.eachGame') : undefined
                            }
                            slotProps={{ htmlInput: { 'aria-label': t('add.pgn') } }}
                        />
                    )}
                    {source === 'upload' && (
                        <Stack sx={{ gap: 1 }}>
                            <Stack
                                direction='row'
                                sx={{
                                    alignItems: 'center',
                                    gap: 2,
                                    p: 2,
                                    border: 1,
                                    borderStyle: 'dashed',
                                    borderColor: 'divider',
                                    borderRadius: 1,
                                }}
                            >
                                <UploadFile color='action' />
                                <Typography
                                    variant='body2'
                                    sx={{ color: 'text.secondary', flexGrow: 1, minWidth: 0 }}
                                    noWrap
                                >
                                    {file?.chosen.name ?? t('add.noFile')}
                                </Typography>
                                <Button
                                    variant='outlined'
                                    size='small'
                                    component='label'
                                    sx={{ flexShrink: 0, whiteSpace: 'nowrap' }}
                                >
                                    {t('add.chooseFile')}
                                    <input
                                        hidden
                                        type='file'
                                        accept='.pgn,application/x-chess-pgn,text/plain'
                                        data-testid='add-file'
                                        onChange={(event) => {
                                            void chooseFile(event.target.files?.[0]);
                                            event.target.value = '';
                                        }}
                                    />
                                </Button>
                            </Stack>
                            {!sections && (advanced || reading.kind !== 'games') && (
                                <Typography
                                    variant='caption'
                                    sx={{ color: 'text.secondary', px: 1.75 }}
                                >
                                    {t('add.eachGame')}
                                </Typography>
                            )}
                        </Stack>
                    )}
                    {(source === 'mygames' || myGames) && (
                        <Box sx={{ display: source === 'mygames' ? undefined : 'none' }}>
                            <MyGamesTab onChange={setMyGames} />
                        </Box>
                    )}
                    {source === 'empty' && (
                        <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                            {t('add.emptyBoard')}
                        </Typography>
                    )}
                    {source === 'fen' && (
                        <TextField
                            fullWidth
                            label={t('add.fen')}
                            value={fen}
                            onChange={(event) => setFen(event.target.value)}
                            error={reading.kind === 'invalid'}
                            helperText={
                                reading.kind === 'invalid' ? t('add.badFen') : t('add.fenHelper')
                            }
                        />
                    )}
                </Box>
                <ReadLine reading={reading} source={source} />
                {!advanced &&
                    !submission &&
                    plan?.canImport &&
                    summaries.map((summary) => (
                        <Typography key={summary} variant='body2' sx={{ mt: 0.5 }}>
                            {summary}
                        </Typography>
                    ))}
                {advanced &&
                    !submission &&
                    Object.entries(optionRows).map(([row, options]) => {
                        const controls = options.flatMap((option) =>
                            option ? [option.control] : [],
                        );
                        return (
                            controls.length > 0 && (
                                <Box
                                    key={row}
                                    sx={
                                        row === 'file'
                                            ? undefined
                                            : { display: 'flex', gap: 2, mt: 2.5 }
                                    }
                                >
                                    {controls}
                                </Box>
                            )
                        );
                    })}

                {importsLessons && !submission && (
                    <FormControl sx={{ mt: 2.5 }}>
                        <FormLabel id='default-step'>{tSteps('importDefault')}</FormLabel>
                        <RadioGroup
                            aria-labelledby='default-step'
                            aria-describedby='default-step-help'
                            value={defaultStep}
                            onChange={(_, kind) => setDefaultStep(kind as StepKind)}
                        >
                            {STEP_KINDS.map((kind) => (
                                <FormControlLabel
                                    key={kind}
                                    value={kind}
                                    control={<Radio size='small' />}
                                    label={tSteps(`import.${kind}`)}
                                />
                            ))}
                        </RadioGroup>
                        <FormHelperText id='default-step-help' sx={{ mx: 0 }}>
                            {tSteps('importHelp')}
                        </FormHelperText>
                    </FormControl>
                )}

                {error?.kind === 'catalogueRequired' &&
                    (catalogue === 'failed' ? (
                        <Alert
                            severity='warning'
                            variant='outlined'
                            sx={{ mt: 2 }}
                            action={
                                <Button onClick={() => setCatalogue(undefined)}>
                                    {t('add.retry')}
                                </Button>
                            }
                        >
                            {t('add.catalogueFailed')}
                        </Alert>
                    ) : (
                        <Typography role='status' sx={{ mt: 2 }}>
                            {t('add.catalogueLoading')}
                        </Typography>
                    ))}
                {error && error.kind !== 'catalogueRequired' && (
                    <Alert severity='warning' variant='outlined' sx={{ mt: 2 }}>
                        {error.kind === 'courseLimit'
                            ? t('add.courseLimit', {
                                  owned: error.owned,
                                  creating: error.creating,
                                  limit: error.limit,
                              })
                            : error.kind === 'tooLarge'
                              ? t('add.sectionTooLarge', { limit: kilobytes(t, error.limit) })
                              : error.kind === 'invalid'
                                ? invalidSaveText(t, error.message)
                                : editErrorText(t, error, outline)}
                    </Alert>
                )}
                {plan && (detailedSplit || plan.skipped.length > 0 || failure) && (
                    <Alert
                        severity={failure ? 'error' : 'warning'}
                        variant='outlined'
                        sx={{ mt: 2 }}
                        data-testid='add-import-preview'
                    >
                        {failure && (
                            <>
                                {t('add.partFailed', { name: failure.part })}{' '}
                                {failure.save.status === 'blocked' &&
                                failure.save.reason.kind === 'invalid'
                                    ? invalidSaveText(t, failure.save.reason.message)
                                    : saveLabel(t, failure.save).text}
                            </>
                        )}
                        {detailedSplit &&
                            !failure &&
                            t('add.splitPreview', { limit: kilobytes(t, outline.size.limit) })}
                        {(detailedSplit || failure) && (
                            <Box component='ol' sx={{ pl: 3, my: 1 }}>
                                {plan.parts.map((part, index) => {
                                    let status;
                                    if (failure) {
                                        if (index < failure.partIndex) status = t('save.saved');
                                        else if (index === failure.partIndex && failure.uncertain)
                                            status = t('add.unconfirmed');
                                        else
                                            status =
                                                part.ref.id === plan.source.id
                                                    ? t('save.blocked')
                                                    : t('add.notCreated');
                                    }
                                    return (
                                        <li key={part.ref.id}>
                                            {t('add.part', {
                                                name: part.name || t('untitled'),
                                                count: part.count,
                                            })}
                                            {status && <strong> · {status}</strong>}
                                        </li>
                                    );
                                })}
                            </Box>
                        )}
                        {detailedSplit && !failure && partsNote}
                        {plan.skipped.length > 0 && (
                            <Box sx={{ mt: detailedSplit ? 1 : 0 }}>
                                {plan.skipped.map(({ title, bytes }, i) => (
                                    <Typography key={i} variant='body2'>
                                        {t('add.skippedChapter', {
                                            title,
                                            size: kilobytes(t, bytes),
                                        })}
                                    </Typography>
                                ))}
                                {t('add.shortenChapter', { count: plan.skipped.length })}
                            </Box>
                        )}
                    </Alert>
                )}
                {stale && (
                    <Alert severity='info' sx={{ mt: 2 }}>
                        {t('add.stale')}
                    </Alert>
                )}
            </DialogContent>
            <DialogActions sx={{ flexWrap: 'wrap' }}>
                <Box sx={{ mr: 'auto', pl: 1 }}>
                    <AdvancedSwitch advanced={advanced} onAdvancedChange={onAdvancedChange} />
                </Box>
                <Button disabled={busy} onClick={onClose}>
                    {failure ? t('add.close') : t('cancel')}
                </Button>
                <Button variant='contained' disabled={!plan?.canImport || busy} onClick={add}>
                    {action}
                </Button>
            </DialogActions>
        </Dialog>
    );
}

function ReadLine({ reading, source }: { reading: Reading; source: Source }) {
    const t = useTranslations('study.manage.add');
    if (source === 'empty' || source === 'fen' || source === 'mygames') return null;
    if (reading.kind === 'fileUnreadable') {
        return (
            <Alert severity='warning' variant='outlined' sx={{ mt: 1.5 }}>
                {t('fileUnreadable')}
            </Alert>
        );
    }
    if (reading.kind === 'reading') {
        return (
            <Typography variant='body2' sx={{ mt: 1.5 }} data-testid='add-read-line'>
                {t('reading')}
            </Typography>
        );
    }
    if (reading.kind !== 'games') return null;
    const named = reading.problems
        .slice(0, NAMED_PROBLEMS)
        .map((problem) =>
            problem.kind === 'cutShort'
                ? t('cutShort', { game: problem.game, count: problem.readMoves })
                : t('unreadable', { game: problem.game }),
        );
    const more = reading.problems.length - named.length;
    return (
        <Typography
            variant='body2'
            sx={{ mt: 1.5, color: reading.problems.length ? 'warning.main' : 'text.secondary' }}
            data-testid='add-read-line'
        >
            {[
                t('read', { count: reading.games.length }),
                ...named,
                more > 0 ? t('moreLeftOut', { count: more }) : '',
            ]
                .filter(Boolean)
                .join(' ')}
        </Typography>
    );
}
