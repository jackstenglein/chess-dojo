'use client';

import { EventType, trackEvent } from '@/analytics/events';
import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { Course } from '@/database/course';
import { OpeningRepertoire } from '@/database/openings';
import UpsellDialog from '@/upsell/UpsellDialog';
import {
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControl,
    InputLabel,
    MenuItem,
    Select,
    Stack,
    Typography,
} from '@mui/material';
import { useEffect, useMemo, useState } from 'react';

interface FromCourseDialogProps {
    repertoire: OpeningRepertoire;
    open: boolean;
    onClose: () => void;
    onUpdated: (repertoire: OpeningRepertoire) => void;
}

/**
 * Snapshot an entitled course chapter into the current repertoire.
 */
export default function FromCourseDialog({
    repertoire,
    open,
    onClose,
    onUpdated,
}: FromCourseDialogProps) {
    const api = useApi();
    const coursesRequest = useRequest<Course[]>();
    const detailRequest = useRequest<Course>();
    const snapshotRequest = useRequest();
    const [courseKey, setCourseKey] = useState('');
    const [chapterIndex, setChapterIndex] = useState(0);
    const [upsellOpen, setUpsellOpen] = useState(false);
    const [upsellMessage, setUpsellMessage] = useState('');

    useEffect(() => {
        if (!open || coursesRequest.isSent()) {
            return;
        }
        coursesRequest.onStart();
        api.listAllCourses()
            .then((courses) => coursesRequest.onSuccess(courses))
            .catch((err) => coursesRequest.onFailure(err));
    }, [open, api, coursesRequest]);

    const courses = coursesRequest.data ?? [];
    const selectedSummary = useMemo(() => {
        const [type, id] = courseKey.split('::');
        return courses.find((c) => c.type === type && c.id === id);
    }, [courses, courseKey]);

    useEffect(() => {
        if (!selectedSummary) {
            return;
        }
        detailRequest.onStart();
        api.getCourse(selectedSummary.type, selectedSummary.id)
            .then((resp) => {
                if (resp.data.isBlocked) {
                    setUpsellMessage(
                        'Purchase or unlock this course to snapshot it into your repertoire.',
                    );
                    setUpsellOpen(true);
                    detailRequest.onFailure(new Error('Course blocked'));
                    return;
                }
                detailRequest.onSuccess(resp.data.course);
            })
            .catch((err) => detailRequest.onFailure(err));
        // eslint-disable-next-line react-hooks/exhaustive-deps -- load when course key changes
    }, [courseKey]);

    const selected = detailRequest.data;

    const onSnapshot = async () => {
        if (!selectedSummary || !selected) {
            return;
        }
        snapshotRequest.onStart();
        try {
            const resp = await api.fromCourse(repertoire.owner, repertoire.id, {
                courseType: selectedSummary.type,
                courseId: selectedSummary.id,
                chapterIndex,
            });
            trackEvent(EventType.OpeningFromCourse, {
                courseType: selectedSummary.type,
                courseId: selectedSummary.id,
                chapterIndex,
            });
            onUpdated(resp.data.repertoire);
            snapshotRequest.onSuccess();
            onClose();
        } catch (err) {
            snapshotRequest.onFailure(err);
        }
    };

    return (
        <>
            <Dialog open={open} onClose={onClose} fullWidth maxWidth='sm'>
                <DialogTitle>Add from course</DialogTitle>
                <DialogContent>
                    <RequestSnackbar request={coursesRequest} />
                    <RequestSnackbar request={snapshotRequest} />
                    <Stack spacing={2} sx={{ mt: 1 }}>
                        <Typography variant='body2' color='text.secondary'>
                            Copies entitled course chapter PGNs into “{repertoire.name}”. Free
                            accounts still respect the per-color move budget.
                        </Typography>
                        <FormControl fullWidth>
                            <InputLabel id='course-select'>Course</InputLabel>
                            <Select
                                labelId='course-select'
                                label='Course'
                                value={courseKey}
                                onChange={(e) => {
                                    setCourseKey(e.target.value);
                                    setChapterIndex(0);
                                }}
                            >
                                {courses.map((c) => (
                                    <MenuItem key={`${c.type}/${c.id}`} value={`${c.type}::${c.id}`}>
                                        {c.name}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                        <FormControl fullWidth disabled={!selected}>
                            <InputLabel id='chapter-select'>Chapter</InputLabel>
                            <Select
                                labelId='chapter-select'
                                label='Chapter'
                                value={chapterIndex}
                                onChange={(e) => setChapterIndex(Number(e.target.value))}
                            >
                                {(selected?.chapters ?? []).map((ch, idx) => (
                                    <MenuItem key={idx} value={idx}>
                                        {ch.name || `Chapter ${idx + 1}`}
                                    </MenuItem>
                                ))}
                            </Select>
                        </FormControl>
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button onClick={onClose}>Cancel</Button>
                    <Button
                        variant='contained'
                        onClick={onSnapshot}
                        disabled={!selected || snapshotRequest.isLoading()}
                    >
                        Snapshot
                    </Button>
                </DialogActions>
            </Dialog>
            <UpsellDialog
                open={upsellOpen}
                onClose={() => setUpsellOpen(false)}
                currentAction={upsellMessage}
            />
        </>
    );
}
