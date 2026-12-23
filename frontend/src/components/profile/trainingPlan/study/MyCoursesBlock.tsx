import { useApi } from '@/api/Api';
import { Link } from '@/components/navigation/Link';
import { User } from '@/database/user';
import { useRouter } from '@/hooks/useRouter';
import { Add, LockOutlined, PublicOutlined, Tune } from '@mui/icons-material';
import { Button, Card, Chip, Divider, Stack, Tooltip, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { CourseCover } from './CourseCover';
import {
    canCreateCourse,
    canEditCourse,
    CourseRef,
    CourseSummary,
    deleteCourse,
    listMyCourses,
    newCourse,
} from './courseEditor';
import { CourseMilestones } from './CourseMilestones';
import { DeleteCourseButton } from './manage/DeleteCourseButton';
import { handOver } from './manage/sessionHandoff';

const readerHref = (ref: CourseRef) => `/study/course/${ref.type}/${ref.id}`;

/** The server limits how many courses a member can own. Admins have no limit. */
const MEMBER_COURSE_LIMIT = 20;

interface MyCoursesProps {
    user: User;
    onCoursesLoaded?: (courses: CourseSummary[]) => void;
    /** Show the admin preview label. */
    adminPreview?: boolean;
}

export function MyCoursesBlock(props: MyCoursesProps) {
    return <AccountCourses key={props.user.username} {...props} />;
}

function AccountCourses({ user, onCoursesLoaded, adminPreview }: MyCoursesProps) {
    const t = useTranslations('study.overview');
    const api = useApi();
    const router = useRouter();
    const [courses, setCourses] = useState<CourseSummary[] | 'failed'>();
    const [listDeps] = useState(() => ({ api, user }));
    const canCreate = canCreateCourse(user, 'personal');

    useEffect(() => {
        let cancelled = false;
        void listMyCourses(listDeps).then((result) => {
            if (!cancelled) setCourses(result.ok ? result.courses : 'failed');
        });
        return () => {
            cancelled = true;
        };
    }, [listDeps]);

    useEffect(() => {
        if (Array.isArray(courses)) onCoursesLoaded?.(courses);
    }, [courses, onCoursesLoaded]);

    if (!courses) return null;
    if (courses !== 'failed' && courses.length === 0 && !canCreate) return null;
    const atLimit = courses !== 'failed' && !user.isAdmin && courses.length >= MEMBER_COURSE_LIMIT;

    const startCourse = () => {
        const created = newCourse({ api, user }, { family: 'personal', name: '' });
        if (!created.ok) return;
        handOver(created.editor);
        router.push(`${readerHref(created.editor.ref)}/manage`);
    };

    return (
        <Card
            component='section'
            aria-label={t('myCourses')}
            variant='outlined'
            sx={{ px: { xs: 2, md: 3 }, py: 2 }}
            data-testid='reader-my-courses'
        >
            <Stack
                direction='row'
                sx={{
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: 1,
                }}
            >
                <Stack
                    direction='row'
                    sx={{ alignItems: 'center', gap: 1.5, minWidth: 0, flexWrap: 'wrap' }}
                >
                    <Typography component='h2' variant='h6'>
                        {t('myCourses')}
                    </Typography>
                    {adminPreview && (
                        <Tooltip title={t('adminPreviewHint')}>
                            <Chip
                                size='small'
                                variant='outlined'
                                label={t('adminPreview')}
                                data-testid='reader-admin-preview'
                            />
                        </Tooltip>
                    )}
                </Stack>
                {canCreate && (
                    <Button
                        size='small'
                        startIcon={<Add />}
                        onClick={startCourse}
                        disabled={atLimit}
                    >
                        {t('newCourse')}
                    </Button>
                )}
            </Stack>
            {canCreate && atLimit && (
                <Typography
                    variant='body2'
                    sx={{ color: 'text.secondary', mb: 0.5 }}
                    data-testid='reader-course-limit'
                >
                    {t('courseLimit', { count: courses.length, limit: MEMBER_COURSE_LIMIT })}
                </Typography>
            )}
            {courses === 'failed' ? (
                <Typography variant='body2' sx={{ color: 'text.secondary', py: 1.5 }}>
                    {t('ownCoursesFailed')}
                </Typography>
            ) : courses.length === 0 ? (
                <Typography variant='body2' color='text.secondary'>
                    {t('noOwnCoursesCreate')}
                </Typography>
            ) : (
                <Stack divider={<Divider />}>
                    {courses.map((course) => (
                        <Stack
                            key={course.ref.id}
                            direction='row'
                            sx={{
                                display: 'grid',
                                gridTemplateColumns: {
                                    xs: 'auto minmax(0, 1fr)',
                                    sm: 'minmax(0, 1fr) auto auto',
                                },
                                gap: 1.25,
                                alignItems: 'center',
                                py: 1.5,
                            }}
                            data-testid='reader-own-course'
                        >
                            <Stack
                                direction='row'
                                sx={{
                                    gridColumn: { xs: '1 / -1', sm: 'auto' },
                                    alignItems: 'center',
                                    minWidth: 0,
                                    gap: 1.5,
                                }}
                            >
                                <CourseCover src={course.coverUrl} kind={course.kind} size={44} />
                                <Stack sx={{ minWidth: 0, gap: 0.5 }}>
                                    <Typography variant='subtitle1' sx={{ fontWeight: 500 }} noWrap>
                                        {course.name}
                                    </Typography>
                                    <Stack direction='row' sx={{ alignItems: 'center', gap: 0.75 }}>
                                        {course.audience === 'members' ? (
                                            <PublicOutlined fontSize='small' color='action' />
                                        ) : (
                                            <LockOutlined fontSize='small' color='action' />
                                        )}
                                        <Typography
                                            variant='body2'
                                            sx={{ color: 'text.secondary' }}
                                        >
                                            {course.audience === 'members'
                                                ? t('visibleToMembers')
                                                : t('private')}
                                        </Typography>
                                    </Stack>
                                    {!!course.milestoneCount && (
                                        <CourseMilestones
                                            {...course.ref}
                                            count={course.milestoneCount}
                                        />
                                    )}
                                </Stack>
                            </Stack>
                            {canEditCourse(user, {
                                ...course.ref,
                                owner: user.username,
                            }) ? (
                                <Button
                                    size='small'
                                    startIcon={<Tune />}
                                    component={Link}
                                    href={`${readerHref(course.ref)}/manage`}
                                >
                                    {t('manage')}
                                </Button>
                            ) : (
                                // Owners who lose edit access can still delete a course here.
                                <DeleteCourseButton
                                    inMenu
                                    name={course.name}
                                    label={t('delete')}
                                    onDelete={() => deleteCourse({ api, user }, course.ref)}
                                    onDeleted={() =>
                                        setCourses((list) =>
                                            Array.isArray(list)
                                                ? list.filter((c) => c.ref.id !== course.ref.id)
                                                : list,
                                        )
                                    }
                                />
                            )}
                            <Button
                                size='small'
                                variant='outlined'
                                component={Link}
                                sx={{ justifySelf: 'start' }}
                                href={readerHref(course.ref)}
                            >
                                {t('contents')}
                            </Button>
                        </Stack>
                    ))}
                </Stack>
            )}
        </Card>
    );
}
