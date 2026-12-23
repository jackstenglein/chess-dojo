import { Link } from '@/components/navigation/Link';
import {
    CheckCircle,
    ExpandMore,
    KeyboardDoubleArrowLeft,
    SettingsOutlined,
} from '@mui/icons-material';
import {
    Accordion,
    AccordionDetails,
    AccordionSummary,
    Box,
    IconButton,
    List,
    ListItemButton,
    ListItemText,
    Stack,
    Tab,
    Tabs,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useCallback, useEffect, useId, useMemo, useRef, useState } from 'react';
import { itemsOf, StudyBook, StudyChapter, StudyItem } from './book';
import { scrollDelta } from './catalogScroll';
import type { CourseRef, SectionId } from './courseEditor';
import { buildMilestones, taskMilestonePath, type TaskMilestoneProgress } from './milestoneModel';
import { MilestonePath } from './milestones';
import type { StudySessionState } from './useStudy';

export interface StudyCatalogProps {
    book: StudyBook;
    contentsHref?: string;
    current: StudyItem;
    done: ReadonlySet<string>;
    workedOn: Set<string>;
    historyStatus: StudySessionState['historyStatus'];
    taskProgress?: TaskMilestoneProgress;
    /** Show the total number of games without a completion count. */
    browsing?: boolean;
    /** Workbook unit for the header. Sets have no unit. */
    unit?: string;
    /** Show the target once the session count reaches it. */
    targetReached?: number;
    /** While the member edits a course, its chapters get a settings button. */
    sectionSettings?: {
        /** The open course. A combined book can hold chapters of others. */
        course: CourseRef;
        /** The chapter whose settings are open. */
        open?: SectionId;
        onOpen: (chapter: StudyChapter) => void;
    };
    onSelect: (item: StudyItem) => void;
    onCollapse?: () => void;
}

/** Chapters collapse unless each contains a single game. */
export function StudyCatalog({
    book,
    contentsHref,
    current,
    done,
    workedOn,
    historyStatus,
    taskProgress,
    browsing = false,
    unit,
    targetReached,
    sectionSettings,
    onSelect,
    onCollapse,
}: StudyCatalogProps) {
    const t = useTranslations('study');
    const historyComplete = historyStatus === 'complete';
    const milestones = useMemo(
        () =>
            taskProgress && !browsing
                ? taskMilestonePath(book, taskProgress, done, historyComplete)
                : buildMilestones(book, browsing || !historyComplete ? undefined : done),
        [book, browsing, done, historyComplete, taskProgress],
    );
    const catalogId = useId();
    const [tab, setTab] = useState<'chapters' | 'milestones'>('milestones');
    const showPath = !!milestones && tab === 'milestones';
    const total = book.chapters.reduce((n, chapter) => n + chapter.items.length, 0);
    const doneIn = (chapter: StudyChapter) =>
        chapter.items.filter((item) => done.has(item.key)).length;
    const doneCount = book.chapters.reduce((n, chapter) => n + doneIn(chapter), 0);

    // Identify chapters by position because names can repeat.
    const currentChapter = book.chapters.findIndex((c) =>
        c.items.some((item) => item.key === current.key),
    );
    // Remember open chapters for this visit. Keep the current one closed only until a switch.
    const [opened, setOpened] = useState<number[]>([]);
    const [collapsed, setCollapsed] = useState<number>();
    if (collapsed !== undefined && collapsed !== currentChapter) {
        setCollapsed(undefined);
    }

    const listRef = useRef<HTMLUListElement>(null);
    const rowRef = useRef<HTMLDivElement>(null);
    // Wait until the board layout gives the list a measurable height.
    const pendingRef = useRef(false);
    const frameRef = useRef(0);
    const revealCurrent = useCallback(function reveal() {
        const list = listRef.current;
        const row = rowRef.current;
        if (!list || !row) return;
        if (list.clientHeight === 0) {
            pendingRef.current = true;
            cancelAnimationFrame(frameRef.current);
            frameRef.current = requestAnimationFrame(() => {
                if (pendingRef.current) reveal();
            });
            return;
        }
        pendingRef.current = false;
        list.scrollTop += scrollDelta({
            offset: row.getBoundingClientRect().top - list.getBoundingClientRect().top,
            rowHeight: row.offsetHeight,
            listHeight: list.clientHeight,
        });
    }, []);
    useEffect(revealCurrent, [current.key, showPath, revealCurrent]);
    useEffect(() => {
        const list = listRef.current;
        if (!list || typeof ResizeObserver === 'undefined') return;
        const observer = new ResizeObserver(([entry]) => {
            if (entry.contentRect.height > 0 && pendingRef.current) revealCurrent();
        });
        observer.observe(list);
        return () => {
            observer.disconnect();
            cancelAnimationFrame(frameRef.current);
        };
    }, [showPath, revealCurrent]);

    const numbers = new Map(itemsOf(book).map((item, index) => [item.key, index + 1]));
    const row = (item: StudyItem) => {
        const selected = item.key === current.key;
        return (
            <ListItemButton
                key={item.key}
                ref={selected ? rowRef : undefined}
                selected={selected}
                onClick={() => onSelect(item)}
                data-testid='study-item'
                data-item-key={item.key}
                sx={{
                    borderLeft: 3,
                    borderColor: selected ? 'primary.main' : 'transparent',
                    py: 0.75,
                    gap: 1,
                }}
            >
                <Typography sx={{ width: 28, color: 'text.secondary', flexShrink: 0 }}>
                    {numbers.get(item.key)}
                </Typography>
                <ListItemText
                    primary={item.name}
                    slotProps={{
                        primary: {
                            sx: {
                                fontWeight: workedOn.has(item.key) ? 600 : undefined,
                            },
                        },
                    }}
                />
                {!browsing &&
                    (done.has(item.key) ? (
                        <CheckCircle
                            color='success'
                            fontSize='small'
                            data-testid='study-item-done'
                        />
                    ) : (
                        <Box
                            aria-hidden
                            sx={{
                                width: 20,
                                height: 20,
                                flexShrink: 0,
                                border: 1,
                                borderColor: 'divider',
                                borderRadius: '50%',
                            }}
                        />
                    ))}
            </ListItemButton>
        );
    };

    const settingsButton = (c: StudyChapter) => {
        if (
            !sectionSettings ||
            !c.section ||
            c.course?.type !== sectionSettings.course.type ||
            c.course.id !== sectionSettings.course.id
        ) {
            return null;
        }
        const open = c.section.id === sectionSettings.open;
        return (
            <IconButton
                size='small'
                color={open ? 'primary' : 'default'}
                aria-label={t('edit.section.open', {
                    name: c.name || t('manage.contents.unnamedSection'),
                })}
                aria-pressed={open}
                data-testid='study-section-settings'
                onClick={() => sectionSettings.onOpen(c)}
                sx={{
                    alignSelf: 'center',
                    flexShrink: 0,
                    mr: 0.5,
                    '@media (pointer: coarse)': { width: 44, height: 44 },
                }}
            >
                <SettingsOutlined fontSize='small' />
            </IconButton>
        );
    };

    const flat = book.chapters.every((c) => c.items.length === 1);
    const chapter = (c: StudyChapter, index: number) => {
        const settings = settingsButton(c);
        if (flat) {
            const [only] = c.items;
            return settings ? (
                <Stack key={only.key} direction='row'>
                    {row(only)}
                    {settings}
                </Stack>
            ) : (
                row(only)
            );
        }
        const open = index === currentChapter ? collapsed !== index : opened.includes(index);
        return (
            <Accordion
                key={`${index}-${c.name}`}
                expanded={open}
                onChange={(_, expanded) => {
                    if (index === currentChapter) {
                        setCollapsed(expanded ? undefined : index);
                    } else {
                        setOpened(
                            expanded ? [...opened, index] : opened.filter((i) => i !== index),
                        );
                    }
                }}
                disableGutters
                elevation={0}
                square
                // Rows in a closed chapter have no height.
                slotProps={{
                    transition: {
                        onEntered: index === currentChapter ? revealCurrent : undefined,
                    },
                }}
            >
                {/* The summary is a button, so the settings button sits beside it. */}
                <Box component='span' sx={{ display: 'flex' }}>
                    <AccordionSummary
                        expandIcon={<ExpandMore />}
                        sx={{ flexGrow: 1, minWidth: 0, ...(settings && { pr: 0.5 }) }}
                    >
                        <Typography
                            component='span'
                            sx={{ flexGrow: 1, minWidth: 0, overflowWrap: 'anywhere' }}
                        >
                            {c.name}
                        </Typography>
                        <Typography
                            component='span'
                            variant='body2'
                            sx={{
                                color: 'text.secondary',
                                fontVariantNumeric: 'tabular-nums',
                                whiteSpace: 'nowrap',
                                flexShrink: 0,
                                px: 1,
                            }}
                        >
                            {browsing ? c.items.length : `${doneIn(c)} / ${c.items.length}`}
                        </Typography>
                    </AccordionSummary>
                    {settings}
                </Box>
                <AccordionDetails sx={{ p: 0 }}>
                    {c.section?.description && (
                        <Typography
                            variant='body2'
                            data-testid='study-section-description'
                            sx={{
                                px: 2,
                                pb: 1,
                                color: 'text.secondary',
                                whiteSpace: 'pre-line',
                                overflowWrap: 'anywhere',
                            }}
                        >
                            {c.section.description}
                        </Typography>
                    )}
                    <List disablePadding>{c.items.map(row)}</List>
                </AccordionDetails>
            </Accordion>
        );
    };

    return (
        <Stack data-testid='study-catalog' sx={{ minWidth: 0, minHeight: 0, flexGrow: 1 }}>
            <Stack sx={{ px: 2, pt: 1.5, pb: 1, flexShrink: 0 }}>
                <Stack direction='row' sx={{ alignItems: 'flex-start', gap: 1 }}>
                    <Typography variant='h6' sx={{ flexGrow: 1 }}>
                        {contentsHref ? (
                            <Link href={contentsHref} color='inherit' underline='hover'>
                                {book.title}
                            </Link>
                        ) : (
                            book.title
                        )}
                    </Typography>
                    {onCollapse && (
                        <IconButton
                            onClick={onCollapse}
                            aria-label={t('catalog.collapse')}
                            data-testid='study-catalog-collapse'
                            size='small'
                            sx={{ mr: -1 }}
                        >
                            <KeyboardDoubleArrowLeft />
                        </IconButton>
                    )}
                </Stack>
                <Typography
                    variant='body2'
                    sx={{ color: 'text.secondary' }}
                    data-testid='study-catalog-progress'
                >
                    {browsing
                        ? t('catalog.browsing', { total })
                        : milestones && milestones.completed === undefined
                          ? t('overview.games', { count: total })
                          : unit
                            ? t('catalog.studiedUnit', { done: doneCount, total, unit })
                            : t('catalog.studied', { done: doneCount, total })}
                </Typography>
                {historyStatus === 'loading' && (
                    <Typography variant='caption' sx={{ color: 'text.secondary' }}>
                        {t('catalog.historyLoading')}
                    </Typography>
                )}
                {book.skipped > 0 && (
                    <Typography variant='caption' sx={{ color: 'text.secondary' }}>
                        {t('catalog.skipped', { count: book.skipped })}
                    </Typography>
                )}
                {targetReached !== undefined && unit && (
                    <Typography
                        variant='body2'
                        color='success.main'
                        data-testid='study-target-reached'
                    >
                        {t('session.targetReached', { total: targetReached, unit })}
                    </Typography>
                )}
            </Stack>
            {milestones && (
                <Tabs
                    value={tab}
                    onChange={(_, next: typeof tab) => setTab(next)}
                    variant='fullWidth'
                    aria-label={t('milestones.catalogLabel')}
                    sx={{ flexShrink: 0, borderBottom: 1, borderColor: 'divider' }}
                >
                    <Tab
                        value='chapters'
                        id={`${catalogId}-chapters`}
                        aria-controls={`${catalogId}-panel`}
                        label={t('milestones.chaptersTab')}
                    />
                    <Tab
                        value='milestones'
                        id={`${catalogId}-milestones`}
                        aria-controls={`${catalogId}-panel`}
                        label={t('milestones.milestonesTab')}
                    />
                </Tabs>
            )}
            <Stack
                id={milestones ? `${catalogId}-panel` : undefined}
                role={milestones ? 'tabpanel' : undefined}
                aria-labelledby={milestones ? `${catalogId}-${tab}` : undefined}
                sx={{ minHeight: 0, flexGrow: 1 }}
            >
                {showPath ? (
                    <Box sx={{ p: 2, overflowY: 'auto' }}>
                        <MilestonePath model={milestones} currentItem={current} onOpen={onSelect} />
                    </Box>
                ) : (
                    <List
                        ref={listRef}
                        disablePadding
                        sx={{ flexGrow: 1, minHeight: 0, overflowY: 'auto' }}
                    >
                        {book.chapters.map(chapter)}
                    </List>
                )}
            </Stack>
        </Stack>
    );
}
