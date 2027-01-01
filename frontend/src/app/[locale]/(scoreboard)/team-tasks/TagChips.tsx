import { Link } from '@/components/navigation/Link';
import { Chip, Stack } from '@mui/material';
import { TaskView, viewHref } from './taskView';

/** The tags in a row that scrolls sideways. Tapping the chosen one shows all tasks again. */
export function TagChips({
    tags,
    view,
}: {
    tags: { tag: string; count: number }[];
    view: TaskView;
}) {
    return (
        <Stack
            direction='row'
            sx={{
                gap: 1,
                mx: -2,
                px: 2,
                mb: 2.5,
                overflowX: 'auto',
                scrollbarWidth: 'none',
                '&::-webkit-scrollbar': { display: 'none' },
            }}
        >
            {tags.map(({ tag, count }) => {
                const selected = view.kind === 'tag' && view.id === tag;
                return (
                    <Chip
                        key={tag}
                        component={Link}
                        href={viewHref(selected ? { kind: 'all' } : { kind: 'tag', id: tag })}
                        clickable
                        label={`#${tag} ${count}`}
                        color={selected ? 'primary' : 'default'}
                        aria-current={selected ? 'page' : undefined}
                        sx={{ height: 36, px: 0.5, flexShrink: 0, textDecoration: 'none' }}
                    />
                );
            })}
        </Stack>
    );
}
