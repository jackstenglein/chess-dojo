import { Link } from '@/components/navigation/Link';
import { Chip, Stack } from '@mui/material';
import { TaskView, viewHref } from './taskView';

/** Whose tasks to show, and the tags to narrow those of everyone down with. */
export function TaskFilter({
    view,
    tags,
    username,
}: {
    view: TaskView;
    tags: string[];
    username: string;
}) {
    const isMine = view.kind === 'person';
    const chips: { label: string; to: TaskView; selected: boolean }[] = [
        { label: 'Mine', to: { kind: 'person', id: username }, selected: isMine },
        { label: 'Everyone', to: { kind: 'all' }, selected: view.kind === 'all' },
        ...(isMine ? [] : tags).map((tag) => ({
            label: `#${tag}`,
            to: { kind: 'tag' as const, id: tag },
            selected: view.kind === 'tag' && view.id === tag,
        })),
    ];
    return (
        <Stack
            direction='row'
            sx={{
                gap: 1,
                mx: -2,
                px: 2,
                mb: 3,
                overflowX: 'auto',
                scrollbarWidth: 'none',
                '&::-webkit-scrollbar': { display: 'none' },
            }}
        >
            {chips.map(({ label, to, selected }) => (
                <Chip
                    key={label}
                    component={Link}
                    href={viewHref(to)}
                    clickable
                    label={label}
                    color={selected ? 'primary' : 'default'}
                    variant={selected ? 'filled' : 'outlined'}
                    aria-current={selected ? 'page' : undefined}
                    sx={{ height: 36, px: 0.5, flexShrink: 0, textDecoration: 'none' }}
                />
            ))}
        </Stack>
    );
}
