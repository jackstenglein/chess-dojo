import { Link } from '@/components/navigation/Link';
import { Chess } from '@jackstenglein/chess';
import { ArrowForward, CheckRounded, ExpandMore, MenuBookOutlined } from '@mui/icons-material';
import { Box, Button, ButtonBase, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useId } from 'react';
import { TaskDescription } from '../TaskDescription';
import type { StudyItem } from './book';
import type { Status } from './courseContents';
import { isEmptyPage, readIntro } from './courseEditor';

export function getIntroduction(item: StudyItem) {
    if (item.kind !== 'canonical' || item.plan.mode !== 'book') return;
    return introductionText(item.pgn);
}

export function introductionText(pgn: string) {
    try {
        const game = new Chess({ pgn });
        if (isEmptyPage(game)) return readIntro(game).replaceAll('[#]', '').trim() || undefined;
    } catch {
        // Keep the normal Reader link if the PGN cannot be previewed.
        return;
    }
}

export function CourseIntroduction({
    item,
    text,
    standalone,
    status,
    href,
    number,
    expanded,
    onToggle,
}: {
    item: StudyItem;
    text: string;
    standalone: boolean;
    status: Status;
    href: string;
    number: number;
    expanded: boolean;
    onToggle: () => void;
}) {
    const t = useTranslations('study');
    const id = useId();
    const label =
        status === 'open'
            ? undefined
            : t('courseContents.' + (status === 'next' ? 'upNext' : status));
    const mark = label && (
        <Typography
            component='span'
            variant='caption'
            sx={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 0.5,
                color: status === 'done' ? 'success.main' : 'primary.main',
            }}
        >
            {status === 'done' && <CheckRounded sx={{ fontSize: 16 }} />}
            {label}
        </Typography>
    );
    return (
        <Box
            sx={{
                bgcolor: 'background.paper',
                border: 1,
                borderColor: 'divider',
                borderRadius: 2,
                overflowWrap: 'anywhere',
            }}
        >
            {!standalone && (
                <ButtonBase
                    aria-expanded={expanded}
                    aria-controls={id}
                    onClick={onToggle}
                    sx={{
                        width: 1,
                        minHeight: 50,
                        px: 2,
                        py: 1,
                        gap: 1.5,
                        borderRadius: 2,
                        textAlign: 'left',
                        '&:hover': { bgcolor: 'action.hover' },
                        '&.Mui-focusVisible': {
                            outline: '2px solid',
                            outlineColor: 'primary.main',
                        },
                    }}
                >
                    <MenuBookOutlined sx={{ color: 'warning.main', fontSize: 20 }} />
                    <Typography component='span' variant='body2' sx={{ flex: 1, fontWeight: 500 }}>
                        {t(
                            expanded
                                ? 'courseContents.closeIntroduction'
                                : 'courseContents.readIntroduction',
                        )}
                    </Typography>
                    {mark}
                    <ExpandMore
                        sx={{
                            color: 'text.secondary',
                            fontSize: 19,
                            transform: expanded ? 'rotate(180deg)' : undefined,
                        }}
                    />
                </ButtonBase>
            )}
            <Box
                id={id}
                hidden={!standalone && !expanded}
                sx={{ px: { xs: 2, md: 2.5 }, pb: 1.5, pt: standalone ? 2.5 : 1 }}
            >
                {(standalone || expanded) && (
                    <>
                        <Box
                            sx={{
                                maxWidth: '68ch',
                                '& p': { lineHeight: 1.7, whiteSpace: 'pre-line', mb: 1.5 },
                                '& pre': { whiteSpace: 'pre-wrap' },
                                '& :is(h2,h3,h4)': { fontSize: '1.1rem' },
                            }}
                        >
                            <TaskDescription nestedHeadings>{text}</TaskDescription>
                        </Box>
                        <Box
                            sx={{
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'space-between',
                                gap: 1,
                            }}
                        >
                            <Button
                                component={Link}
                                href={href}
                                data-testid='contents-chapter'
                                data-status={status}
                                aria-label={[
                                    t('courseMap.chapter', { number }),
                                    item.name,
                                    label,
                                    t('courseContents.openReader'),
                                ]
                                    .filter(Boolean)
                                    .join(', ')}
                                endIcon={<ArrowForward />}
                                sx={{ px: 0, minHeight: 44, textTransform: 'none' }}
                            >
                                {t('courseContents.openReader')}
                            </Button>
                            {standalone && mark}
                        </Box>
                    </>
                )}
            </Box>
        </Box>
    );
}
