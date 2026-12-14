import { MenuBookOutlined, PlayArrowRounded } from '@mui/icons-material';
import { Box, ButtonBase, MenuItem, Select, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { readerModes } from '../book';
import { menuTitles } from '../courseContents';
import type { CourseOutline, ItemId, ItemView, SectionId } from '../courseEditor';
import { introductionText } from '../CourseIntroduction';

function playAs({ plan }: ItemView) {
    if (plan.mode === 'lesson' || plan.mode === 'solve') return plan.side;
}

export function ContentPreview({
    outline,
    activeItem,
    onOpenItem,
}: {
    outline: CourseOutline;
    activeItem?: ItemId;
    onOpenItem?: (id: ItemId) => void;
}) {
    const t = useTranslations('study');
    const sections = useMemo(
        () => outline.sections.filter((section) => section.items.length),
        [outline.sections],
    );
    const first = sections[0];
    const preface = useMemo(
        () =>
            first?.items.length === 1 &&
            first.items[0].plan.mode === 'book' &&
            first.name.startsWith(`${outline.settings.name} | `) &&
            introductionText(first.items[0].pgn),
        [first, outline.settings.name],
    );
    const [choice, setChoice] = useState<{ section: SectionId; activeItem?: ItemId }>();
    if (choice && choice.activeItem !== activeItem) setChoice(undefined);

    const selected =
        sections.find((section) => section.id === choice?.section) ??
        sections.find((section) => section.items.some((item) => item.id === activeItem)) ??
        ((preface && sections[1]) || first);
    if (!selected) return <Typography color='text.secondary'>{t('coursePage.empty')}</Typography>;

    const titles = menuTitles(
        sections.map((section) =>
            section === first && preface
                ? t('courseSettings.about.titles.introduction')
                : section.name || t('manage.contents.unnamedSection'),
        ),
    );
    const items = selected.items.map((item) => ({
        ...item,
        plan: readerModes(item, selected, outline.settings).plan,
    }));
    const start = sections
        .slice(0, sections.indexOf(selected))
        .reduce((count, section) => count + section.items.length, 0);
    const lessons = items.every((item) => item.plan.mode === 'lesson');
    const sides = items.some(playAs);
    const row = {
        display: 'grid',
        gridTemplateColumns: sides ? 'minmax(0, 1fr) 4.5rem' : 'minmax(0, 1fr)',
        gridTemplateAreas: sides ? '"title side" "mode side"' : '"title" "mode"',
        alignItems: 'center',
        columnGap: 1,
        px: 1,
        '@container (min-width: 420px)': {
            gridTemplateColumns: sides ? 'minmax(0, 1fr) 6rem 5rem' : 'minmax(0, 1fr) 6rem',
            gridTemplateAreas: sides ? '"title mode side"' : '"title mode"',
        },
    };

    return (
        <Box sx={{ containerType: 'inline-size', overflowWrap: 'anywhere' }}>
            {sections.length > 1 ? (
                <Select
                    fullWidth
                    size='small'
                    value={selected.id}
                    inputProps={{
                        'aria-label': t('courseContents.sectionNumber', {
                            number: sections.indexOf(selected) + 1,
                            total: sections.length,
                        }),
                    }}
                    onChange={(event) => setChoice({ section: event.target.value, activeItem })}
                    sx={{ fontWeight: 600, '& .MuiSelect-select': { whiteSpace: 'normal' } }}
                >
                    {sections.map((section, index) => (
                        <MenuItem
                            key={section.id}
                            value={section.id}
                            sx={{ whiteSpace: 'normal', overflowWrap: 'anywhere' }}
                        >
                            {index + 1}. {titles[index]}
                        </MenuItem>
                    ))}
                </Select>
            ) : (
                <Typography component='h3' variant='subtitle1' sx={{ fontWeight: 600 }}>
                    1. {titles[0]}
                </Typography>
            )}
            {selected.description && (
                <Typography variant='body2' sx={{ mt: 1.5, whiteSpace: 'pre-line' }}>
                    {selected.description}
                </Typography>
            )}
            <Box sx={{ ...row, mt: 2, mb: 0.75, typography: 'caption', color: 'text.secondary' }}>
                <Typography variant='body2' sx={{ fontWeight: 600, color: 'text.primary' }}>
                    {t(lessons ? 'courseContents.lessons' : 'coursePage.chapters', {
                        count: items.length,
                    })}
                </Typography>
                <Box
                    sx={{ display: 'none', '@container (min-width: 420px)': { display: 'block' } }}
                >
                    {t('manage.mode')}
                </Box>
                {sides && <Box sx={{ gridArea: 'side' }}>{t('courseContents.playAs')}</Box>}
            </Box>
            {items.map((item, index) => {
                const active = item.id === activeItem;
                const side = playAs(item);
                const { mode } = item.plan;
                const Icon =
                    mode === 'read' || mode === 'book' ? MenuBookOutlined : PlayArrowRounded;
                const title = `${start + index + 1}. ${item.title || t('manage.untitledChapter')}`;
                return (
                    <Box
                        key={item.id}
                        component={onOpenItem ? ButtonBase : 'div'}
                        aria-current={active || undefined}
                        aria-label={
                            onOpenItem
                                ? t('courseContents.action', {
                                      action: t('manage.preview'),
                                      chapter: title,
                                  })
                                : undefined
                        }
                        aria-description={[
                            t(`manage.modes.${mode}`),
                            side && t(`manage.sides.${side}`),
                        ]
                            .filter(Boolean)
                            .join(', ')}
                        onClick={onOpenItem && (() => onOpenItem(item.id))}
                        sx={{
                            ...row,
                            width: 1,
                            py: 1,
                            textAlign: 'left',
                            bgcolor: active ? 'action.selected' : undefined,
                            borderRadius: 2,
                            '&:hover': { bgcolor: onOpenItem ? 'action.hover' : undefined },
                            '&:focus-visible': {
                                outline: '2px solid',
                                outlineColor: 'primary.main',
                            },
                        }}
                    >
                        <Stack
                            component='span'
                            direction='row'
                            sx={{ alignItems: 'center', gap: 1 }}
                        >
                            <Icon
                                sx={{
                                    color: active ? 'primary.main' : 'text.secondary',
                                    fontSize: 18,
                                }}
                            />
                            <Typography
                                component='span'
                                variant='body2'
                                sx={{ fontWeight: active ? 650 : 500 }}
                            >
                                {title}
                            </Typography>
                        </Stack>
                        <Typography
                            component='span'
                            variant='caption'
                            color='text.secondary'
                            sx={{
                                gridArea: 'mode',
                                pl: '26px',
                                '@container (min-width: 420px)': { pl: 0 },
                            }}
                        >
                            {t(`manage.modes.${mode}`)}
                        </Typography>
                        {side && (
                            <Stack
                                component='span'
                                direction='row'
                                sx={{
                                    gridArea: 'side',
                                    alignItems: 'center',
                                    gap: 1,
                                    typography: 'caption',
                                    color: 'text.secondary',
                                }}
                            >
                                <Box
                                    component='span'
                                    sx={{
                                        width: 13,
                                        height: 13,
                                        border: 1,
                                        borderRadius: '50%',
                                        bgcolor: `common.${side}`,
                                    }}
                                />
                                {t(`manage.sides.${side}`)}
                            </Stack>
                        )}
                    </Box>
                );
            })}
        </Box>
    );
}
