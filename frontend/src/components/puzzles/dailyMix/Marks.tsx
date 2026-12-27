import { Check, Close } from '@mui/icons-material';
import { Box, Stack } from '@mui/material';
import { RIGHT, WRONG } from './shareCard';

/** One box per puzzle: green for right, red for wrong, empty if not answered yet. */
export function Marks({
    marks,
    size = 28,
    current,
    onSelect,
}: {
    marks: (boolean | undefined)[];
    size?: number;
    /** The puzzle on the board. */
    current?: number;
    onSelect?: (index: number) => void;
}) {
    return (
        <Stack direction='row' sx={{ gap: `${Math.max(3, size / 6)}px` }}>
            {marks.map((ok, i) => {
                const Icon = ok ? Check : Close;
                const result = ok === undefined ? 'not answered' : ok ? 'right' : 'wrong';
                return (
                    <Box
                        key={i}
                        component={onSelect ? 'button' : 'div'}
                        type={onSelect ? 'button' : undefined}
                        role={onSelect ? undefined : 'img'}
                        aria-label={`Puzzle ${i + 1}: ${result}`}
                        aria-current={current === i ? 'true' : undefined}
                        onClick={onSelect && (() => onSelect(i))}
                        sx={{
                            width: size,
                            height: size,
                            p: 0,
                            border: 0,
                            borderRadius: `${size / 6}px`,
                            display: 'grid',
                            placeItems: 'center',
                            color: '#fff',
                            bgcolor:
                                ok === undefined ? 'action.disabledBackground' : ok ? RIGHT : WRONG,
                            outline: current === i ? '2px solid' : 'none',
                            outlineColor: 'text.primary',
                            outlineOffset: 2,
                            cursor: onSelect ? 'pointer' : undefined,
                        }}
                    >
                        {ok !== undefined && <Icon sx={{ fontSize: size * 0.7 }} />}
                    </Box>
                );
            })}
        </Stack>
    );
}
