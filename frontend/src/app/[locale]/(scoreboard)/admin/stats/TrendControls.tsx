import {
    Stack,
    Theme,
    ToggleButton,
    ToggleButtonGroup,
    useMediaQuery,
    useScrollTrigger,
} from '@mui/material';
import { TREND_RANGES, Who } from './trends';

/** The range and the kind of member, which stay in view while the page scrolls. */
export function TrendControls({
    rangeIndex,
    onRange,
    who,
    onWho,
}: {
    rangeIndex: number;
    onRange: (index: number) => void;
    /** Left out where the numbers are not split by kind of member. */
    who?: Who;
    onWho?: (who: Who) => void;
}) {
    // The same rule the site header uses to hide itself.
    const isMedium = useMediaQuery((theme: Theme) => theme.breakpoints.up('md'));
    const scrolledDown = useScrollTrigger({ threshold: 20 });
    const headerShown = !scrolledDown || isMedium;

    return (
        <Stack
            direction='row'
            sx={{
                flexWrap: 'wrap',
                gap: 1,
                position: 'sticky',
                // Below the site header, which is fixed over the page and, on
                // narrow screens, slides away while scrolling down.
                top: headerShown ? 'var(--navbar-height)' : 0,
                transition: 'top 225ms',
                zIndex: 2,
                py: 1,
                bgcolor: 'background.default',
            }}
        >
            <ToggleButtonGroup
                size='small'
                exclusive
                value={rangeIndex}
                onChange={(_, value: number | null) => value !== null && onRange(value)}
                aria-label='Time range'
                data-testid='admin-trend-range'
            >
                {TREND_RANGES.map((range, i) => (
                    <ToggleButton key={range.label} value={i} sx={{ px: 1.25 }}>
                        {range.label}
                    </ToggleButton>
                ))}
            </ToggleButtonGroup>
            {who && <WhoToggle who={who} onWho={(value) => onWho?.(value)} />}
        </Stack>
    );
}

/** Switches between everyone, free and paid members. */
export function WhoToggle({
    who,
    onWho,
    compact,
}: {
    who: Who;
    onWho: (who: Who) => void;
    /** Smaller, for within a card. */
    compact?: boolean;
}) {
    return (
        <ToggleButtonGroup
            size='small'
            exclusive
            value={who}
            onChange={(_, value: Who | null) => value && onWho(value)}
            aria-label='Members shown'
            data-testid={compact ? undefined : 'admin-trend-who'}
            sx={
                compact
                    ? { mt: 1, '& .MuiToggleButton-root': { py: 0.25, px: 1.25, fontSize: 12 } }
                    : undefined
            }
        >
            <ToggleButton value='everyone'>Everyone</ToggleButton>
            <ToggleButton value='free'>Free</ToggleButton>
            <ToggleButton value='paid'>Paid</ToggleButton>
        </ToggleButtonGroup>
    );
}
