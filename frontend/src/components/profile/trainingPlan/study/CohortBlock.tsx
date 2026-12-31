import { Link } from '@/components/navigation/Link';
import { User } from '@/database/user';
import { ArrowForward, MenuBookOutlined, Tune } from '@mui/icons-material';
import { Box, Button, Card, LinearProgress, Stack, Typography } from '@mui/material';
import { DateTime } from 'luxon';
import { useTranslations } from 'next-intl';
import { CategoryLabel } from '../CategoryLabel';
import { CourseCover } from './CourseCover';
import { canEditCourse } from './courseEditor';
import { courseManageHref, courseOverviewPart } from './courseParts';
import { MilestoneStrip } from './milestones';
import { CohortStudy } from './overview';
import { singularUnit } from './selectors';

/** The newest entry's date relative to now, such as "yesterday" or "4 days ago". */
export function relativeDate(iso: string): string {
    return DateTime.fromISO(iso).toRelative() ?? '';
}

function StudyCard({ study, user }: { study: CohortStudy; user?: User }) {
    const t = useTranslations('study.overview');
    const tMilestones = useTranslations('study.milestones');
    const contents = useTranslations('study.courseContents');
    const { task, milestones, done, total, unit, started } = study;
    const untracked = milestones && milestones.completed === undefined;
    const nextMilestone = milestones?.milestones[untracked ? 0 : milestones.current];
    const next = milestones ? milestones.next : study.next;
    const reached = total > 0 && done >= total;
    const lastItem = study.lastEntry?.studyInfo.items.at(-1);
    const taskHref = `/study/${task.id}`;
    const item = next && encodeURIComponent(next.key);
    const continueHref = item ? `${taskHref}?item=${item}` : taskHref;
    const contentsHref = `${taskHref}?view=contents${item ? `&resume=${item}` : ''}`;
    const part = courseOverviewPart(study.courseParts);
    const manageHref =
        part && canEditCourse(user, part)
            ? courseManageHref(part, study.courseParts.length > 1 ? task.id : undefined)
            : undefined;
    const action = started ? t('continue') : t('start');
    const count = unit ? t('studiedUnit', { done, total, unit }) : t('studied', { done, total });

    return (
        <Card
            variant='outlined'
            data-testid='reader-cohort-study'
            sx={{
                display: 'grid',
                gridTemplateColumns: 'auto minmax(0, 1fr)',
                gridTemplateRows: { md: 'auto 1fr' },
                alignItems: 'start',
                columnGap: { xs: 2, md: 4 },
                rowGap: 2,
                p: { xs: 2, md: 4 },
                borderRadius: 2,
                overflowWrap: 'anywhere',
            }}
        >
            <Box sx={{ gridRow: { md: 'span 2' } }}>
                <CourseCover
                    src={part?.coverUrl}
                    kind={part?.kind}
                    size={{ xs: 48, sm: 72, md: 168 }}
                />
            </Box>
            <Stack sx={{ gap: 0.75 }}>
                <Stack direction='row' sx={{ alignItems: 'center', gap: 1.5, flexWrap: 'wrap' }}>
                    <CategoryLabel category={task.category} />
                    {reached && study.workbook && (
                        <Typography
                            variant='overline'
                            sx={{ color: 'primary.main', lineHeight: 1 }}
                        >
                            {t('targetReached')}
                        </Typography>
                    )}
                </Stack>
                <Typography
                    component='h2'
                    sx={{
                        fontSize: { xs: '1.35rem', md: '1.8rem' },
                        fontWeight: 700,
                        lineHeight: 1.2,
                    }}
                >
                    {study.name}
                </Typography>
                {study.courseName && study.courseName !== study.name && (
                    <Typography variant='body2' color='text.secondary'>
                        {study.courseName}
                    </Typography>
                )}
            </Stack>
            <Stack sx={{ gridColumn: { xs: '1 / -1', md: '2' }, gap: 2 }}>
                <Stack sx={{ gap: 0.5, maxWidth: 560 }}>
                    {milestones ? (
                        <MilestoneStrip model={milestones} />
                    ) : (
                        <LinearProgress
                            aria-label={contents('taskProgress')}
                            aria-valuetext={count}
                            variant='determinate'
                            value={total ? Math.min(100, (100 * done) / total) : 0}
                            sx={{ height: 6, borderRadius: 3 }}
                        />
                    )}
                    <Stack
                        direction='row'
                        sx={{ flexWrap: 'wrap', columnGap: 2, justifyContent: 'space-between' }}
                    >
                        <Typography variant='body2' data-testid='reader-cohort-count'>
                            {count}
                        </Typography>
                        {milestones && !nextMilestone && reached ? (
                            <Typography variant='body2'>{tMilestones('allComplete')}</Typography>
                        ) : (
                            lastItem &&
                            !nextMilestone &&
                            lastItem.name !== next?.name && (
                                <Typography variant='body2' color='text.secondary'>
                                    {t('lastStudied', {
                                        name: lastItem.name,
                                        when: relativeDate(lastItem.at),
                                    })}
                                </Typography>
                            )
                        )}
                    </Stack>
                </Stack>
                {nextMilestone && (
                    <Stack
                        spacing={0.75}
                        data-testid='overview-next-milestone'
                        sx={{ maxWidth: 560 }}
                    >
                        {nextMilestone.title !== next?.name && (
                            <>
                                <Typography
                                    variant='overline'
                                    color='text.secondary'
                                    sx={{ lineHeight: 1.5 }}
                                >
                                    {untracked ? tMilestones('milestonesTab') : t('upNext')}
                                </Typography>
                                <Typography
                                    component={Link}
                                    href={
                                        untracked
                                            ? `${taskHref}?item=${encodeURIComponent(nextMilestone.items[0].key)}`
                                            : continueHref
                                    }
                                    variant='subtitle1'
                                    color='inherit'
                                    sx={{
                                        fontWeight: 600,
                                        lineHeight: 1.35,
                                        alignSelf: 'flex-start',
                                    }}
                                >
                                    {nextMilestone.title}
                                </Typography>
                            </>
                        )}
                        {nextMilestone.description && (
                            <Typography
                                variant='body2'
                                color='text.secondary'
                                sx={{ whiteSpace: 'pre-line' }}
                            >
                                {nextMilestone.description}
                            </Typography>
                        )}
                        {nextMilestone.done !== undefined && (
                            <Box sx={{ pt: 0.75 }}>
                                <LinearProgress
                                    variant='determinate'
                                    aria-label={nextMilestone.title}
                                    value={(100 * nextMilestone.done) / nextMilestone.items.length}
                                />
                                <Typography variant='caption' color='text.secondary'>
                                    {tMilestones('chapterProgress', {
                                        done: nextMilestone.done,
                                        total: nextMilestone.items.length,
                                    })}
                                </Typography>
                            </Box>
                        )}
                    </Stack>
                )}
                <Stack direction='row' sx={{ gap: 1, flexWrap: 'wrap', alignItems: 'center' }}>
                    <Button
                        data-testid='reader-continue'
                        component={Link}
                        href={continueHref}
                        variant='contained'
                        size='large'
                        endIcon={<ArrowForward />}
                        sx={{
                            textTransform: 'none',
                            fontSize: '1rem',
                            textAlign: 'left',
                            lineHeight: 1.3,
                            maxWidth: '100%',
                            overflowWrap: 'anywhere',
                        }}
                    >
                        {next?.name
                            ? contents('action', { action, chapter: next.name })
                            : !milestones && study.nextPosition
                              ? t(started ? 'continueAt' : 'startAt', {
                                    unit: singularUnit(unit),
                                    position: study.nextPosition,
                                })
                              : action}
                    </Button>
                    <Button
                        startIcon={<MenuBookOutlined />}
                        component={Link}
                        href={contentsHref}
                        sx={{ textTransform: 'none' }}
                    >
                        {t('contents')}
                    </Button>
                    {manageHref && (
                        <Button
                            startIcon={<Tune />}
                            component={Link}
                            href={manageHref}
                            sx={{ textTransform: 'none' }}
                        >
                            {t('manage')}
                        </Button>
                    )}
                </Stack>
            </Stack>
        </Card>
    );
}

export function CohortBlock({ studies, user }: { studies: CohortStudy[]; user?: User }) {
    const t = useTranslations('study.overview');

    if (studies.length === 0) {
        return (
            <Typography sx={{ color: 'text.secondary' }} data-testid='reader-no-cohort-study'>
                {t('noCohortStudy')}
            </Typography>
        );
    }

    return (
        <Stack spacing={2}>
            {studies.map((study) => (
                <StudyCard key={study.task.id} study={study} user={user} />
            ))}
        </Stack>
    );
}
