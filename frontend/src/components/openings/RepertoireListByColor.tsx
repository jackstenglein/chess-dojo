'use client';

import { Link } from '@/components/navigation/Link';
import {
    OpeningColor,
    OpeningRepertoireSummary,
} from '@/database/openings';
import {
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
import { Delete } from '@mui/icons-material';

interface RepertoireListByColorProps {
    color: OpeningColor;
    repertoires: OpeningRepertoireSummary[];
    onToggleActive: (rep: OpeningRepertoireSummary, active: boolean) => void;
    onDelete?: (rep: OpeningRepertoireSummary) => void;
    busyId?: string;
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
                            <Stack direction='row' alignItems='center' spacing={1}>
                                <FormControlLabel
                                    control={
                                        <Switch
                                            size='small'
                                            checked={rep.active}
                                            disabled={busyId === rep.id}
                                            onChange={(_, checked) =>
                                                onToggleActive(rep, checked)
                                            }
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
                        <ListItemButton
                            component={Link}
                            href={`/openings/${rep.owner}/${rep.id}`}
                        >
                            <ListItemText
                                primary={rep.name}
                                secondary={`${rep.moveCount} moves · ${rep.visibility}`}
                            />
                        </ListItemButton>
                    </ListItem>
                ))}
            </List>
        </Stack>
    );
}
