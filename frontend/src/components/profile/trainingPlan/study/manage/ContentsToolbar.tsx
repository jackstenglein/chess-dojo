import {
    Add,
    Close,
    ContentCopy,
    CreateNewFolderOutlined,
    DeleteOutlined,
    DriveFileMoveOutlined,
    List,
    Search,
    UnfoldLess,
    UnfoldMore,
    ViewAgendaOutlined,
} from '@mui/icons-material';
import {
    Box,
    Button,
    Divider,
    IconButton,
    InputAdornment,
    Stack,
    TextField,
    ToggleButton,
    ToggleButtonGroup,
    Tooltip,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useEffect, useRef } from 'react';
import type { ContentAction } from './ContentActions';
import { ContentSettings } from './ContentSettings';
import type { ContentsCardProps } from './ContentsCard';

export function ContentsToolbar({
    outline,
    checked,
    onCheck,
    onCopy,
    onAddChapters,
    apply,
    compact,
    setCompact,
    query,
    search,
    folded,
    fold,
    show,
    locked,
}: ContentsCardProps & {
    compact: boolean;
    setCompact: (compact: boolean) => void;
    query: string;
    search: (value: string) => void;
    folded: boolean;
    fold: () => void;
    show: (action: ContentAction) => void;
    locked: boolean;
}) {
    const t = useTranslations('study.manage');
    const input = useRef<HTMLInputElement>(null);
    const collapse = t(folded ? 'contents.expandAll' : 'contents.collapseAll');
    useEffect(() => {
        const focusSearch = (event: KeyboardEvent) => {
            if (
                event.key !== '/' ||
                event.ctrlKey ||
                event.metaKey ||
                event.altKey ||
                !input.current
            )
                return;
            if (input.current.closest('[hidden], [aria-hidden=true]')) return;
            if (
                event.target instanceof Element &&
                event.target.closest(
                    'input, textarea, select, [contenteditable=true], [role=dialog], [role=menu], [role=listbox]',
                )
            )
                return;
            event.preventDefault();
            input.current.focus();
        };
        document.addEventListener('keydown', focusSearch);
        return () => document.removeEventListener('keydown', focusSearch);
    }, []);

    if (checked.length) {
        const section = outline.sections.find((s) => s.items.some((i) => i.id === checked[0]));
        return (
            <Stack
                direction='row'
                data-testid='contents-selection'
                sx={{
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: { xs: 0.65, sm: 1.75 },
                    p: 1,
                    bgcolor: 'color-mix(in srgb, var(--mui-palette-primary-main) 18%, transparent)',
                    borderRadius: 2,
                    border: 1,
                    borderColor: 'divider',
                    '& .MuiButton-root': { textTransform: 'none' },
                }}
            >
                <IconButton
                    size='small'
                    aria-label={t('contents.clearSelection')}
                    onClick={() => onCheck([])}
                >
                    <Close fontSize='small' />
                </IconButton>
                <Typography variant='body2' sx={{ fontWeight: 600 }}>
                    {t('contents.selected', { count: checked.length })}
                </Typography>
                <Divider orientation='vertical' flexItem />
                <ContentSettings target={checked} apply={apply} />
                <Button
                    size='small'
                    disabled={locked || !section}
                    startIcon={<DriveFileMoveOutlined />}
                    onClick={() => {
                        if (section)
                            show({ type: 'moveItems', items: checked, section: section.id });
                    }}
                >
                    {t('contents.moveTo')}
                </Button>
                {onCopy && (
                    <Button
                        size='small'
                        disabled={locked}
                        startIcon={<ContentCopy />}
                        onClick={() => onCopy(checked)}
                    >
                        {t('contents.copy')}
                    </Button>
                )}
                <Button
                    size='small'
                    color='error'
                    disabled={locked}
                    sx={{ ml: 'auto' }}
                    startIcon={<DeleteOutlined />}
                    onClick={() => show({ type: 'deleteItems', items: checked })}
                >
                    {t('contents.delete')}
                </Button>
            </Stack>
        );
    }

    return (
        <Stack
            direction='row'
            sx={{
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: { xs: 0.75, md: 1.25 },
                '& .MuiButton-root, & .MuiToggleButton-root': {
                    textTransform: 'none',
                    borderRadius: 1.5,
                },
            }}
        >
            <TextField
                size='small'
                inputRef={input}
                placeholder={t('contents.search')}
                value={query}
                onChange={(event) => search(event.target.value)}
                sx={{
                    minWidth: 0,
                    flex: '1 1 0',
                    maxWidth: { md: 324 },
                    '& .MuiInputBase-root': {
                        typography: 'body2',
                        height: 40,
                        borderRadius: 1.5,
                        bgcolor: 'background.paper',
                    },
                }}
                slotProps={{
                    htmlInput: { 'aria-label': t('contents.search'), 'aria-keyshortcuts': '/' },
                    input: {
                        startAdornment: (
                            <InputAdornment position='start'>
                                <Search fontSize='small' />
                            </InputAdornment>
                        ),
                        endAdornment: query ? (
                            <IconButton
                                edge='end'
                                aria-label={t('contents.clearSearch')}
                                size='small'
                                onClick={() => {
                                    search('');
                                    input.current?.focus();
                                }}
                            >
                                <Close fontSize='small' />
                            </IconButton>
                        ) : (
                            <Box
                                component='kbd'
                                sx={{
                                    display: { xs: 'none', md: 'block' },
                                    border: 1,
                                    borderColor: 'divider',
                                    borderRadius: 1,
                                    px: 0.75,
                                    color: 'text.secondary',
                                }}
                            >
                                /
                            </Box>
                        ),
                    },
                }}
            />
            <ToggleButtonGroup
                exclusive
                size='small'
                value={compact ? 'compact' : 'sections'}
                color='primary'
                aria-label={t('contents.layout')}
                sx={{ height: 40, bgcolor: 'background.paper', borderRadius: 1.5 }}
            >
                {(['sections', 'compact'] as const).map((value) => (
                    <ToggleButton
                        key={value}
                        value={value}
                        aria-label={t(`contents.${value}`)}
                        onClick={() => setCompact(value === 'compact')}
                        sx={{ gap: 0.75 }}
                    >
                        {value === 'sections' ? (
                            <ViewAgendaOutlined fontSize='small' />
                        ) : (
                            <List fontSize='small' />
                        )}
                        <Box
                            component='span'
                            sx={{
                                display: 'none',
                                '@container (min-width: 1030px)': { display: 'inline' },
                            }}
                        >
                            {t(`contents.${value}`)}
                        </Box>
                    </ToggleButton>
                ))}
            </ToggleButtonGroup>
            <Box sx={{ display: { xs: 'none', md: 'block' }, flexGrow: 1 }} />
            <Tooltip title={collapse}>
                <span>
                    <Button
                        disabled={!!query.trim() || !outline.sections.length}
                        color='inherit'
                        aria-label={collapse}
                        onClick={fold}
                        sx={{
                            color: 'text.secondary',
                            minWidth: 0,
                            px: { xs: 0.5, md: 1 },
                            gap: 0.5,
                        }}
                    >
                        {folded ? <UnfoldMore fontSize='small' /> : <UnfoldLess fontSize='small' />}
                        <Box
                            component='span'
                            sx={{
                                display: 'none',
                                '@container (min-width: 900px)': { display: 'inline' },
                            }}
                        >
                            {collapse}
                        </Box>
                    </Button>
                </span>
            </Tooltip>
            <Divider
                orientation='vertical'
                flexItem
                sx={{ display: { xs: 'none', md: 'block' }, my: 1 }}
            />
            <Stack
                direction='row'
                sx={{
                    gap: 1,
                    width: { xs: 1, sm: 'auto' },
                    '& .MuiButton-root': { flexGrow: 1, px: { xs: 1, md: 1.75 }, minHeight: 39 },
                }}
            >
                <Button
                    variant='outlined'
                    startIcon={<CreateNewFolderOutlined />}
                    onClick={() =>
                        show({
                            type: 'addSection',
                            name: t('sectionNumber', { number: outline.sections.length + 1 }),
                        })
                    }
                >
                    {t('contents.addSection')}
                </Button>
                <Button variant='contained' startIcon={<Add />} onClick={() => onAddChapters()}>
                    {t('contents.addChapters')}
                </Button>
            </Stack>
        </Stack>
    );
}
