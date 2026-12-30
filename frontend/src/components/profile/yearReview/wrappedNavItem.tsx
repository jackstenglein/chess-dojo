'use client';

import type { NavbarItem } from '@/components/navigation/navbar/NavbarMenu';
import { Box, SvgIcon, SvgIconProps } from '@mui/material';

/** How many header items the Wrapped link adds, for the menu's width rule. */
export const WRAPPED_EXTRA = 1;

/** A story card: the segmented progress line at its top and one bar of the year inside. */
export function WrappedIcon(props: SvgIconProps) {
    return (
        <SvgIcon {...props}>
            <path
                fillRule='evenodd'
                d='M8 2h8a3 3 0 0 1 3 3v14a3 3 0 0 1-3 3H8a3 3 0 0 1-3-3V5a3 3 0 0 1 3-3Zm0 2a1 1 0 0 0-1 1v14a1 1 0 0 0 1 1h8a1 1 0 0 0 1-1V5a1 1 0 0 0-1-1H8Z'
            />
            <path d='M8.5 5.75h2.75v1.5H8.5zM12.75 5.75h2.75v1.5h-2.75zM8.5 14h1.75v4H8.5zM11.125 11h1.75v7h-1.75zM13.75 12.75h1.75V18h-1.75z' />
        </SvgIcon>
    );
}

export function wrappedNavItem(name: string, chip: string): NavbarItem {
    return {
        id: 'dojo-wrapped',
        name: (
            <>
                {name}
                {/* One small dot says it is new. The word is there for screen readers. */}
                <Box
                    component='span'
                    sx={{
                        display: 'inline-block',
                        ml: 0.75,
                        width: 6,
                        height: 6,
                        borderRadius: '50%',
                        bgcolor: '#F7941F',
                        verticalAlign: 'middle',
                        translate: '0 -0.35em',
                    }}
                >
                    <Box
                        component='span'
                        sx={{
                            position: 'absolute',
                            width: 1,
                            height: 1,
                            overflow: 'hidden',
                            clip: 'rect(0 0 0 0)',
                            whiteSpace: 'nowrap',
                        }}
                    >
                        {chip}
                    </Box>
                </Box>
            </>
        ),
        icon: <WrappedIcon />,
        href: '/wrapped?source=navbar',
    };
}
