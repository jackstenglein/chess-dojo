import { Link } from '@/components/navigation/Link';
import { useRouter } from '@/hooks/useRouter';
import { DEFAULT_LOCALE } from '@/i18n/locales';
import { ChevronRight, ExpandMore } from '@mui/icons-material';
import {
    Box,
    ButtonBase,
    FormControl,
    InputLabel,
    NativeSelect,
    Stack,
    Typography,
} from '@mui/material';
import { useLocale, useTranslations } from 'next-intl';
import { KeyboardEvent, useId, useMemo, useState } from 'react';
import { itemsOf, StudyBook, StudyItem } from './book';
import { chapterDetail, ContentsPart, contentsParts, modeException } from './courseContents';
import type { StudyReady } from './useStudy';

type IndexStudy = Pick<StudyReady, 'book' | 'courses' | 'workedOn'> & {
    session?: Pick<NonNullable<StudyReady['session']>, 'done'>;
};
interface IndexProps {
    study: IndexStudy;
    readerHref: (key: string) => string;
}
type Status = 'done' | 'saved' | 'unseen';
const colors = { done: 'success.main', saved: 'info.main', unseen: 'text.disabled' };
const DETAIL_SIZE = 24;

function statusOf(study: IndexStudy, item: StudyItem): Status {
    if (study.session?.done.has(item.key)) return 'done';
    return study.workedOn.has(item.key) ? 'saved' : 'unseen';
}

function ChapterList({
    study,
    readerHref,
    items,
    first,
    names,
    defaultMode,
}: IndexProps & {
    items: StudyItem[];
    first: number;
    names: Map<string, StudyItem[]>;
    defaultMode?: string;
}) {
    const t = useTranslations('study');
    return (
        <Box
            component='ol'
            start={first}
            sx={{ listStyle: 'none', p: 0, m: 0, borderTop: 1, borderColor: 'divider' }}
        >
            {items.map((item, i) => {
                const number = first + i,
                    peers = names.get(item.name);
                const detail =
                    peers && peers.length > 1
                        ? chapterDetail(
                              item,
                              (round) => t('courseMap.round', { round }),
                              peers,
                              t('courseMap.chapter', { number }),
                          )
                        : undefined;
                const mode = modeException(item, defaultMode);
                const status = statusOf(study, item);
                return (
                    <Box
                        key={item.key}
                        component='li'
                        sx={{ '& + li': { borderTop: 1, borderColor: 'divider' } }}
                    >
                        <ButtonBase
                            component={Link}
                            href={readerHref(item.key)}
                            data-testid='course-chapter'
                            data-key={item.key}
                            sx={{
                                width: 1,
                                minHeight: 46,
                                textAlign: 'left',
                                justifyContent: 'flex-start',
                                px: 1.75,
                                py: 1,
                                gap: 1.25,
                                '&:hover': { bgcolor: 'action.hover' },
                            }}
                        >
                            <Typography
                                variant='caption'
                                color='text.secondary'
                                sx={{ minWidth: '2ch', fontVariantNumeric: 'tabular-nums' }}
                            >
                                {number}
                            </Typography>
                            <Box sx={{ minWidth: 0, flexGrow: 1 }}>
                                <Typography
                                    component='span'
                                    variant='body2'
                                    sx={{
                                        display: 'block',
                                        fontWeight: 500,
                                        overflowWrap: 'anywhere',
                                    }}
                                >
                                    {item.name}
                                </Typography>

                                {detail && (
                                    <Typography
                                        component='span'
                                        variant='caption'
                                        color='text.secondary'
                                    >
                                        {detail}
                                    </Typography>
                                )}
                            </Box>
                            {mode && (
                                <Typography variant='caption' color='text.secondary'>
                                    {t('manage.modes.' + mode)}
                                </Typography>
                            )}
                            {status !== 'unseen' && (
                                <Typography variant='caption' sx={{ color: colors[status] }}>
                                    {t('courseMap.' + status)}
                                </Typography>
                            )}
                            <ChevronRight fontSize='small' color='action' />
                        </ButtonBase>
                    </Box>
                );
            })}
        </Box>
    );
}

function MapPart({
    study,
    readerHref,
    part,
    name,
    names,
}: IndexProps & {
    part: ContentsPart;
    name: string;
    names: Map<string, StudyItem[]>;
}) {
    const t = useTranslations('study.courseMap');
    const router = useRouter();
    const locale = useLocale();
    const items = useMemo(() => part.groups.flatMap((g) => g.items), [part]);
    const [open, setOpen] = useState(false);
    const [hover, setHover] = useState<number>();
    const [focus, setFocus] = useState<number>();
    const id = useId();
    const first = part.groups[0].first,
        last = first + items.length - 1;

    const labels = useMemo(
        () =>
            items.map((item, i) => {
                const status = statusOf(study, item);
                return {
                    key: item.key,
                    status,
                    href: readerHref(item.key),
                    label: t('cell', {
                        number: first + i,
                        name: item.name,
                        status: t(status === 'unseen' && study.session ? 'unstarted' : status),
                    }),
                };
            }),
        [study, items, readerHref, first, t],
    );
    // Use plain links so modifier clicks work and Next avoids prefetching thousands of chapters.
    const cells = useMemo(
        () =>
            labels.map(({ key, status, href, label }, i) => (
                <a
                    key={key}
                    data-index={i}
                    data-testid='course-map-cell'
                    data-key={key}
                    data-status={status}
                    href={locale === DEFAULT_LOCALE ? href : '/' + locale + href}
                    tabIndex={i === 0 ? 0 : -1}
                    aria-label={label}
                    title={label}
                />
            )),
        [labels, locale],
    );
    const detail = labels[hover ?? focus ?? -1];
    function navigate(event: KeyboardEvent<HTMLDivElement>) {
        const cell = event.target;
        if (!(cell instanceof HTMLAnchorElement)) return;
        const index = Number(cell.dataset.index);
        const columns = Number(
            getComputedStyle(event.currentTarget).getPropertyValue('--map-columns'),
        );
        const next: Record<string, number> = {
            ArrowLeft: index - 1,
            ArrowRight: index + 1,
            ArrowDown: index + columns,
            ArrowUp: index - columns,
            Home: 0,
            End: items.length - 1,
        };
        if (!(event.key in next)) return;
        event.preventDefault();
        event.currentTarget
            .querySelector<HTMLAnchorElement>(
                `[data-index="${Math.max(0, Math.min(next[event.key], items.length - 1))}"]`,
            )
            ?.focus();
    }
    return (
        <Box data-testid='course-map-part' sx={{ px: { xs: 1.25, sm: 2 }, py: 1 }}>
            <ButtonBase
                data-testid='course-map-expand'
                aria-expanded={open}
                aria-controls={open ? id : undefined}
                aria-label={t('expandPart', { name, first, last })}
                onClick={() => setOpen(!open)}
                sx={{
                    width: 1,
                    minHeight: 40,
                    display: 'flex',
                    justifyContent: 'flex-start',
                    gap: 1,
                    textAlign: 'left',
                }}
            >
                <Typography variant='subtitle2' sx={{ fontWeight: 600 }}>
                    {name}
                </Typography>
                <Typography
                    variant='caption'
                    color='text.secondary'
                    noWrap
                    data-testid={detail ? 'course-map-detail' : undefined}
                >
                    {detail?.label ?? t('range', { first, last })}
                </Typography>
                <ExpandMore
                    fontSize='small'
                    color='action'
                    sx={{ ml: 'auto', transform: open ? 'rotate(180deg)' : undefined }}
                />
            </ButtonBase>
            <Box
                role='group'
                aria-description={t('keyboardHelp')}
                aria-label={t('mapLabel', { name })}
                onKeyDown={navigate}
                onClick={(event) => {
                    if (
                        event.defaultPrevented ||
                        event.ctrlKey ||
                        event.metaKey ||
                        event.altKey ||
                        event.shiftKey ||
                        event.button !== 0 ||
                        !(event.target instanceof HTMLAnchorElement)
                    )
                        return;
                    event.preventDefault();
                    router.push(labels[Number(event.target.dataset.index)].href);
                }}
                onPointerOver={(event) => {
                    if (event.pointerType !== 'touch' && event.target instanceof HTMLAnchorElement)
                        setHover(Number(event.target.dataset.index));
                }}
                onPointerLeave={() => setHover(undefined)}
                onFocus={(event) => {
                    if (!(event.target instanceof HTMLAnchorElement)) return;
                    const old =
                        event.currentTarget.querySelector<HTMLAnchorElement>('[tabindex="0"]');
                    if (old) old.tabIndex = -1;
                    event.target.tabIndex = 0;
                    setHover(undefined);
                    setFocus(Number(event.target.dataset.index));
                }}
                onBlur={(event) => {
                    if (!event.currentTarget.contains(event.relatedTarget)) setFocus(undefined);
                }}
                sx={{
                    '--map-columns': { xs: 50, sm: 75 },
                    display: 'grid',
                    gridTemplateColumns: 'repeat(var(--map-columns), minmax(0,1fr))',
                    gap: '2px',
                    '& a': {
                        height: { xs: 6, sm: 8 },
                        borderRadius: '1px',
                        bgcolor: colors.unseen,
                    },
                    '& [data-status="done"]': { bgcolor: colors.done },
                    '& [data-status="saved"]': { bgcolor: colors.saved },
                    '& a:is(:hover,:focus-visible)': {
                        position: 'relative',
                        zIndex: 1,
                        outline: '2px solid',
                        outlineColor: 'text.primary',
                    },
                }}
            >
                {cells}
            </Box>
            {open && (
                <Box id={id} sx={{ pt: 1 }}>
                    <ChapterPages
                        items={items}
                        first={first}
                        study={study}
                        readerHref={readerHref}
                        names={names}
                        courseId={part.courseId}
                    />
                </Box>
            )}
        </Box>
    );
}

function chapterNames(book: StudyBook) {
    const names = new Map<string, StudyItem[]>();
    for (const item of itemsOf(book)) {
        const peers = names.get(item.name);
        if (peers) peers.push(item);
        else names.set(item.name, [item]);
    }
    return names;
}

interface ChapterPageProps extends IndexProps {
    first: number;
    items: StudyItem[];
    courseId?: string;
}

function ChapterPages({
    study,
    readerHref,
    items,
    first,
    names,
    courseId,
}: ChapterPageProps & { names: Map<string, StudyItem[]> }) {
    const t = useTranslations('study.courseMap');
    const [page, setPage] = useState(0);
    const rangeId = useId();
    const offset = page * DETAIL_SIZE;
    return (
        <Box>
            {items.length > DETAIL_SIZE && (
                <FormControl variant='standard' sx={{ mb: 1.25 }}>
                    <InputLabel htmlFor={rangeId}>{t('detailRange')}</InputLabel>
                    <NativeSelect
                        value={page}
                        onChange={(e) => setPage(Number(e.target.value))}
                        inputProps={{ id: rangeId }}
                    >
                        {Array.from({ length: Math.ceil(items.length / DETAIL_SIZE) }, (_, i) => (
                            <option key={i} value={i}>
                                {t('range', {
                                    first: first + i * DETAIL_SIZE,
                                    last: first + Math.min(items.length, (i + 1) * DETAIL_SIZE) - 1,
                                })}
                            </option>
                        ))}
                    </NativeSelect>
                </FormControl>
            )}
            <ChapterList
                study={study}
                readerHref={readerHref}
                items={items.slice(offset, offset + DETAIL_SIZE)}
                first={first + offset}
                names={names}
                defaultMode={study.courses.find((c) => c.id === courseId)?.defaultMode}
            />
        </Box>
    );
}

export function ChapterLegend({ inTask }: { inTask: boolean }) {
    const t = useTranslations('study.courseMap');
    return (
        <Stack
            role='group'
            aria-label={t('legend')}
            direction='row'
            sx={{ gap: 1.75, flexWrap: 'wrap' }}
        >
            {(['done', 'saved', 'unseen'] as const)
                .filter((status) => status !== 'done' || inTask)
                .map((status) => (
                    <Stack key={status} direction='row' sx={{ gap: 0.65, alignItems: 'center' }}>
                        <Box
                            aria-hidden
                            sx={{
                                width: 8,
                                height: 8,
                                bgcolor: colors[status],
                                borderRadius: '2px',
                            }}
                        />
                        <Typography variant='caption' color='text.secondary'>
                            {t(status === 'unseen' && inTask ? 'unstarted' : status)}
                        </Typography>
                    </Stack>
                ))}
        </Stack>
    );
}

export function CourseChapterIndex({ study, readerHref }: IndexProps) {
    const t = useTranslations('study.courseMap');
    const courseTitle = study.courses.length === 1 ? study.courses[0].name : study.book.title;
    const parts = useMemo(() => contentsParts(study.book, courseTitle), [study.book, courseTitle]);
    const names = useMemo(() => chapterNames(study.book), [study.book]);
    const maps =
        parts.length === 1
            ? parts[0].groups.map((group) => ({
                  part: { courseId: parts[0].courseId, groups: [group] },
                  name: group.name || t('collection'),
              }))
            : parts.map((part, index) => ({ part, name: t('part', { number: index + 1 }) }));
    return (
        <Stack
            component='section'
            aria-label={t('heading')}
            data-testid='course-chapter-index'
            spacing={1.5}
            sx={{ minWidth: 0 }}
        >
            <Typography variant='body2' color='text.secondary'>
                {t('mapHelp', { byPart: parts.length > 1 ? 'yes' : 'no' })}
            </Typography>
            {maps.map(({ part, name }) => (
                <Box
                    key={part.groups[0].items[0].key}
                    sx={{ borderTop: 1, borderColor: 'divider' }}
                >
                    <MapPart
                        study={study}
                        readerHref={readerHref}
                        part={part}
                        name={name}
                        names={names}
                    />
                </Box>
            ))}
        </Stack>
    );
}
