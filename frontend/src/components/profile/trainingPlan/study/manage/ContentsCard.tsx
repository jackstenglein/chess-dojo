import {
    Add,
    ChevronRight,
    DragIndicator,
    ExpandMore,
    FolderOutlined,
    LockOutlined,
    MoreHoriz,
    UploadFile,
} from '@mui/icons-material';
import {
    Box,
    Button,
    ButtonBase,
    Checkbox,
    IconButton,
    Paper,
    Stack,
    Tooltip,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { DragEvent, useRef, useState } from 'react';
import {
    CourseEditor,
    CourseOutline,
    ItemId,
    ItemView,
    SectionId,
    SectionView,
} from '../courseEditor';
import { ContentAction, ContentActions } from './ContentActions';
import { ContentSettings } from './ContentSettings';
import { ContentsToolbar } from './ContentsToolbar';

export interface ContentsCardProps {
    outline: CourseOutline;
    current?: ItemId;
    onSelectItem: (item: ItemId) => void;
    onFocusItem?: (item: ItemId) => void;
    checked: ItemId[];
    onCheck: (items: ItemId[]) => void;
    onAddChapters: (section?: SectionId) => void;
    onCopy?: (items: ItemId[]) => void;
    onCopySection?: (section: SectionId) => void;
    apply: CourseEditor['apply'];
}

type Drag = { section: SectionId } | { items: ItemId[] };

const selectionColor = 'color-mix(in srgb, var(--mui-palette-primary-main) 15%, transparent)';

const row = {
    display: 'grid',
    gridTemplateColumns: {
        xs: '34px 18px 26px minmax(0, 1fr) minmax(0, 0.72fr) 34px',
        sm: '40px 24px minmax(38px, 7%) minmax(0, 1fr) minmax(150px, 17.5%) minmax(120px, 14%) 44px',
    },
    alignItems: 'center',
    px: { xs: 0.25, sm: 0.75 },
    '& [role=cell], & [role=columnheader]': { minWidth: 0 },
    '&:focus-within': { position: 'relative' },
};

export function ContentsCard(props: ContentsCardProps) {
    const { outline, checked, onCheck, onSelectItem, onAddChapters, apply } = props;
    const t = useTranslations('study.manage');
    const [compact, setCompact] = useState(false);
    const [query, setQuery] = useState('');
    const [collapsed, setCollapsed] = useState<SectionId[]>([]);
    const [filteredClosed, setFilteredClosed] = useState<SectionId[]>([]);
    const [action, show] = useState<ContentAction>();
    const drag = useRef<Drag | null>(null);
    const needle = query.trim().toLocaleLowerCase();
    const search = (value: string) => {
        setQuery(value);
        setFilteredClosed([]);
    };
    const closed = needle ? filteredClosed : collapsed;
    const folded = outline.sections.every((s) => closed.includes(s.id));
    const selected = new Set(checked);
    const locked = outline.sections.some(
        (s) => s.locked && s.items.some((i) => selected.has(i.id)),
    );
    const matches = (s: string) => s.toLocaleLowerCase().includes(needle);
    let number = 0;
    const sections = outline.sections
        .map((section) => {
            const name = section.name || t('contents.unnamedSection');
            const all = !needle || matches(name);
            const chapters = section.items
                .map((item) => ({ item, number: ++number }))
                .filter(
                    ({ item }) =>
                        all ||
                        matches(item.title) ||
                        matches(t(`modes.${item.settings.mode}`)) ||
                        matches(t(`sides.${item.settings.side}`)),
                );
            return { section, name, chapters, all };
        })
        .filter(({ all, chapters }) => all || chapters.length);

    const visible = sections.flatMap((s) => s.chapters.map(({ item }) => item.id));
    const reveal = (id: SectionId) => {
        setCollapsed(collapsed.filter((s) => s !== id));
        search('');
        requestAnimationFrame(() =>
            document.getElementById(`course-section-${id}`)?.scrollIntoView?.({ block: 'nearest' }),
        );
    };

    function check(ids: ItemId[], label: string) {
        const all = ids.length > 0 && ids.every((id) => selected.has(id));
        const some = !all && ids.some((id) => selected.has(id));
        return (
            <Checkbox
                size='small'
                sx={{ p: 0.75 }}
                checked={all}
                indeterminate={some}
                disabled={!ids.length}
                slotProps={{ input: { 'aria-label': label, 'aria-checked': some ? 'mixed' : all } }}
                onChange={() => {
                    const next = new Set(checked);
                    for (const id of ids) {
                        if (all) next.delete(id);
                        else next.add(id);
                    }
                    onCheck([...next]);
                }}
            />
        );
    }

    function handle(source: Drag, disabled = false) {
        return (
            <Box
                role='cell'
                sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
                {!disabled && (
                    <Box
                        component='span'
                        draggable
                        title={t('contents.drag')}
                        onDragStart={(event) => {
                            drag.current = source;
                            if (event.dataTransfer) {
                                event.dataTransfer.effectAllowed = 'move';
                                event.dataTransfer.setData('text/plain', event.currentTarget.title);
                                const row = event.currentTarget.closest('[role=row]');
                                if (row && event.dataTransfer.setDragImage)
                                    event.dataTransfer.setDragImage(row, 40, 16);
                            }
                        }}
                        onDragEnd={() => {
                            drag.current = null;
                        }}
                        sx={{
                            display: 'inline-flex',
                            py: 0.75,
                            cursor: 'grab',
                            color: 'text.disabled',
                            '&:hover': { color: 'text.primary' },
                        }}
                    >
                        <DragIndicator sx={{ fontSize: 17, pointerEvents: 'none' }} />
                    </Box>
                )}
            </Box>
        );
    }

    function dropTarget(section: SectionView, item?: ItemView) {
        const target = (event: DragEvent<HTMLElement>, drop: boolean) => {
            const source = drag.current;
            if (!source) return;
            const movingSection = 'section' in source;
            if (
                movingSection
                    ? source.section === section.id
                    : section.locked || (item && source.items.includes(item.id))
            )
                return;
            event.preventDefault();
            const element = event.currentTarget;
            const bounds = (
                movingSection ? (element.closest('[role=rowgroup]') ?? element) : element
            ).getBoundingClientRect();
            const after = event.clientY > bounds.top + bounds.height / 2;
            if (!drop) {
                element.dataset.drop =
                    !item && !movingSection ? 'inside' : after ? 'after' : 'before';
                return;
            }
            delete element.dataset.drop;
            drag.current = null;
            if (movingSection) {
                const index = outline.sections.indexOf(section);
                const before = outline.sections[index + Number(after)]?.id;
                if (before !== source.section)
                    apply({ type: 'moveSection', section: source.section, before });
            } else {
                const before =
                    item && section.items[section.items.indexOf(item) + Number(after)]?.id;
                if (
                    apply({
                        type: 'moveItems',
                        items: source.items,
                        to: { section: section.id, before },
                    }).ok
                ) {
                    setCollapsed(collapsed.filter((id) => id !== section.id));
                    setFilteredClosed(filteredClosed.filter((id) => id !== section.id));
                }
            }
        };
        return {
            onDragOver: (event: DragEvent<HTMLElement>) => target(event, false),
            onDrop: (event: DragEvent<HTMLElement>) => target(event, true),
            onDragLeave: (event: DragEvent<HTMLElement>) => {
                delete event.currentTarget.dataset.drop;
            },
        };
    }

    function menu(section: SectionView, label: string, item?: ItemView) {
        return (
            <Box role='cell' sx={{ gridColumn: '-2 / -1', gridRow: 1, justifySelf: 'center' }}>
                <IconButton
                    size='small'
                    aria-label={label}
                    aria-haspopup='menu'
                    onClick={(event) =>
                        show({ type: 'menu', section, item, anchor: event.currentTarget })
                    }
                >
                    <MoreHoriz fontSize='small' />
                </IconButton>
            </Box>
        );
    }

    return (
        <Box
            onKeyDown={(event) => {
                if (event.key === 'Escape' && !event.defaultPrevented && !action) {
                    if (checked.length) onCheck([]);
                    else search('');
                }
            }}
        >
            <Box
                sx={{
                    position: 'sticky',
                    containerType: 'inline-size',
                    top: 'var(--manage-tools-top, calc(var(--navbar-height, 64px) + 56px))',
                    zIndex: 2,
                    bgcolor: 'background.default',
                    pt: { xs: 1.5, md: 2.5 },
                    pb: 1.25,
                    '@media (max-height: 500px)': { position: 'static' },
                }}
            >
                <ContentsToolbar
                    {...props}
                    compact={compact}
                    setCompact={setCompact}
                    query={query}
                    search={search}
                    locked={locked}
                    show={show}
                    folded={folded}
                    fold={() => setCollapsed(folded ? [] : outline.sections.map((s) => s.id))}
                />
            </Box>
            {outline.sections.length === 0 ? (
                <Stack
                    data-testid='contents-empty'
                    sx={{
                        alignItems: 'center',
                        p: 4,
                        gap: 1.5,
                        border: 1,
                        borderStyle: 'dashed',
                        borderColor: 'divider',
                        borderRadius: 2,
                        color: 'text.secondary',
                    }}
                >
                    <UploadFile />
                    <Typography variant='body2'>{t('contents.empty')}</Typography>
                </Stack>
            ) : (
                <Box
                    role='table'
                    aria-label={t('contents.title')}
                    sx={{
                        '& [data-drop=before]': {
                            borderTopColor: 'primary.main',
                            boxShadow: 'inset 0 2px var(--mui-palette-primary-main)',
                        },
                        '& [data-drop=after]': {
                            boxShadow: 'inset 0 -2px var(--mui-palette-primary-main)',
                        },
                        '& [data-drop=inside]': {
                            bgcolor: selectionColor,
                            outline: '2px solid',
                            outlineColor: 'primary.main',
                            outlineOffset: -2,
                        },
                        '& button:focus-visible': {
                            outline: '2px solid',
                            outlineColor: 'primary.main',
                            outlineOffset: -2,
                        },
                        '& [role=rowgroup], & [role=row]': {
                            scrollMarginTop: 'calc(var(--manage-tools-top, 120px) + 120px)',
                        },
                    }}
                >
                    <Box
                        role='row'
                        sx={{ ...row, color: 'text.secondary', typography: 'body2', minHeight: 40 }}
                    >
                        <Box role='columnheader'>{check(visible, t('contents.selectAll'))}</Box>
                        <Box role='columnheader' sx={{ display: { xs: 'none', sm: 'block' } }} />
                        <Box
                            role='columnheader'
                            sx={{ textAlign: 'center', display: { xs: 'none', sm: 'block' } }}
                        >
                            #
                        </Box>
                        <Box role='columnheader' sx={{ gridColumn: { xs: '2 / -1', sm: 'auto' } }}>
                            {needle ? (
                                t('contents.matches', { count: visible.length })
                            ) : (
                                <>
                                    <Box
                                        component='span'
                                        sx={{ display: { xs: 'inline', sm: 'none' } }}
                                    >
                                        {t('contents.selectAllShort')}
                                    </Box>
                                    <Box
                                        component='span'
                                        sx={{ display: { xs: 'none', sm: 'inline' } }}
                                    >
                                        {t('contents.chapter')}
                                    </Box>
                                </>
                            )}
                        </Box>
                        <Box
                            role='columnheader'
                            sx={{ pl: 0.75, display: { xs: 'none', sm: 'block' } }}
                        >
                            {t('mode')}
                        </Box>
                        <Box
                            role='columnheader'
                            sx={{ pl: 0.75, display: { xs: 'none', sm: 'block' } }}
                        >
                            {t('side')}
                        </Box>
                        <Box role='columnheader' sx={{ display: { xs: 'none', sm: 'block' } }} />
                    </Box>
                    {sections.map(({ section, name, chapters }) => {
                        const open = !closed.includes(section.id);
                        const toggle = needle ? setFilteredClosed : setCollapsed;
                        return (
                            <Paper
                                key={section.id}
                                role='rowgroup'
                                variant='outlined'
                                id={`course-section-${section.id}`}
                                sx={{
                                    overflow: 'hidden',
                                    borderRadius: compact ? 0 : 2.5,
                                    mb: compact ? 0 : 1.75,
                                    border: compact ? 0 : undefined,
                                    bgcolor: 'background.paper',
                                    backgroundImage:
                                        'linear-gradient(var(--mui-palette-action-hover), var(--mui-palette-action-hover))',
                                }}
                            >
                                <Box
                                    role='row'
                                    {...dropTarget(section)}
                                    sx={{
                                        ...row,
                                        minHeight: compact ? 38 : { xs: 45, sm: 52 },
                                        bgcolor: 'action.hover',
                                        '& .addHere': { opacity: 0 },
                                        '&:hover .addHere, &:focus-within .addHere': { opacity: 1 },
                                    }}
                                >
                                    <Box role='cell'>
                                        {check(
                                            chapters.map((c) => c.item.id),
                                            t('contents.selectSection', { name }),
                                        )}
                                    </Box>
                                    {handle({ section: section.id })}
                                    <Stack
                                        direction='row'
                                        role='cell'
                                        aria-colspan={4}
                                        sx={{ gridColumn: '3 / -2', gap: 1, alignItems: 'center' }}
                                    >
                                        <ButtonBase
                                            aria-expanded={open}
                                            aria-label={t(
                                                open ? 'contents.collapse' : 'contents.expand',
                                                { name },
                                            )}
                                            title={name}
                                            onClick={() =>
                                                toggle(
                                                    open
                                                        ? [...closed, section.id]
                                                        : closed.filter((id) => id !== section.id),
                                                )
                                            }
                                            sx={{
                                                minWidth: 0,
                                                gap: { xs: 0.5, sm: 1.25 },
                                                py: 0.75,
                                                borderRadius: 1,
                                            }}
                                        >
                                            {open ? (
                                                <ExpandMore fontSize='small' color='action' />
                                            ) : (
                                                <ChevronRight fontSize='small' color='action' />
                                            )}
                                            <FolderOutlined
                                                color='primary'
                                                sx={{
                                                    fontSize: 19,
                                                    display: { xs: 'none', sm: 'block' },
                                                }}
                                            />
                                            <Typography
                                                variant='body2'
                                                component='span'
                                                noWrap
                                                sx={{
                                                    fontWeight: 600,
                                                    fontSize: { xs: 14, sm: compact ? 14 : 16 },
                                                }}
                                            >
                                                {name}
                                            </Typography>
                                            <Typography
                                                variant='body2'
                                                component='span'
                                                noWrap
                                                color='text.secondary'
                                                sx={{
                                                    flexShrink: 0,
                                                    display: { xs: 'none', sm: 'block' },
                                                    fontSize: 13,
                                                }}
                                            >
                                                {t('contents.count', { count: chapters.length })}
                                            </Typography>
                                        </ButtonBase>
                                        {section.locked ? (
                                            <Tooltip title={t('contents.lockedWhy')}>
                                                <Stack
                                                    direction='row'
                                                    data-testid='section-locked'
                                                    sx={{ alignItems: 'center', gap: 0.5 }}
                                                >
                                                    <LockOutlined fontSize='small' color='action' />
                                                    <Typography
                                                        variant='caption'
                                                        sx={{ color: 'text.secondary' }}
                                                    >
                                                        {t('contents.locked')}
                                                    </Typography>
                                                </Stack>
                                            </Tooltip>
                                        ) : (
                                            <IconButton
                                                className='addHere'
                                                size='small'
                                                aria-label={t('contents.addHere', { name })}
                                                onClick={() => onAddChapters(section.id)}
                                                sx={{ display: { xs: 'none', sm: 'inline-flex' } }}
                                            >
                                                <Add fontSize='small' />
                                            </IconButton>
                                        )}
                                    </Stack>
                                    {menu(section, t('contents.sectionActions', { name }))}
                                </Box>
                                {open &&
                                    chapters.map(({ item, number }) => {
                                        const chosen = selected.has(item.id);
                                        return (
                                            <Box
                                                key={item.id}
                                                role='row'
                                                onFocus={() => props.onFocusItem?.(item.id)}
                                                {...dropTarget(section, item)}
                                                sx={{
                                                    ...row,
                                                    borderTop: 1,
                                                    borderColor: 'divider',
                                                    minHeight: compact ? 37 : 49,
                                                    py: { xs: compact ? 0 : 0.6, sm: 0 },
                                                    bgcolor: chosen ? selectionColor : undefined,
                                                    '&:hover': {
                                                        bgcolor: chosen
                                                            ? selectionColor
                                                            : 'action.hover',
                                                    },
                                                }}
                                            >
                                                <Box role='cell'>
                                                    {check(
                                                        [item.id],
                                                        t('contents.selectChapter', {
                                                            name: item.title,
                                                        }),
                                                    )}
                                                </Box>
                                                {handle(
                                                    { items: chosen ? checked : [item.id] },
                                                    section.locked || (chosen && locked),
                                                )}
                                                <Box
                                                    role='cell'
                                                    sx={{
                                                        textAlign: 'center',
                                                        typography: 'caption',
                                                        color: 'text.secondary',
                                                    }}
                                                >
                                                    {number}
                                                </Box>
                                                <Box
                                                    role='cell'
                                                    sx={{
                                                        gridColumn: { xs: '4 / -2', sm: 'auto' },
                                                    }}
                                                >
                                                    <ButtonBase
                                                        onClick={() => onSelectItem(item.id)}
                                                        sx={{
                                                            justifyContent: 'start',
                                                            textAlign: 'left',
                                                            width: 1,
                                                            overflowWrap: 'anywhere',
                                                            typography: 'body2',
                                                            fontSize: {
                                                                xs: 14,
                                                                sm: compact ? 14 : 15,
                                                            },
                                                            fontWeight: 500,
                                                            pr: 1,
                                                            py: 0.75,
                                                            '&:hover': {
                                                                color: 'primary.main',
                                                                textDecoration: 'underline',
                                                                textUnderlineOffset: 3,
                                                            },
                                                        }}
                                                    >
                                                        {item.title}
                                                    </ButtonBase>
                                                </Box>
                                                <ContentSettings
                                                    target={item.id}
                                                    mode={item.settings.mode}
                                                    side={item.settings.side}
                                                    apply={apply}
                                                />
                                                {menu(
                                                    section,
                                                    t('contents.chapterActions', { number }),
                                                    item,
                                                )}
                                            </Box>
                                        );
                                    })}
                                {open && !chapters.length && !section.locked && (
                                    <Box role='row'>
                                        <Box role='cell' aria-colspan={7} sx={{ pl: 5, py: 1 }}>
                                            <Button
                                                size='small'
                                                startIcon={<Add />}
                                                onClick={() => onAddChapters(section.id)}
                                            >
                                                {t('contents.addChapter')}
                                            </Button>
                                        </Box>
                                    </Box>
                                )}
                            </Paper>
                        );
                    })}
                </Box>
            )}
            {needle && !sections.length && (
                <Stack sx={{ py: 4, alignItems: 'center', gap: 1 }}>
                    <Typography color='text.secondary'>{t('contents.noMatches')}</Typography>
                    <Button onClick={() => search('')}>{t('contents.clearSearch')}</Button>
                </Stack>
            )}
            {action && <ContentActions {...props} action={action} show={show} onMoved={reveal} />}
        </Box>
    );
}
