import {
    isCourseSourceUrl,
    type CourseAbout,
    type CourseAboutField,
} from '@jackstenglein/chess-dojo-common/src/database/course';
import { Link, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';

type Intro = Extract<CourseAboutField, { key: 'introduction' }>;
export type Attribution = Pick<Intro, 'author' | 'sourceLabel' | 'sourceUrl'>;

// Some training tasks consist solely of a link to the original study. Keep prose as Markdown.
export function contentsDetails(
    title: string,
    about?: CourseAbout,
    courseDescription?: string,
    taskDescription?: string,
) {
    const field = about?.find((f) => f.key === 'introduction');
    const intro = field?.hidden ? undefined : field?.text?.trim();
    const task = taskDescription
        ?.trim()
        .replace(/^Study \[(?=Study )/i, '[')
        .replace(/^\[Study [^\]\n]+? \| /, '[');
    const fallback = courseDescription?.trim() || task;
    const link = fallback?.match(/^\[([^\]\n]+)\]\((https?:\/\/[^\s]+)\)\.?$/i);
    const imported = link && isCourseSourceUrl(link[2]);
    const custom = !!(field?.author || field?.sourceLabel || field?.sourceUrl);
    const credit: Attribution = {};
    if (custom) {
        credit.author = field.author;
        credit.sourceLabel = field.sourceLabel;
        credit.sourceUrl = field.sourceUrl;
    } else if (imported) {
        const by = link[1].lastIndexOf(' by ');
        credit.sourceLabel = by > 0 ? link[1].slice(0, by) : link[1];
        credit.author = by > 0 ? link[1].slice(by + 4) : undefined;
        credit.sourceUrl = link[2];
    }
    return {
        credit,
        inherited: !!imported && !custom,
        description: intro || (imported || fallback === title ? undefined : fallback),
    };
}

export function CourseByline({ author, sourceLabel, sourceUrl }: Attribution) {
    const t = useTranslations('study.manage');
    const url = sourceUrl?.trim();
    const valid = url && isCourseSourceUrl(url);
    const label =
        [sourceLabel?.trim(), author?.trim() && t('byAuthor', { author: author.trim() })]
            .filter(Boolean)
            .join(' ') || url;
    if (!label) return null;
    return (
        <Typography
            component='p'
            variant='body2'
            sx={{ mt: 0.75, color: 'text.secondary', overflowWrap: 'anywhere' }}
        >
            {valid ? (
                <Link href={url} target='_blank' rel='noopener noreferrer'>
                    {label}
                </Link>
            ) : (
                label
            )}
        </Typography>
    );
}
