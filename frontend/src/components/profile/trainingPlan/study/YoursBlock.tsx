import { Link } from '@/components/navigation/Link';
import { Course } from '@/database/course';
import { Add, FolderOpen, MenuBook } from '@mui/icons-material';
import { Box, Button, Card, Divider, LinearProgress, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { CategoryLabel } from '../CategoryLabel';
import { relativeDate } from './CohortBlock';
import { CourseCover } from './CourseCover';
import { CourseMilestones } from './CourseMilestones';
import { MilestoneStrip } from './milestones';
import { CourseRow, StudyRow } from './overview';

export interface YoursBlockProps {
    studies: StudyRow[];
    courses: CourseRow[];
    onNewStudy: () => void;
    onAddToPlan: (course: Course) => void;
}

function StudyLine({ row }: { row: StudyRow }) {
    const t = useTranslations('study.overview');
    const next = row.milestones?.milestones[row.milestones.current];
    const started = row.done > 0 || !!row.milestones?.milestones.some((m) => m.done);
    const percent = row.total ? Math.min(100, (100 * row.done) / row.total) : 0;
    return (
        <Stack
            direction={{ xs: 'column', md: 'row' }}
            sx={{ gap: 3, alignItems: { md: 'center' }, py: 1.75 }}
            data-testid='reader-study-row'
        >
            <Stack sx={{ flexGrow: 1, minWidth: 0, gap: 0.5 }}>
                <Stack direction='row' sx={{ alignItems: 'center', gap: 1.25 }}>
                    {(row.course || row.source.kind === 'COURSE') && (
                        <CourseCover src={row.course?.coverUrl} kind={row.course?.kind} size={36} />
                    )}
                    <Typography variant='subtitle1' sx={{ fontWeight: 500 }} noWrap>
                        {row.task.name}
                    </Typography>
                    <CategoryLabel category={row.task.category} />
                </Stack>
                <Stack direction='row' sx={{ alignItems: 'center', gap: 0.75 }}>
                    {row.source.kind === 'DIRECTORY' ? (
                        <FolderOpen fontSize='small' color='action' />
                    ) : (
                        <MenuBook fontSize='small' color='action' />
                    )}
                    <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                        {row.source.kind === 'DIRECTORY'
                            ? t('folderSource', { count: row.total })
                            : row.course?.name
                              ? t('courseSourceNamed', { name: row.course?.name, count: row.total })
                              : t('courseSource', { count: row.total })}
                    </Typography>
                </Stack>
            </Stack>
            <Box sx={{ width: { md: 180 }, flexShrink: 0 }}>
                {row.milestones ? (
                    <MilestoneStrip model={row.milestones} />
                ) : (
                    <LinearProgress variant='determinate' value={percent} />
                )}
                <Typography variant='caption' sx={{ color: 'text.secondary' }}>
                    {started
                        ? t('studied', { done: row.done, total: row.total })
                        : t('notStarted', { count: row.total })}
                </Typography>
            </Box>
            <Typography
                variant='caption'
                sx={{ color: 'text.secondary', width: { md: 96 }, textAlign: { md: 'right' } }}
            >
                {row.lastEntry ? relativeDate(row.lastEntry.createdAt) : ''}
            </Typography>
            <Button
                variant='outlined'
                size='small'
                component={Link}
                href={
                    row.milestones?.next
                        ? `/study/${row.task.id}?item=${encodeURIComponent(row.milestones.next.key)}`
                        : `/study/${row.task.id}`
                }
                sx={{ flexShrink: 0, maxWidth: { md: 260 }, overflowWrap: 'anywhere' }}
            >
                {next
                    ? t('nextMilestone', { title: next.title })
                    : started
                      ? t('continue')
                      : t('start')}
            </Button>
        </Stack>
    );
}

function CourseLine({ row, onAddToPlan }: { row: CourseRow; onAddToPlan: (c: Course) => void }) {
    const t = useTranslations('study.overview');
    return (
        <Stack
            direction='row'
            sx={{
                display: 'grid',
                gridTemplateColumns: { xs: 'auto minmax(0, 1fr)', sm: 'minmax(0, 1fr) auto auto' },
                gap: 1.25,
                alignItems: 'center',
                py: 1.5,
            }}
            data-testid='reader-course-row'
        >
            <Stack
                direction='row'
                sx={{
                    gridColumn: { xs: '1 / -1', sm: 'auto' },
                    alignItems: 'center',
                    gap: 1.5,
                    minWidth: 0,
                }}
            >
                <CourseCover src={row.course.coverUrl} kind={row.course.kind} size={44} />
                <Stack sx={{ minWidth: 0, gap: 0.5 }}>
                    <Typography variant='subtitle1' sx={{ fontWeight: 500 }} noWrap>
                        {row.course.name}
                    </Typography>
                    <Stack direction='row' sx={{ alignItems: 'center', gap: 0.75 }}>
                        <MenuBook fontSize='small' color='action' />
                        <Typography variant='body2' sx={{ color: 'text.secondary' }}>
                            {t('courseLine', { range: row.course.cohortRange })}
                        </Typography>
                    </Stack>
                    {!!row.course.milestoneCount && (
                        <CourseMilestones
                            type={row.course.type}
                            id={row.course.id}
                            count={row.course.milestoneCount}
                        />
                    )}
                </Stack>
            </Stack>
            <Button size='small' startIcon={<Add />} onClick={() => onAddToPlan(row.course)}>
                {t('addToPlan')}
            </Button>
            <Button
                size='small'
                variant='outlined'
                component={Link}
                href={`/study/course/${row.course.type}/${row.course.id}`}
                sx={{ justifySelf: 'start' }}
                data-testid='reader-read'
            >
                {t('contents')}
            </Button>
        </Stack>
    );
}

export function YoursBlock({ studies, courses, onNewStudy, onAddToPlan }: YoursBlockProps) {
    const t = useTranslations('study.overview');
    const [showOutside, setShowOutside] = useState(false);
    const inCohort = courses.filter((row) => row.inCohort);
    const outside = courses.filter((row) => !row.inCohort);
    const shown = showOutside ? [...inCohort, ...outside] : inCohort;

    return (
        <>
            <Card
                component='section'
                aria-label={t('studiesFromGames')}
                variant='outlined'
                sx={{ px: { xs: 2, md: 3 }, py: 2 }}
            >
                <Stack
                    direction='row'
                    sx={{
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 1,
                    }}
                >
                    <Typography component='h2' variant='h6'>
                        {t('studiesFromGames')}
                    </Typography>
                    <Button size='small' startIcon={<Add />} onClick={onNewStudy}>
                        {t('newStudy')}
                    </Button>
                </Stack>
                {studies.length > 0 ? (
                    <Stack divider={<Divider />}>
                        {studies.map((row) => (
                            <StudyLine key={row.task.id} row={row} />
                        ))}
                    </Stack>
                ) : (
                    <Typography
                        variant='body2'
                        color='text.secondary'
                        data-testid='reader-studies-hint'
                    >
                        {t('studiesHint')}
                    </Typography>
                )}
            </Card>
            <Card
                component='section'
                aria-label={t('yourCourses')}
                variant='outlined'
                sx={{ px: { xs: 2, md: 3 }, py: 2 }}
            >
                <Typography component='h2' variant='h6'>
                    {t('yourCourses')}
                </Typography>
                {courses.length === 0 && (
                    <Typography variant='body2' color='text.secondary'>
                        {t('noCourses')}
                    </Typography>
                )}
                {shown.length > 0 && (
                    <Stack divider={<Divider />}>
                        {shown.map((row) => (
                            <CourseLine key={row.course.id} row={row} onAddToPlan={onAddToPlan} />
                        ))}
                    </Stack>
                )}
                {outside.length > 0 && (
                    <Button
                        size='small'
                        onClick={() => setShowOutside((s) => !s)}
                        sx={{ mt: 1 }}
                        data-testid='reader-show-outside'
                    >
                        {showOutside
                            ? t('hideOutside')
                            : t('showOutside', { count: outside.length })}
                    </Button>
                )}
            </Card>
        </>
    );
}
