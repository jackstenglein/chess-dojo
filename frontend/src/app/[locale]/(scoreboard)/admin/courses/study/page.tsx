'use client';

import { useApi } from '@/api/Api';
import { useAuth } from '@/auth/Auth';
import { Link } from '@/components/navigation/Link';
import { canCreateCourse, newCourse } from '@/components/profile/trainingPlan/study/courseEditor';
import { handOver } from '@/components/profile/trainingPlan/study/manage/sessionHandoff';
import { ALL_COHORTS } from '@/database/user';
import { useRouter } from '@/hooks/useRouter';
import { Add, ArrowBack } from '@mui/icons-material';
import {
    Alert,
    Button,
    Container,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    Stack,
    Tab,
    Tabs,
    TextField,
    Typography,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useRef, useState } from 'react';
import { CourseAssignments, indexCourseAssignments } from './courseAssignments';
import { CourseResults } from './CourseResults';

export default function StudyCoursesPage() {
    const t = useTranslations('study');
    const { user } = useAuth();
    const api = useApi();
    const router = useRouter();
    const [view, setView] = useState<'dojo' | 'member'>('dojo');
    const [username, setUsername] = useState('');
    const [owner, setOwner] = useState('');
    const [name, setName] = useState<string | null>(null);
    const [creationError, setCreationError] = useState(false);
    const assignments = useRef<{ username: string; request: Promise<CourseAssignments> }>(null);

    const loadAssignments = (username: string) => {
        if (assignments.current?.username === username) return assignments.current.request;
        const request = api.listRequirements(ALL_COHORTS, false).then(indexCourseAssignments);
        assignments.current = { username, request };
        void request.catch(() => {
            if (assignments.current?.request === request) assignments.current = null;
        });
        return request;
    };

    const create = () => {
        const title = name?.trim();
        if (!user || !title) return;
        const result = newCourse({ api, user }, { family: 'dojo', name: title });
        // The first edit triggers a save, so use the initial name as the required description.
        if (
            !result.ok ||
            !result.editor.apply({ type: 'setCourseSettings', settings: { name: title } }).ok
        ) {
            setCreationError(true);
            return;
        }
        handOver(result.editor);
        void result.editor.flush();
        setName(null);
        router.push(`/study/course/${result.editor.ref.type}/${result.editor.ref.id}/manage`);
    };

    return (
        <Container sx={{ py: { xs: 3, sm: 5 } }}>
            <Stack spacing={3}>
                <Stack
                    direction='row'
                    sx={{
                        alignItems: 'center',
                        gap: 2,
                        justifyContent: 'space-between',
                        flexWrap: 'wrap',
                    }}
                >
                    <Typography component='h1' variant='h5'>
                        {t('admin.title')}
                    </Typography>
                    <Stack direction='row' sx={{ gap: 1, flexWrap: 'wrap' }}>
                        <Button component={Link} href='/admin/courses' startIcon={<ArrowBack />}>
                            {t('admin.catalogue')}
                        </Button>
                        {canCreateCourse(user, 'dojo') && (
                            <Button
                                variant='contained'
                                startIcon={<Add />}
                                onClick={() => {
                                    setCreationError(false);
                                    setName('');
                                }}
                            >
                                {t('overview.newCourse')}
                            </Button>
                        )}
                    </Stack>
                </Stack>
                <Tabs
                    aria-label={t('admin.title')}
                    value={view}
                    onChange={(_, value: typeof view) => setView(value)}
                    sx={{ borderBottom: 1, borderColor: 'divider' }}
                >
                    <Tab
                        id='dojo-courses-tab'
                        aria-controls='study-course-panel'
                        label={t('admin.dojoCourses')}
                        value='dojo'
                    />
                    <Tab
                        id='member-courses-tab'
                        aria-controls='study-course-panel'
                        label={t('admin.memberCourses')}
                        value='member'
                    />
                </Tabs>
                <Stack
                    spacing={2.5}
                    role='tabpanel'
                    id='study-course-panel'
                    aria-labelledby={`${view}-courses-tab`}
                >
                    {view === 'member' && (
                        <Stack
                            component='form'
                            direction='row'
                            sx={{ gap: 1.5, flexWrap: 'wrap', alignItems: 'center' }}
                            onSubmit={(event) => {
                                event.preventDefault();
                                setOwner(username.trim());
                            }}
                        >
                            <TextField
                                size='small'
                                label={t('admin.username')}
                                value={username}
                                onChange={(event) => setUsername(event.target.value)}
                            />
                            <Button type='submit' variant='outlined' disabled={!username.trim()}>
                                {t('admin.findCourses')}
                            </Button>
                        </Stack>
                    )}
                    {user && (view === 'dojo' || owner) && (
                        <CourseResults
                            key={JSON.stringify([user.username, view, owner])}
                            user={user}
                            owner={view === 'member' ? owner : undefined}
                            loadAssignments={loadAssignments}
                        />
                    )}
                </Stack>
            </Stack>
            <Dialog
                open={name !== null}
                onClose={() => setName(null)}
                fullWidth
                maxWidth='xs'
                aria-labelledby='new-study-title'
            >
                <form
                    onSubmit={(event) => {
                        event.preventDefault();
                        create();
                    }}
                >
                    <DialogTitle id='new-study-title'>{t('overview.newCourse')}</DialogTitle>
                    <DialogContent>
                        <TextField
                            autoFocus
                            fullWidth
                            margin='dense'
                            label={t('manage.courseName')}
                            value={name ?? ''}
                            onChange={(event) => setName(event.target.value)}
                        />
                        {creationError && <Alert severity='error'>{t('admin.createFailed')}</Alert>}
                    </DialogContent>
                    <DialogActions>
                        <Button onClick={() => setName(null)}>{t('manage.cancel')}</Button>
                        <Button type='submit' variant='contained' disabled={!name?.trim()}>
                            {t('admin.create')}
                        </Button>
                    </DialogActions>
                </form>
            </Dialog>
        </Container>
    );
}
