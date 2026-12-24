import { Link } from '@/components/navigation/Link';
import { Button, ButtonProps } from '@mui/material';
import { MouseEvent } from 'react';

/** Let the page save before navigation. New tabs use the browser's default behavior. */
export function LinkButton({
    href,
    onFollow,
    ...props
}: Pick<ButtonProps, 'variant' | 'startIcon' | 'sx' | 'children' | 'aria-label'> & {
    href?: string;
    onFollow: (href: string) => void;
}) {
    if (!href) return <Button {...props} disabled />;
    const follow = (event: MouseEvent) => {
        if (
            event.button !== 0 ||
            event.metaKey ||
            event.ctrlKey ||
            event.shiftKey ||
            event.altKey
        ) {
            return;
        }
        event.preventDefault();
        onFollow(href);
    };
    return <Button {...props} component={Link} href={href} onClick={follow} />;
}
