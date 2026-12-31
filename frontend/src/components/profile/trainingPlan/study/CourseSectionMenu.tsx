import { Link } from '@/components/navigation/Link';
import {
    CheckRounded,
    ChevronRight,
    ExpandMore,
    MenuBookOutlined,
    PlayArrowRounded,
} from '@mui/icons-material';
import { Box, ButtonBase, Stack, Typography, useMediaQuery, useTheme } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useId, useMemo, useState, type ReactNode } from 'react';
import { itemsOf, type StudyItem } from './book';
import {
    chapterDetail,
    contentsTitle,
    menuTitles,
    statusOf,
    type ContentsStudy,
} from './courseContents';
import { CourseIntroduction, getIntroduction } from './CourseIntroduction';
import type { JourneyStage } from './courseJourney';

interface CourseSectionMenuProps {
    study: ContentsStudy;
    stages: JourneyStage[];
    numbers: Map<string, number>;
    readerHref: (key: string) => string;
    heading: string;
}

const selectionColor = 'color-mix(in srgb, var(--mui-palette-primary-main) 15%, transparent)';
const control = {
    display: 'flex',
    width: 1,
    textAlign: 'left',
    borderRadius: 2,
    gap: { xs: 1, md: 1.5 },
    py: 1,
    '&:hover': { bgcolor: 'action.hover' },
    '&:focus-visible': { outline: '2px solid', outlineColor: 'primary.main' },
} as const;

function playAs(item: StudyItem) {
    if (item.kind === 'canonical' && (item.plan.mode === 'lesson' || item.plan.mode === 'solve'))
        return item.plan.side;
}

function Marker({
    active,
    done,
    children,
}: {
    active: boolean;
    done: boolean;
    children: ReactNode;
}) {
    return (
        <Box
            component='span'
            aria-hidden
            sx={{
                width: 25,
                height: 25,
                display: 'grid',
                placeItems: 'center',
                flexShrink: 0,
                borderRadius: '50%',
                fontSize: '.75rem',
                fontWeight: 550,
                border: done || active ? 0 : 1,
                borderColor: 'divider',
                bgcolor: done ? 'success.main' : active ? 'primary.main' : 'background.default',
                color: done || active ? 'background.default' : 'text.secondary',
            }}
        >
            {done ? <CheckRounded sx={{ fontSize: 17 }} /> : children}
        </Box>
    );
}

function ChapterRow({
    study,
    item,
    number,
    peers,
    href,
}: {
    study: ContentsStudy;
    item: StudyItem;
    number: number;
    peers: StudyItem[];
    href: string;
}) {
    const t = useTranslations('study');
    const side = playAs(item);
    const status = statusOf(study, item);
    const next = status === 'next';
    const label = status === 'open' ? undefined : t('courseContents.' + (next ? 'upNext' : status));
    const chapter = t('courseMap.chapter', { number });
    const detail =
        peers.length > 1
            ? chapterDetail(item, (round) => t('courseMap.round', { round }), peers, chapter)
            : undefined;
    const read = item.kind === 'own' || item.plan.mode === 'book' || item.plan.mode === 'read';
    const Icon = read ? MenuBookOutlined : PlayArrowRounded;
    return (
        <ButtonBase
            component={Link}
            href={href}
            data-testid='contents-chapter'
            data-status={status}
            aria-label={[chapter, item.name, label].filter(Boolean).join(', ')}
            aria-description={
                [detail, side && t('manage.sides.' + side)].filter(Boolean).join(', ') || undefined
            }
            sx={{
                ...control,
                minHeight: { xs: 50, md: 61 },
                px: { xs: 1, md: 2 },
                color: 'text.primary',
                textDecoration: 'none',
                bgcolor: next ? selectionColor : undefined,
                '&:not([data-status="next"]) + a:not([data-status="next"])': {
                    borderTop: 1,
                    borderColor: 'divider',
                    borderRadius: 0,
                },
            }}
        >
            <Marker done={status === 'done'} active={next}>
                <Icon sx={{ fontSize: 16 }} />
            </Marker>
            <Box component='span' sx={{ flex: 1, minWidth: 0, overflowWrap: 'anywhere' }}>
                <Typography component='span' variant='body2' sx={{ fontWeight: next ? 650 : 500 }}>
                    {item.name}
                </Typography>
                {label && (
                    <Typography
                        component='span'
                        variant='caption'
                        color={status === 'done' ? 'success.main' : 'primary.main'}
                        sx={{ display: { xs: 'block', sm: 'inline-block' }, ml: { sm: 1.5 } }}
                    >
                        {label}
                    </Typography>
                )}
                {detail && (
                    <Typography
                        component='span'
                        variant='caption'
                        color='text.secondary'
                        sx={{ display: 'block' }}
                    >
                        {detail}
                    </Typography>
                )}
            </Box>
            {side && (
                <Stack
                    component='span'
                    direction='row'
                    sx={{ gap: 1, alignItems: 'center', minWidth: { sm: 65 } }}
                >
                    <Box
                        component='span'
                        sx={{
                            width: 13,
                            height: 13,
                            border: 1,
                            borderColor: 'text.secondary',
                            bgcolor: 'common.' + side,
                            borderRadius: '50%',
                        }}
                    />
                    <Typography
                        component='span'
                        variant='caption'
                        color='text.secondary'
                        sx={{ display: { xs: 'none', sm: 'block' } }}
                    >
                        {t('manage.sides.' + side)}
                    </Typography>
                </Stack>
            )}
            <ChevronRight
                color={next ? 'primary' : 'action'}
                sx={{ display: { xs: 'none', sm: 'block' }, fontSize: 18 }}
            />
        </ButtonBase>
    );
}

function SectionContents({
    study,
    numbers,
    readerHref,
    stage,
    names,
    reading,
    toggleReading,
}: Pick<CourseSectionMenuProps, 'study' | 'numbers' | 'readerHref'> & {
    stage: JourneyStage;
    names: Map<string, StudyItem[]>;
    reading: boolean;
    toggleReading: () => void;
}) {
    const t = useTranslations('study');
    const first = stage.items[0];
    const intro = useMemo(() => getIntroduction(first), [first]);
    const items = intro ? stage.items.slice(1) : stage.items;
    const lessons = items.every((item) => item.kind === 'canonical' && item.plan.mode === 'lesson');
    return (
        <>
            {(stage.description || stage.tasks) && (
                <Box
                    sx={{
                        mb: 2,
                        pl: 2,
                        borderLeft: 3,
                        borderColor: 'primary.main',
                        maxWidth: '70ch',
                    }}
                >
                    {[stage.description, stage.tasks].map(
                        (text, index) =>
                            text && (
                                <Typography
                                    key={index}
                                    variant='body2'
                                    sx={{
                                        whiteSpace: 'pre-line',
                                        overflowWrap: 'anywhere',
                                        '& + &': { mt: 1 },
                                    }}
                                >
                                    {text}
                                </Typography>
                            ),
                    )}
                </Box>
            )}
            {intro && (
                <CourseIntroduction
                    text={intro}
                    item={first}
                    number={numbers.get(first.key) ?? 0}
                    standalone={!items.length}
                    expanded={reading}
                    onToggle={toggleReading}
                    status={statusOf(study, first)}
                    href={readerHref(first.key)}
                />
            )}
            {items.length > 0 && (
                <Stack
                    direction='row'
                    sx={{ alignItems: 'center', justifyContent: 'space-between', mt: 2, mb: 1 }}
                >
                    <Typography variant='body2' sx={{ fontWeight: 600 }}>
                        {t(lessons ? 'courseContents.lessons' : 'coursePage.chapters', {
                            count: items.length,
                        })}
                    </Typography>
                    {items.some(playAs) && (
                        <Typography
                            variant='caption'
                            color='text.secondary'
                            sx={{
                                display: { xs: 'none', sm: 'block' },
                                width: { sm: 99, md: 111 },
                            }}
                        >
                            {t('courseContents.playAs')}
                        </Typography>
                    )}
                </Stack>
            )}
            {items.map((item) => (
                <ChapterRow
                    key={item.key}
                    study={study}
                    item={item}
                    number={numbers.get(item.key) ?? 0}
                    peers={names.get(item.name) ?? []}
                    href={readerHref(item.key)}
                />
            ))}
        </>
    );
}

export function CourseSectionMenu({
    study,
    stages,
    numbers,
    readerHref,
    heading,
}: CourseSectionMenuProps) {
    const t = useTranslations('study');
    const id = useId();
    const wide = useMediaQuery(useTheme().breakpoints.up('md'));
    const current = stages.find((stage) =>
        stage.items.some((item) => item.key === study.current.key),
    );
    const [choice, setChoice] = useState<{ key: string; reading: boolean } | null>();
    const selected =
        choice === null && !wide
            ? undefined
            : (stages.find((stage) => stage.items[0].key === choice?.key) ?? current ?? stages[0]);
    const names = useMemo(() => {
        const map = new Map<string, StudyItem[]>();
        for (const item of itemsOf(study.book)) {
            const peers = map.get(item.name);
            if (peers) peers.push(item);
            else map.set(item.name, [item]);
        }
        return map;
    }, [study.book]);
    const course = contentsTitle(study);
    const titles = useMemo(
        () =>
            menuTitles(
                stages.map((stage, index) => {
                    const first = stage.items[0];
                    if (
                        index === 0 &&
                        stage.items.length === 1 &&
                        first.kind === 'canonical' &&
                        first.plan.mode === 'book' &&
                        stage.title.startsWith(`${course} | `) &&
                        getIntroduction(first)
                    ) {
                        return t('courseSettings.about.titles.introduction');
                    }
                    return stage.title || t('courseContents.milestone', { number: index + 1 });
                }),
            ),
        [course, stages, t],
    );
    const reading = choice?.key === selected?.items[0].key && !!choice?.reading;
    const detail = selected && (
        <Box
            id={id}
            key={selected.items[0].key}
            sx={{ minWidth: 0, pl: { xs: 3.5, md: 4 }, pb: 2 }}
        >
            {wide && (
                <>
                    <Typography variant='overline' color='text.secondary' sx={{ lineHeight: 1.5 }}>
                        {t(
                            selected.type === 'milestone'
                                ? 'courseContents.milestoneNumber'
                                : 'courseContents.sectionNumber',
                            { number: stages.indexOf(selected) + 1, total: stages.length },
                        )}
                    </Typography>
                    <Stack
                        direction='row'
                        sx={{
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: 2,
                            mt: 0.5,
                            mb: 2,
                        }}
                    >
                        <Typography
                            component='h2'
                            variant='h5'
                            sx={{ fontWeight: 650, m: 0, overflowWrap: 'anywhere' }}
                        >
                            {titles[stages.indexOf(selected)]}
                        </Typography>
                        {selected.done !== undefined && selected.items.length > 1 && (
                            <Typography
                                variant='caption'
                                color='text.secondary'
                                sx={{ flexShrink: 0 }}
                            >
                                {t('courseContents.stepCount', {
                                    done: selected.done,
                                    total: selected.items.length,
                                })}
                            </Typography>
                        )}
                    </Stack>
                </>
            )}
            <SectionContents
                study={study}
                stage={selected}
                reading={reading}
                toggleReading={() => setChoice({ key: selected.items[0].key, reading: !reading })}
                names={names}
                numbers={numbers}
                readerHref={readerHref}
            />
        </Box>
    );
    return (
        <Box
            sx={{
                display: 'grid',
                gridTemplateColumns: { xs: 'minmax(0, 1fr)', md: '32% minmax(0, 1fr)' },
            }}
        >
            <Box sx={{ pr: { md: 2.5 }, borderRight: { md: 1 }, borderColor: { md: 'divider' } }}>
                <Typography
                    component='h2'
                    sx={{ m: 0, mb: 1.5, pl: 1, fontSize: '1.1rem', fontWeight: 600 }}
                >
                    {heading}
                </Typography>
                <Box component='ol' sx={{ listStyle: 'none', p: 0, m: 0 }}>
                    {stages.map((stage, index) => {
                        const key = stage.items[0].key;
                        const done = stage.done === stage.items.length;
                        const active = stage === current;
                        const expanded = stage === selected;
                        return (
                            <Box
                                component='li'
                                key={key}
                                sx={{
                                    position: 'relative',
                                    '&:not(:last-child)::before': {
                                        content: '""',
                                        position: 'absolute',
                                        left: 20,
                                        top: { xs: 24, md: 29 },
                                        bottom: { xs: -24, md: -29 },
                                        width: '1px',
                                        bgcolor: done ? 'success.main' : 'divider',
                                    },
                                }}
                            >
                                <Typography component='h3' sx={{ m: 0 }}>
                                    <ButtonBase
                                        aria-current={active ? 'step' : undefined}
                                        aria-expanded={expanded}
                                        aria-controls={expanded ? id : undefined}
                                        aria-description={
                                            done ? t('courseContents.done') : undefined
                                        }
                                        onClick={() => {
                                            if (!expanded) setChoice({ key, reading: false });
                                            else if (!wide) setChoice(null);
                                        }}
                                        sx={{
                                            ...control,
                                            px: 1,
                                            minHeight: { xs: 48, md: 58 },
                                            bgcolor: expanded && wide ? selectionColor : undefined,
                                            color:
                                                expanded && wide ? 'primary.main' : 'text.primary',
                                        }}
                                    >
                                        <Marker done={done} active={active}>
                                            {index + 1}
                                        </Marker>
                                        <Typography
                                            component='span'
                                            variant='body2'
                                            sx={{
                                                flex: 1,
                                                minWidth: 0,
                                                fontWeight: expanded ? 650 : 500,
                                                overflowWrap: 'anywhere',
                                            }}
                                        >
                                            {titles[index]}
                                        </Typography>
                                        {wide ? (
                                            expanded && <ChevronRight sx={{ fontSize: 18 }} />
                                        ) : (
                                            <ExpandMore
                                                fontSize='small'
                                                color='action'
                                                sx={{
                                                    transform: expanded
                                                        ? 'rotate(180deg)'
                                                        : undefined,
                                                }}
                                            />
                                        )}
                                    </ButtonBase>
                                </Typography>
                                {!wide && expanded && detail}
                            </Box>
                        );
                    })}
                </Box>
            </Box>
            {wide && detail}
        </Box>
    );
}
