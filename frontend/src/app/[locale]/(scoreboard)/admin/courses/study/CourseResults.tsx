import { useApi } from '@/api/Api';
import type { CourseApiContextType } from '@/api/courseApi';
import {
    CourseSummary,
    listMyCourses,
    readCourse,
} from '@/components/profile/trainingPlan/study/courseEditor';
import { CourseType, isCoursePublished } from '@/database/course';
import type { User } from '@/database/user';
import { Alert, Button, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useEffect, useEffectEvent, useState } from 'react';
import { CourseRow, CourseTable } from './CourseTable';
import type { CourseAssignments } from './courseAssignments';

async function withDetails(
    summary: CourseSummary,
    getCourse: CourseApiContextType['getCourse'],
): Promise<CourseRow> {
    try {
        const { data } = await getCourse(summary.ref.type, summary.ref.id);
        if (!data.isBlocked) {
            const { settings, sections } = readCourse(data.course);
            return {
                ref: summary.ref,
                coverUrl: data.course.coverUrl,
                kind: settings.kind,
                name: settings.name,
                audience: settings.audience,
                details: {
                    kind: settings.kind,
                    chapters: sections.reduce((total, section) => total + section.items.length, 0),
                },
            };
        }
    } catch {
        // The summary still has the course name, audience and destinations.
    }
    return { ...summary, details: 'failed' };
}

export function CourseResults({
    user,
    owner,
    loadAssignments,
}: {
    user: User;
    owner?: string;
    loadAssignments: (username: string) => Promise<CourseAssignments>;
}) {
    const t = useTranslations('study.admin');
    const api = useApi();
    const [rows, setRows] = useState<CourseRow[] | 'failed'>();
    const [attempt, setAttempt] = useState(0);
    const [assignments, setAssignments] = useState<CourseAssignments | 'loading' | 'failed'>(
        'loading',
    );
    const [assignmentAttempt, setAssignmentAttempt] = useState(0);
    const fetchAssignments = useEffectEvent(() => loadAssignments(user.username));
    useEffect(() => {
        if (owner) return;
        let cancelled = false;
        void fetchAssignments().then(
            (index) => {
                if (!cancelled) setAssignments(index);
            },
            () => {
                if (!cancelled) setAssignments('failed');
            },
        );
        return () => {
            cancelled = true;
        };
    }, [assignmentAttempt, owner]);
    const listSummaries = useEffectEvent(async (): Promise<CourseSummary[] | undefined> => {
        if (owner) {
            const result = await listMyCourses({ api, user }, owner);
            return result.ok ? result.courses : undefined;
        }
        const courses = await api.listCourses(CourseType.Study);
        return courses.map((course) => ({
            ref: { type: course.type, id: course.id },
            name: course.name,
            coverUrl: course.coverUrl,
            kind: course.kind,
            audience: isCoursePublished(course) ? 'members' : 'editors',
        }));
    });
    const getApi = useEffectEvent(() => api);
    useEffect(() => {
        let cancelled = false;
        const { getCourse } = getApi();
        void listSummaries()
            .then(async (summaries) => {
                if (cancelled) return;
                if (!summaries) {
                    setRows('failed');
                    return;
                }
                const rows: CourseRow[] = summaries.map((summary) => ({
                    ...summary,
                    details: 'loading',
                }));
                setRows([...rows]);

                // Chapter counts need the full records. Limit simultaneous course downloads.
                const batchSize = 4;
                for (let start = 0; start < rows.length; start += batchSize) {
                    const batch = await Promise.all(
                        rows
                            .slice(start, start + batchSize)
                            .map((row) => withDetails(row, getCourse)),
                    );
                    if (cancelled) return;
                    rows.splice(start, batch.length, ...batch);
                    setRows([...rows]);
                }
            })
            .catch(() => {
                if (!cancelled) setRows('failed');
            });
        return () => {
            cancelled = true;
        };
    }, [attempt]);

    const retry = (
        <Button color='inherit' onClick={() => setAttempt(attempt + 1)}>
            {t('retry')}
        </Button>
    );
    return (
        <Stack spacing={2}>
            {owner && (
                <Typography variant='h6' component='h2'>
                    {t('byMember', { username: owner })}
                </Typography>
            )}
            {rows === 'failed' ? (
                <Alert severity='error' action={retry}>
                    {t('loadFailed')}
                </Alert>
            ) : (
                <>
                    {rows?.some((row) => row.details === 'failed') && (
                        <Alert severity='warning' action={retry}>
                            {t('detailsFailed')}
                        </Alert>
                    )}
                    {!owner && assignments === 'failed' && (
                        <Alert
                            severity='warning'
                            action={
                                <Button
                                    color='inherit'
                                    onClick={() => {
                                        setAssignments('loading');
                                        setAssignmentAttempt(assignmentAttempt + 1);
                                    }}
                                >
                                    {t('retry')}
                                </Button>
                            }
                        >
                            {t('assignmentsFailed')}
                        </Alert>
                    )}
                    <CourseTable
                        rows={rows ?? []}
                        loading={!rows}
                        assignments={owner ? undefined : assignments}
                    />
                </>
            )}
        </Stack>
    );
}
