import { ChevronLeft, ChevronRight } from '@mui/icons-material';
import { Box, IconButton, Stack } from '@mui/material';
import { formatDay } from './dailyMixText';

/**
 * Goes from day to day. At the top of the page it also names the weekday.
 * @param dates The days to choose from, newest first.
 * @param day The index of the day shown.
 * @param weekday Whether to name the weekday, shortened on phones.
 */
export function DayPicker({
    dates,
    day,
    onDay,
    weekday,
}: {
    dates: string[];
    day: number;
    onDay: (day: number) => void;
    weekday?: boolean;
}) {
    return (
        <Stack
            direction='row'
            sx={{
                alignItems: 'center',
                mr: -1,
                fontSize: 18,
                whiteSpace: 'nowrap',
                '& .MuiIconButton-root': { color: 'inherit' },
                '& .MuiIconButton-root.Mui-disabled': { color: 'inherit', opacity: 0.3 },
            }}
        >
            <IconButton
                size='small'
                aria-label='Day before'
                disabled={day >= dates.length - 1}
                onClick={() => onDay(day + 1)}
            >
                <ChevronLeft />
            </IconButton>
            <Box aria-live='polite' sx={{ minWidth: '3.1em', textAlign: 'center' }}>
                {weekday ? (
                    <>
                        <Box component='span' sx={{ display: { sm: 'none' } }}>
                            {formatDay(dates[day], 'short')}
                        </Box>
                        <Box component='span' sx={{ display: { xs: 'none', sm: 'inline' } }}>
                            {formatDay(dates[day], 'long')}
                        </Box>
                    </>
                ) : (
                    formatDay(dates[day])
                )}
            </Box>
            <IconButton
                size='small'
                aria-label='Day after'
                disabled={day === 0}
                onClick={() => onDay(day - 1)}
            >
                <ChevronRight />
            </IconButton>
        </Stack>
    );
}
