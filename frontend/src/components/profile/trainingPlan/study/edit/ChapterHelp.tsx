import { BlockBoardKeyboardShortcuts } from '@/board/pgn/PgnBoard';
import { Close, InfoOutlined } from '@mui/icons-material';
import { Box, IconButton, Popover, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { Fragment, ReactNode, useId, useState } from 'react';
import type { InheritedMode } from '../book';
import { ITEM_MODES, ItemMode } from '../courseEditor';

/** Place the help button outside the label so a click won't activate the control. */
export function HelpButton({ topic, children }: { topic: string; children: ReactNode }) {
    const t = useTranslations('study.edit.help');
    const [anchor, setAnchor] = useState<HTMLElement | null>(null);
    const titleId = useId();
    const close = () => setAnchor(null);
    return (
        <>
            <IconButton
                size='small'
                color='primary'
                className={BlockBoardKeyboardShortcuts}
                aria-label={t('about', { topic })}
                aria-haspopup='dialog'
                aria-expanded={Boolean(anchor)}
                onClick={(event) => setAnchor(event.currentTarget)}
                sx={{
                    p: 0,
                    width: 26,
                    height: 26,
                    flexShrink: 0,
                    '@media (pointer: coarse)': { width: 44, height: 44 },
                }}
            >
                <InfoOutlined sx={{ fontSize: 17 }} />
            </IconButton>
            <Popover
                open={Boolean(anchor)}
                anchorEl={anchor}
                onClose={close}
                className={BlockBoardKeyboardShortcuts}
                // The board listens for keys on the window.
                onKeyDown={(event) => event.stopPropagation()}
                anchorOrigin={{ vertical: 'bottom', horizontal: 'left' }}
                slotProps={{
                    paper: {
                        role: 'dialog',
                        'aria-labelledby': titleId,
                        className: BlockBoardKeyboardShortcuts,
                        sx: {
                            width: 340,
                            p: 1.5,
                            border: 1,
                            borderColor: 'divider',
                            overflowWrap: 'anywhere',
                        },
                    },
                }}
            >
                <Stack sx={{ gap: 1 }}>
                    <Stack
                        direction='row'
                        sx={{ alignItems: 'center', justifyContent: 'space-between', gap: 1 }}
                    >
                        <Typography id={titleId} variant='subtitle2' color='primary'>
                            {topic}
                        </Typography>
                        <IconButton
                            size='small'
                            className={BlockBoardKeyboardShortcuts}
                            aria-label={t('close')}
                            onClick={close}
                            sx={{
                                m: -0.5,
                                '@media (pointer: coarse)': { width: 44, height: 44 },
                            }}
                        >
                            <Close fontSize='small' />
                        </IconButton>
                    </Stack>
                    {children}
                </Stack>
            </Popover>
        </>
    );
}

function ModeList() {
    const t = useTranslations('study.edit.help.modes');
    const tModes = useTranslations('study.manage.modes');
    return (
        <Box
            component='dl'
            sx={{
                display: 'grid',
                gridTemplateColumns: 'max-content 1fr',
                columnGap: 1,
                rowGap: 0.5,
                m: 0,
                typography: 'body2',
                '& dt': { fontWeight: 600 },
                '& dd': { m: 0 },
            }}
        >
            {ITEM_MODES.map((mode) => (
                <Fragment key={mode}>
                    <dt>{tModes(mode)}</dt>
                    <dd>{t(mode)}</dd>
                </Fragment>
            ))}
        </Box>
    );
}

function Example() {
    const t = useTranslations('study.edit.help');
    const tModes = useTranslations('study.manage.modes');
    return (
        <Typography variant='body2' color='text.secondary'>
            {t('example', { lesson: tModes('lesson'), read: tModes('read') })}
        </Typography>
    );
}

interface ModeHelpProps {
    openingMode: ItemMode;
    /** Source of the inherited opening mode. */
    from: InheritedMode['from'];
}

export function OpensInHelp({ openingMode, from }: ModeHelpProps) {
    const t = useTranslations('study.edit.help');
    const tm = useTranslations('study.manage');
    const mode = tm(`modes.${openingMode}`);
    return (
        <>
            <Typography variant='body2'>{t('opensIn')}</Typography>
            <Example />
            <ModeList />
            <Typography variant='body2'>
                {from === 'section'
                    ? t('sectionMode', { default: tm('modeDefaults.sectionName'), mode })
                    : t('courseMode', { default: tm('modes.inherit'), mode })}
            </Typography>
        </>
    );
}

export function AvailableModesHelp({ openingMode, from }: ModeHelpProps) {
    const t = useTranslations('study.edit');
    const tm = useTranslations('study.manage');
    const mode = tm(`modes.${openingMode}`);
    return (
        <>
            <Typography variant='body2'>{t('help.availableModes', { mode })}</Typography>
            <Example />
            <ModeList />
            <Typography variant='body2'>
                {t('help.changeOpening', { mode, opensIn: t('opensIn') })}
            </Typography>
            <Typography variant='body2'>
                {t('help.courseModes', {
                    default: tm(from === 'section' ? 'modeDefaults.sectionName' : 'modes.inherit'),
                })}
            </Typography>
        </>
    );
}
