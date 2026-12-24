import {
    ArrowForward,
    AssignmentOutlined,
    Check,
    ExpandLess,
    ExpandMore,
    FlagOutlined,
} from '@mui/icons-material';
import { Box, Button, ButtonBase, Card, LinearProgress, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import type { StudyItem } from './book';
import type { Milestone, MilestoneModel } from './milestoneModel';

export function MilestoneStrip(props: { model: MilestoneModel } | { count: number }) {
    const t = useTranslations('study.milestones');
    const model = 'model' in props ? props.model : undefined;
    const { completed, current, milestones = [] } = model ?? {};
    const total = 'count' in props ? props.count : milestones.length;
    return (
        <Stack spacing={1} data-testid='milestone-strip'>
            <Stack direction='row' sx={{ alignItems: 'center', gap: 1 }}>
                <FlagOutlined color='primary' sx={{ fontSize: 18 }} />
                <Typography variant='subtitle2' sx={{ flex: 1 }}>
                    {completed === undefined
                        ? t('total', { count: total })
                        : t('count', { done: completed, total })}
                </Typography>
            </Stack>
            {completed !== undefined &&
                (total > 50 ? (
                    <LinearProgress
                        aria-label={t('count', { done: completed, total })}
                        variant='determinate'
                        value={(100 * completed) / total}
                        color='success'
                        sx={{ height: 6, borderRadius: 1 }}
                    />
                ) : (
                    <Box aria-hidden sx={{ display: 'flex', gap: 0.375, height: 6 }}>
                        {milestones.map((m, i) => (
                            <Box
                                key={m.id}
                                sx={{
                                    flex: 1,
                                    minWidth: 0,
                                    borderRadius: 1,
                                    bgcolor: !m.next
                                        ? 'success.main'
                                        : i === current
                                          ? 'primary.main'
                                          : 'action.selected',
                                }}
                            />
                        ))}
                    </Box>
                ))}
        </Stack>
    );
}

interface MilestoneRowProps {
    milestone: Milestone;
    number: number;
    status?: 'current' | 'complete' | 'upcoming';
    expanded: boolean;
    last: boolean;
    onExpand: () => void;
    onOpen: (item: StudyItem) => void;
}

function MilestoneRow({
    milestone,
    number,
    status,
    expanded,
    last,
    onExpand,
    onOpen,
}: MilestoneRowProps) {
    const t = useTranslations('study.milestones');
    const complete = status === 'complete';
    const current = status === 'current';
    const labelColor = complete ? 'success.main' : current ? 'primary.main' : 'text.secondary';
    const { title, mode, description, tasks, items, next, done } = milestone;
    return (
        <Stack direction='row' sx={{ gap: 1.25 }}>
            <Stack aria-hidden sx={{ alignItems: 'center', flexShrink: 0, pt: 0.5, width: 26 }}>
                <Box
                    sx={{
                        width: 26,
                        height: 26,
                        borderRadius: '50%',
                        display: 'grid',
                        placeItems: 'center',
                        bgcolor: complete
                            ? 'success.main'
                            : current
                              ? 'primary.main'
                              : 'action.selected',
                        color: complete
                            ? 'success.contrastText'
                            : current
                              ? 'primary.contrastText'
                              : 'text.secondary',
                    }}
                >
                    {complete ? (
                        <Check sx={{ fontSize: 17 }} />
                    ) : (
                        <Typography variant='caption' sx={{ fontWeight: 600 }}>
                            {number}
                        </Typography>
                    )}
                </Box>
                {!last && (
                    <Box
                        sx={{
                            flex: 1,
                            minHeight: 12,
                            width: 2,
                            bgcolor: complete ? 'success.main' : 'divider',
                        }}
                    />
                )}
            </Stack>
            <Box sx={{ pb: 1.5, minWidth: 0, flex: 1, overflowWrap: 'anywhere' }}>
                {expanded ? (
                    <Card
                        variant='outlined'
                        sx={{ p: 1.5, borderColor: current ? 'primary.main' : 'divider' }}
                    >
                        {status && (
                            <Typography
                                variant='overline'
                                sx={{ color: labelColor, lineHeight: 1.5 }}
                            >
                                {t(status)}
                            </Typography>
                        )}
                        <Typography
                            variant='subtitle1'
                            component='h3'
                            sx={{ fontWeight: 600, lineHeight: 1.35 }}
                        >
                            {title}
                        </Typography>
                        {mode === 'section' && done !== undefined && (
                            <Typography variant='caption' color='text.secondary'>
                                {t('chapterProgress', { done, total: items.length })}
                            </Typography>
                        )}
                        {description && (
                            <Typography variant='body2' sx={{ mt: 1, whiteSpace: 'pre-line' }}>
                                {description}
                            </Typography>
                        )}
                        {tasks && (
                            <Stack
                                direction='row'
                                sx={{ gap: 0.75, mt: 1, color: 'text.secondary' }}
                            >
                                <AssignmentOutlined
                                    titleAccess={t('task')}
                                    sx={{ fontSize: 16, mt: 0.25 }}
                                />
                                <Typography
                                    variant='body2'
                                    sx={{ whiteSpace: 'pre-line', minWidth: 0 }}
                                >
                                    {tasks}
                                </Typography>
                            </Stack>
                        )}
                        {mode === 'section' && next && (
                            <Typography variant='body2' sx={{ mt: 1.5 }}>
                                <Typography
                                    component='span'
                                    variant='caption'
                                    color='text.secondary'
                                    sx={{ display: 'block' }}
                                >
                                    {t('nextChapter')}
                                </Typography>
                                {next.name}
                            </Typography>
                        )}
                        <Button
                            data-testid={current ? 'milestone-next' : undefined}
                            variant='contained'
                            size='small'
                            endIcon={<ArrowForward />}
                            sx={{ mt: 1.5 }}
                            onClick={() => onOpen(next ?? items[0])}
                        >
                            {t(current ? 'continue' : complete ? 'reviewChapter' : 'openChapter')}
                        </Button>
                    </Card>
                ) : (
                    <ButtonBase
                        onClick={onExpand}
                        aria-expanded={false}
                        sx={{
                            width: '100%',
                            justifyContent: 'flex-start',
                            textAlign: 'left',
                            borderRadius: 1,
                            py: 0.5,
                        }}
                    >
                        <Box sx={{ minWidth: 0 }}>
                            <Typography variant='body2' sx={{ fontWeight: 500 }}>
                                {title}
                            </Typography>
                            {status && (
                                <Typography variant='caption' color={labelColor}>
                                    {t(status)}
                                </Typography>
                            )}
                        </Box>
                    </ButtonBase>
                )}
            </Box>
        </Stack>
    );
}

export function MilestonePath({
    model,
    currentItem,
    onOpen,
}: {
    model: MilestoneModel;
    currentItem: StudyItem;
    onOpen: (item: StudyItem) => void;
}) {
    const t = useTranslations('study.milestones');
    const [selected, setSelected] = useState<string>();
    const [past, setPast] = useState(false);
    const [future, setFuture] = useState(false);
    const { milestones, current } = model;
    const openItem = milestones.findIndex((m) =>
        m.items.some((item) => item.key === currentItem.key),
    );
    const active = current >= 0 ? current : Math.max(0, openItem);
    const first = Math.max(0, active - 1);
    const end = Math.min(milestones.length, active + 3);
    const start = past ? 0 : first;
    const visible = milestones.slice(start, future ? undefined : end);
    return (
        <Stack spacing={1.75} data-testid='milestone-path'>
            <MilestoneStrip model={model} />
            <Box>
                {first > 0 && (
                    <Button
                        size='small'
                        onClick={() => setPast(!past)}
                        aria-expanded={past}
                        startIcon={past ? <ExpandLess /> : <ExpandMore />}
                    >
                        {t('earlier', { count: first })}
                    </Button>
                )}
                {visible.map((m, offset) => {
                    const index = start + offset;
                    return (
                        <MilestoneRow
                            key={m.id}
                            milestone={m}
                            number={index + 1}
                            status={
                                m.done === undefined
                                    ? undefined
                                    : !m.next
                                      ? 'complete'
                                      : index === current
                                        ? 'current'
                                        : 'upcoming'
                            }
                            expanded={(selected ?? milestones[active].id) === m.id}
                            last={index === milestones.length - 1}
                            onExpand={() => setSelected(m.id)}
                            onOpen={onOpen}
                        />
                    );
                })}
                {end < milestones.length && (
                    <Button
                        size='small'
                        aria-expanded={future}
                        onClick={() => setFuture(!future)}
                        startIcon={future ? <ExpandLess /> : <ExpandMore />}
                    >
                        {t('later', { count: milestones.length - end })}
                    </Button>
                )}
            </Box>
        </Stack>
    );
}
