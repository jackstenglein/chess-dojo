import { Link } from '@/components/navigation/Link';
import { CustomTask, hasMaterial, Requirement } from '@/database/requirement';
import { MenuBookOutlined } from '@mui/icons-material';
import { Button, IconButton, Tooltip } from '@mui/material';
import { useTranslations } from 'next-intl';
import { dailyPrimaryButtonSx } from './daily/DailyCard';

export function TaskStudyButton({
    task,
    placement,
    disabled,
}: {
    task: Requirement | CustomTask;
    placement: 'row' | 'card' | 'dialog';
    disabled?: boolean;
}) {
    const t = useTranslations('profile.trainingPlan.taskDialog');
    if (!hasMaterial(task)) return null;

    const label = t('study');
    const link = disabled
        ? { disabled }
        : { component: Link, href: `/study/${task.id}`, underline: 'none' as const };

    if (placement === 'row') {
        return (
            <Tooltip title={label}>
                <IconButton {...link} aria-label={label} color='primary'>
                    <MenuBookOutlined />
                </IconButton>
            </Tooltip>
        );
    }

    if (placement === 'card') {
        return (
            <Button
                {...link}
                aria-label={label}
                variant='outlined'
                size='small'
                startIcon={<MenuBookOutlined />}
                sx={dailyPrimaryButtonSx}
            >
                {label}
            </Button>
        );
    }

    return (
        <Button
            {...link}
            aria-label={label}
            variant='outlined'
            size='medium'
            data-testid='task-study-button'
            sx={{ textTransform: 'none', flexShrink: 0, gap: 0.75 }}
        >
            <MenuBookOutlined fontSize='small' />
            {label}
        </Button>
    );
}
