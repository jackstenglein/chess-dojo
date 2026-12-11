import { SvgIcon, SvgIconProps } from '@mui/material';
import { forwardRef } from 'react';

export const BullseyeIcon = forwardRef<SVGSVGElement, SvgIconProps>(function BullseyeIcon(
    props: SvgIconProps,
    ref,
) {
    return (
        <SvgIcon
            ref={ref}
            fontSize='inherit'
            data-testid='BullseyeIcon'
            sx={{ verticalAlign: 'middle' }}
            {...props}
        >
            <svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none'>
                <circle cx='12' cy='12' r='9.5' stroke='currentColor' strokeWidth='2' />
                <circle cx='12' cy='12' r='5.5' stroke='currentColor' strokeWidth='2' />
                <circle cx='12' cy='12' r='2' fill='currentColor' />
            </svg>
        </SvgIcon>
    );
});
