'use client';

import { Link } from '@/components/navigation/Link';
import { COVERAGE_X_PERCENT, OpeningColor, OpeningRepertoireSummary } from '@/database/openings';
import { Delete } from '@mui/icons-material';
import {
    Chip,
    FormControlLabel,
    IconButton,
    List,
    ListItem,
    ListItemButton,
    ListItemText,
    Stack,
    Switch,
    Typography,
} from '@mui/material';

interface RepertoireListByColorProps {
    color: OpeningColor;
    repertoires: OpeningRepertoireSummary[];
    onToggleActive: (rep: OpeningRepertoireSummary, active: boolean) => void;
    onDelete?: (rep: OpeningRepertoireSummary) => void;
    busyId?: string;
}

function coverageSecondary(rep: OpeningRepertoireSummary): string {
    const xPercent = rep.coverage?.xPercent ?? COVERAGE_X_PERCENT;
    const target = `Targets moves in ≥${xPercent}% of games`;
    const summary = rep.coverageSummary;
    if (!summary) {
        return `${rep.moveCount} moves · ${rep.visibility} · ${target} · Coverage not computed yet`;
    }
    const stale = summary.moveCount !== rep.moveCount || summary.xPercent !== xPercent;
    const covered = stale
        ? `Coverage ${formatPercent(summary.completionPercent)}% (stale — open to refresh)`
        : `Coverage ${formatPercent(summary.completionPercent)}%`;
    return `${rep.moveCount} moves · ${rep.visibility} · ${target} · ${covered}`;
}

function formatPercent(value: number): string {
    return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

/**
 * Lists repertoires for one color with active toggles and links to the editor.
 */
export default function RepertoireListByColor({
    color,
    repertoires,
    onToggleActive,
    onDelete,
    busyId,
}: RepertoireListByColorProps) {
    const title = color === 'white' ? 'White' : 'Black';

    if (repertoires.length === 0) {
        return (
            <Stack spacing={1}>
                <Typography variant='h6'>{title}</Typography>
                <Typography color='text.secondary'>No repertoires yet.</Typography>
            </Stack>
        );
    }

    return (
        <Stack spacing={1}>
            <Typography variant='h6'>{title}</Typography>
            <List dense disablePadding>
                {repertoires.map((rep) => (
                    <ListItem
                        key={`${rep.owner}/${rep.id}`}
                        secondaryAction={
                            <Stack direction='row' spacing={1} sx={{ alignItems: 'center' }}>
                                <FormControlLabel
                                    control={
                                        <Switch
                                            size='small'
                                            checked={rep.active}
                                            disabled={busyId === rep.id}
                                            onChange={(_, checked) => onToggleActive(rep, checked)}
                                        />
                                    }
                                    label='Active'
                                    labelPlacement='start'
                                    sx={{ mr: 1 }}
                                />
                                {onDelete && (
                                    <IconButton
                                        edge='end'
                                        aria-label='Delete repertoire'
                                        disabled={busyId === rep.id}
                                        onClick={() => onDelete(rep)}
                                    >
                                        <Delete fontSize='small' />
                                    </IconButton>
                                )}
                            </Stack>
                        }
                        disablePadding
                        sx={{ pr: onDelete ? 22 : 16 }}
                    >
                        <ListItemButton component={Link} href={`/openings/${rep.owner}/${rep.id}`}>
                            <ListItemText
                                primary={
                                    <Stack
                                        direction='row'
                                        spacing={1}
                                        sx={{ alignItems: 'center' }}
                                    >
                                        <span>{rep.name}</span>
                                        {rep.trainingPlan && (
                                            <Chip
                                                label='Training plan'
                                                size='small'
                                                variant='outlined'
                                            />
                                        )}
                                    </Stack>
                                }
                                secondary={coverageSecondary(rep)}
                            />
                        </ListItemButton>
                    </ListItem>
                ))}
            </List>
        </Stack>
    );
}
