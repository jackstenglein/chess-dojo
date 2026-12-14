import { Link } from '@/components/navigation/Link';
import { LinkProps, Typography } from '@mui/material';
import Markdown, { type Components } from 'react-markdown';

const MARKDOWN_COMPONENTS = {
    p: Typography,
    a: TaskDescriptionLink,
};

const NESTED_COMPONENTS = {
    ...MARKDOWN_COMPONENTS,
    h1: 'h2',
    h2: 'h3',
    h3: 'h4',
    h4: 'h5',
    h5: 'h6',
} satisfies Components;

/**
 * Renders the description for a task. The description should be a markdown string.
 * @param children The description to render.
 */
export function TaskDescription({
    children,
    nestedHeadings = false,
}: {
    children: string;
    nestedHeadings?: boolean;
}) {
    return (
        <Markdown skipHtml components={nestedHeadings ? NESTED_COMPONENTS : MARKDOWN_COMPONENTS}>
            {children}
        </Markdown>
    );
}

/** Renders a link inside a task description. */
function TaskDescriptionLink(props: LinkProps) {
    const additionalProps: LinkProps = {};
    if (props.href?.startsWith('http')) {
        additionalProps.target = '_blank';
        additionalProps.rel = 'noopener';
    }
    return <Link {...props} {...additionalProps} onClick={(e) => e.stopPropagation()} />;
}
