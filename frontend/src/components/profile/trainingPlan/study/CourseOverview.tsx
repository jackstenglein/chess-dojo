'use client';

import { useAuth } from '@/auth/Auth';
import { Link } from '@/components/navigation/Link';
import { ArrowBack, Tune } from '@mui/icons-material';
import { Box, Button, Container } from '@mui/material';
import { useTranslations } from 'next-intl';
import type { ContentsStudy } from './courseContents';
import { CourseContentsPage } from './CourseContentsPage';
import { canEditCourse } from './courseEditor';
import { courseManageHref, courseOverviewPart } from './courseParts';
import type { StudySource } from './useStudy';

export function CourseOverview({
    study,
    source,
    readerHref,
    preview,
}: {
    preview?: boolean;
    study: ContentsStudy;
    source: StudySource;
    readerHref: (key: string) => string;
}) {
    const t = useTranslations('study');
    const { user } = useAuth();
    const part = courseOverviewPart(study.courses);
    const manage =
        part &&
        canEditCourse(user, part) &&
        courseManageHref(
            part,
            source.kind === 'task' && study.courses.length > 1 ? source.taskId : undefined,
        );

    return (
        <Container
            maxWidth='lg'
            data-testid='course-overview'
            sx={{
                pt: { xs: 0.5, md: 1.75 },
                pb: { xs: 5, md: 8 },
                px: { xs: 2, sm: 3, md: 5 },
            }}
        >
            {!preview && (
                <Box
                    component='nav'
                    aria-label={t('coursePage.course')}
                    sx={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 2,
                        mb: { xs: 1, md: 2 },
                    }}
                >
                    <Button
                        component={Link}
                        href='/study'
                        startIcon={<ArrowBack />}
                        size='small'
                        sx={{ minHeight: 44, color: 'text.secondary' }}
                    >
                        {t('coursePage.reader')}
                    </Button>
                    {manage && (
                        <Button
                            component={Link}
                            href={manage}
                            startIcon={<Tune />}
                            size='small'
                            sx={{ minHeight: 44, color: 'text.secondary' }}
                        >
                            {t('overview.manage')}
                        </Button>
                    )}
                </Box>
            )}
            <CourseContentsPage study={study} source={source} readerHref={readerHref} />
        </Container>
    );
}
