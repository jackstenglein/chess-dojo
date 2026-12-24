'use client';

import { Link } from '@/components/navigation/Link';
import { formatTime } from '@/database/requirement';
import { Chess, parseGame } from '@jackstenglein/chess';
import { COURSE_KINDS } from '@jackstenglein/chess-dojo-common/src/database/course';
import { ArrowForward, CheckRounded, ExpandMore, MenuBookOutlined } from '@mui/icons-material';
import { Box, Button, ButtonBase, LinearProgress, Stack, Typography } from '@mui/material';
import { useFormatter, useTranslations } from 'next-intl';
import { useId, useMemo, useState } from 'react';
import { TaskDescription } from '../TaskDescription';
import { itemsOf, type StudyItem } from './book';
import { Position } from './bookview/shared';
import { courseAboutFields, CourseTeachingNotes } from './CourseAbout';
import { courseActivity } from './courseActivity';
import { contentsDetails, CourseByline } from './CourseByline';
import { ChapterLegend, CourseChapterIndex } from './CourseChapterIndex';
import { chapterDetail, contentsTitle, statusOf, type ContentsStudy } from './courseContents';
import { CourseCover } from './CourseCover';
import { isEmptyPage } from './courseEditor';
import { journeyStages } from './courseJourney';
import { courseOverviewPart } from './courseParts';
import { CourseSectionMenu } from './CourseSectionMenu';
import type { StudySource } from './useStudy';

const UP_NEXT = 6;
const MAP_THRESHOLD = 80;

/** Game thumbnails show the middlegame for reading and the starting position for practice. */
function ChapterBoard({ item }: { item: StudyItem }) {
    const game = useMemo(() => {
        if (item.kind === 'own') return;
        try {
            return new Chess({ pgn: item.pgn });
        } catch {
            return;
        }
    }, [item]);
    if (!game || item.kind === 'own' || (item.plan.mode === 'book' && isEmptyPage(game))) {
        return (
            <Box
                sx={{
                    aspectRatio: '1',
                    display: 'grid',
                    placeItems: 'center',
                    bgcolor: 'action.hover',
                    borderRadius: 0.5,
                }}
            >
                <MenuBookOutlined color='primary' />
            </Box>
        );
    }
    const history = game.history();
    const move =
        item.plan.mode === 'read' || item.plan.mode === 'book'
            ? (history[Math.min(29, history.length - 1)] ?? null)
            : null;
    return (
        <Box
            aria-hidden
            sx={{
                pointerEvents: 'none',
                overflow: 'hidden',
                borderRadius: 0.5,
                '& coords': { display: 'none' },
            }}
        >
            <Position game={game} move={move} orientation={item.plan.side} />
        </Box>
    );
}

function ChapterCard({
    study,
    item,
    number,
    peers,
    readerHref,
}: {
    study: ContentsStudy;
    item: StudyItem;
    number: number;
    peers: StudyItem[];
    readerHref: (key: string) => string;
}) {
    const t = useTranslations('study');
    const status = statusOf(study, item);
    const detail =
        peers.length > 1
            ? chapterDetail(item, (round) => t('courseMap.round', { round }), peers)
            : undefined;
    return (
        <ButtonBase
            component={Link}
            href={readerHref(item.key)}
            data-testid='contents-chapter'
            data-status={status}
            aria-label={[
                t('courseMap.chapter', { number }),
                item.name,
                status === 'done' && t('courseContents.done'),
                status === 'saved' && t('courseContents.saved'),
                status === 'next' && t('courseContents.upNext'),
            ]
                .filter(Boolean)
                .join(', ')}
            sx={{
                display: 'block',
                textAlign: 'left',
                p: 1,
                m: -1,
                borderRadius: 1,
                outline: status === 'next' ? '2px solid' : undefined,
                outlineColor: 'primary.main',
                outlineOffset: -2,
                '&:hover': { bgcolor: 'action.hover' },
                '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' },
            }}
        >
            <Box sx={{ position: 'relative' }}>
                <ChapterBoard item={item} />
                {(status === 'done' || status === 'saved') && (
                    <Box
                        aria-hidden
                        sx={{
                            position: 'absolute',
                            top: 6,
                            right: 6,
                            width: 22,
                            height: 22,
                            borderRadius: '50%',
                            display: 'grid',
                            placeItems: 'center',
                            bgcolor: status === 'done' ? 'success.main' : 'info.main',
                            color: 'common.white',
                            boxShadow: 2,
                        }}
                    >
                        {status === 'done' ? (
                            <CheckRounded sx={{ fontSize: 16 }} />
                        ) : (
                            <Box
                                sx={{
                                    width: 8,
                                    height: 8,
                                    borderRadius: '50%',
                                    bgcolor: 'common.white',
                                }}
                            />
                        )}
                    </Box>
                )}
            </Box>
            <Typography variant='caption' color='text.secondary' component='p' sx={{ mt: 1 }}>
                {status === 'next' ? t('courseContents.nextNumber', { number }) : number}
            </Typography>
            <Typography
                variant='body2'
                component='p'
                sx={{
                    fontWeight: 600,
                    lineHeight: 1.3,
                    overflowWrap: 'anywhere',
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden',
                }}
            >
                {item.name}
            </Typography>
            {detail && (
                <Typography variant='caption' color='text.secondary' component='p' noWrap>
                    {detail}
                </Typography>
            )}
        </ButtonBase>
    );
}

function ChapterGrid({
    study,
    items,
    numbers,
    readerHref,
}: {
    study: ContentsStudy;
    items: StudyItem[];
    numbers: Map<string, number>;
    readerHref: (key: string) => string;
}) {
    const names = useMemo(() => {
        const map = new Map<string, StudyItem[]>();
        for (const item of itemsOf(study.book)) {
            map.set(item.name, [...(map.get(item.name) ?? []), item]);
        }
        return map;
    }, [study.book]);
    return (
        <Box
            sx={{
                display: 'grid',
                gridTemplateColumns: {
                    xs: 'repeat(2, minmax(0, 1fr))',
                    sm: 'repeat(auto-fill, minmax(150px, 1fr))',
                },
                columnGap: { xs: 2, sm: 3 },
                rowGap: 3,
            }}
        >
            {items.map((item) => (
                <ChapterCard
                    key={item.key}
                    study={study}
                    item={item}
                    number={numbers.get(item.key) ?? 0}
                    peers={names.get(item.name) ?? []}
                    readerHref={readerHref}
                />
            ))}
        </Box>
    );
}

function Hero({
    study,
    source,
    readerHref,
}: {
    study: ContentsStudy;
    source: StudySource;
    readerHref: (key: string) => string;
}) {
    const t = useTranslations('study');
    const common = useTranslations('common');
    const format = useFormatter();
    const id = useId();
    const [more, setMore] = useState(false);
    const { book, courses, current, session, workedOn } = study;
    const part = courseOverviewPart(courses);
    const fields = courseAboutFields(part?.about);
    const notes = fields.filter((field) => field.key !== 'introduction');
    const single = courses.length === 1 ? courses[0] : undefined;
    const title = contentsTitle(study);
    const { credit, description } = contentsDetails(
        title,
        part?.about,
        single?.description,
        study.taskDescription,
    );
    const foreignCohort = source.kind === 'task' && source.cohort;
    const cohort = foreignCohort || session?.cohort || study.previewCohort;
    const kind = COURSE_KINDS.find((value) => value === part?.kind);
    const eyebrow = [
        kind && t('manage.kinds.' + kind),
        cohort && t('coursePage.cohort', { cohort }),
        source.kind === 'course' && part?.type === 'MEMBER' && t('coursePage.personal'),
    ].filter(Boolean);
    const { started, items } = useMemo(
        () => courseActivity({ book, workedOn, session }),
        [book, workedOn, session],
    );
    const action = t(
        foreignCohort ? 'overview.read' : started ? 'overview.continue' : 'overview.start',
    );
    const complete =
        session?.historyStatus === 'complete'
            ? items.filter((item) => session.done.has(item.key)).length
            : undefined;
    const progress =
        complete !== undefined && items.length
            ? t('courseContents.chapterProgress', { done: complete, total: items.length })
            : undefined;
    const history = [
        session && session.minutesSpent > 0 && formatTime(session.minutesSpent, common),
        session?.lastStudy &&
            t('courseContents.lastStudied', {
                date: format.dateTime(new Date(session.lastStudy.at), {
                    month: 'short',
                    day: 'numeric',
                    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                    year: 'numeric',
                }),
            }),
    ].filter(Boolean);
    const canExpand = (description?.length ?? 0) > 260;

    return (
        <>
            <Box
                component='header'
                sx={{
                    display: 'grid',
                    gridTemplateColumns: {
                        xs: 'auto minmax(0,1fr)',
                        md: 'auto minmax(0,1fr) minmax(245px,auto)',
                    },
                    columnGap: { xs: 1.75, md: 2.5 },
                    rowGap: 2,
                    alignItems: 'center',
                    pb: { xs: 2.5, md: 3.5 },
                }}
            >
                <CourseCover src={part?.coverUrl} kind={part?.kind} size={{ xs: 60, md: 84 }} />
                <Box sx={{ minWidth: 0 }}>
                    {eyebrow.length > 0 && (
                        <Typography
                            variant='overline'
                            color='text.secondary'
                            component='p'
                            sx={{ lineHeight: 1.6, letterSpacing: '.08em' }}
                        >
                            {eyebrow.join(' · ')}
                        </Typography>
                    )}
                    <Typography
                        component='h1'
                        sx={{
                            m: 0,
                            fontSize: { xs: '1.45rem', md: '2rem' },
                            fontWeight: 700,
                            lineHeight: 1.15,
                            letterSpacing: '-.025em',
                            overflowWrap: 'anywhere',
                        }}
                    >
                        {title}
                    </Typography>

                    <CourseByline {...credit} />
                    {description && (
                        <Box
                            id={id}
                            sx={{
                                maxWidth: '68ch',
                                mt: 0.75,
                                overflowWrap: 'anywhere',
                                color: 'text.secondary',
                                '& p': {
                                    fontSize: '.875rem',
                                    lineHeight: 1.5,
                                    m: 0,
                                },
                                '& p + p': { mt: 1 },
                                ...(!more && {
                                    display: '-webkit-box',
                                    WebkitLineClamp: 3,
                                    WebkitBoxOrient: 'vertical',
                                    overflow: 'hidden',
                                }),
                            }}
                        >
                            <TaskDescription nestedHeadings>{description}</TaskDescription>
                        </Box>
                    )}
                    {canExpand && (
                        <Button
                            size='small'
                            aria-expanded={more}
                            aria-controls={id}
                            onClick={() => setMore(!more)}
                            endIcon={
                                <ExpandMore
                                    sx={{ transform: more ? 'rotate(180deg)' : undefined }}
                                />
                            }
                            sx={{ px: 0, mt: 0.5, textTransform: 'none' }}
                        >
                            {t(more ? 'courseContents.less' : 'courseContents.more')}
                        </Button>
                    )}
                </Box>
                <Stack
                    sx={{
                        gridColumn: { xs: '1 / -1', md: '3' },
                        minWidth: 0,
                        maxWidth: { md: 330 },
                        justifySelf: { md: 'end' },
                        gap: 1,
                    }}
                >
                    <Button
                        data-testid='course-continue'
                        component={Link}
                        href={readerHref(current.key)}
                        variant='contained'
                        endIcon={<ArrowForward />}
                        sx={{
                            textTransform: 'none',
                            minHeight: 44,
                            px: 2,
                            fontSize: '.9375rem',
                            fontWeight: 600,
                            textAlign: 'left',
                            lineHeight: 1.3,
                            overflowWrap: 'anywhere',
                            borderRadius: 1.5,
                        }}
                    >
                        {t('courseContents.action', { action, chapter: current.name })}
                    </Button>
                    {progress && complete !== undefined ? (
                        <Stack direction='row' sx={{ alignItems: 'center', gap: 1.5 }}>
                            <LinearProgress
                                variant='determinate'
                                value={(100 * complete) / items.length}
                                aria-label={t('courseContents.progressLabel')}
                                aria-valuetext={progress}
                                color='success'
                                sx={{
                                    flex: 1,
                                    minWidth: 40,
                                    height: 5,
                                    borderRadius: 3,
                                    bgcolor: 'action.selected',
                                }}
                            />
                            <Typography
                                variant='caption'
                                color='text.secondary'
                                sx={{ fontVariantNumeric: 'tabular-nums' }}
                            >
                                {progress}
                            </Typography>
                        </Stack>
                    ) : (
                        <Typography variant='caption' color='text.secondary'>
                            {t('coursePage.chapters', { count: items.length })}
                        </Typography>
                    )}
                    {history.length > 0 && (
                        <Typography variant='caption' color='text.secondary'>
                            {history.join(' · ')}
                        </Typography>
                    )}
                </Stack>
            </Box>
            {notes.length > 0 && (
                <Box
                    component='section'
                    aria-label={t('courseSettings.about.title')}
                    sx={{ pb: 3 }}
                >
                    <CourseTeachingNotes fields={notes} columns />
                </Box>
            )}
        </>
    );
}

function isGame(item: StudyItem) {
    if (item.kind === 'own' || item.plan.mode === 'read') return true;
    if (item.plan.mode !== 'book') return false;
    try {
        return parseGame(item.pgn).moves.length > 0;
    } catch {
        return false;
    }
}

function Inside({
    study,
    readerHref,
}: {
    study: ContentsStudy;
    readerHref: (key: string) => string;
}) {
    const t = useTranslations('study');
    const { book, session, current } = study;
    const title = contentsTitle(study);
    const items = useMemo(() => itemsOf(book), [book]);
    const allLabel = useMemo(() => {
        if (items.every((item) => item.kind === 'canonical' && item.plan.mode === 'solve'))
            return 'courseContents.browsePuzzles';
        if (items.every(isGame)) return 'courseContents.browseGames';
        return 'courseContents.browseChapters';
    }, [items]);
    const numbers = useMemo(() => new Map(items.map((item, i) => [item.key, i + 1])), [items]);
    const stages = useMemo(() => journeyStages(book, session, title), [book, session, title]);
    const [all, setAll] = useState(false);
    if (!items.length) return null;
    const large = items.length > MAP_THRESHOLD;
    const currentAt = Math.max(
        0,
        items.findIndex((item) => item.key === current.key),
    );
    const start = Math.max(0, Math.min(currentAt, items.length - UP_NEXT));
    const heading = stages.length
        ? stages.every((stage) => stage.type === 'milestone' || stage.description || stage.tasks)
            ? t('courseContents.steps', { count: stages.length })
            : t('courseContents.sections', { count: stages.length })
        : t('courseContents.upNext');

    return (
        <Box
            component='section'
            sx={{ borderTop: 1, borderColor: 'divider', pt: { xs: 2, md: 3 } }}
        >
            {stages.length ? (
                <CourseSectionMenu
                    study={study}
                    stages={stages}
                    numbers={numbers}
                    readerHref={readerHref}
                    heading={heading}
                />
            ) : (
                <>
                    <Typography
                        component='h2'
                        sx={{ m: 0, mb: 3, fontSize: '1.35rem', fontWeight: 700 }}
                    >
                        {heading}
                    </Typography>
                    <ChapterGrid
                        study={study}
                        items={all && !large ? items : items.slice(start, start + UP_NEXT)}
                        numbers={numbers}
                        readerHref={readerHref}
                    />
                </>
            )}
            {(large || !stages.length) && items.length > UP_NEXT && (
                <Box sx={{ mt: 3 }}>
                    <Button
                        onClick={() => setAll(!all)}
                        aria-expanded={all}
                        endIcon={
                            <ExpandMore sx={{ transform: all ? 'rotate(180deg)' : undefined }} />
                        }
                        sx={{ px: 0, textTransform: 'none', fontWeight: 600 }}
                    >
                        {all ? t('coursePage.less') : t(allLabel, { count: items.length })}
                    </Button>
                    {all && large && (
                        <Stack sx={{ gap: 1, mt: 1.5 }}>
                            <ChapterLegend inTask={!!session} />
                            <CourseChapterIndex study={study} readerHref={readerHref} />
                        </Stack>
                    )}
                </Box>
            )}
        </Box>
    );
}

export function CourseContentsPage({
    study,
    source,
    readerHref,
}: {
    study: ContentsStudy;
    source: StudySource;
    readerHref: (key: string) => string;
}) {
    return (
        <Box data-testid='course-contents-page'>
            <Hero study={study} source={source} readerHref={readerHref} />
            <Inside study={study} readerHref={readerHref} />
        </Box>
    );
}
