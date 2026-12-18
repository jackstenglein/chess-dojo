'use client';

import { EventType, trackEvent } from '@/analytics/events';
import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { Course } from '@/database/course';
import { OpeningRepertoire } from '@/database/openings';
import { OrDivider } from '@/games/import/OrDivider';
import UpsellDialog from '@/upsell/UpsellDialog';
import { OpeningPgnMergeError } from '@jackstenglein/chess-dojo-common/src/openings/mergePgn';
import { Clear } from '@mui/icons-material';
import {
    Alert,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    FormControl,
    IconButton,
    InputLabel,
    MenuItem,
    OutlinedInput,
    Select,
    Stack,
    Tab,
    Tabs,
    TextField,
    Typography,
} from '@mui/material';
import { useEffect, useMemo, useRef, useState } from 'react';

type ImportSource = 'course' | 'pgn';

interface ImportDialogProps {
    repertoire: OpeningRepertoire;
    open: boolean;
    onClose: () => void;
    /**
     * Merges PGN texts (pasted, uploaded or from a course chapter) into the live repertoire
     * and saves it. Throws OpeningPgnMergeError for unusable PGNs and the API error if saving
     * fails.
     */
    onImportPgn: (
        pgnTexts: string[],
        options?: { skipEmpty?: boolean },
    ) => Promise<{ games: number }>;
    /** When set (free tier), mention the per-color move budget in the dialog copy. */
    colorCap?: number | null;
}

/**
 * Merge an entitled course chapter or a pasted/uploaded PGN into the current repertoire.
 */
export default function ImportDialog({
    repertoire,
    open,
    onClose,
    onImportPgn,
    colorCap = null,
}: ImportDialogProps) {
    const api = useApi();
    const coursesRequest = useRequest<Course[]>();
    const detailRequest = useRequest<Course>();
    const mergeRequest = useRequest();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [source, setSource] = useState<ImportSource>('course');
    const [pgnText, setPgnText] = useState('');
    const [file, setFile] = useState<File>();
    const [pgnError, setPgnError] = useState('');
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
                        'Purchase or unlock this course to merge it into your repertoire.',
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

    const onImportPgnClick = async () => {
        if (!file && !pgnText.trim()) {
            setPgnError('Paste a PGN or upload a .pgn file.');
            return;
        }
        setPgnError('');
        mergeRequest.onStart();
        try {
            const text = file ? await file.text() : pgnText;
            const { games } = await onImportPgn([text]);
            trackEvent(EventType.OpeningImportPgn, {
                games,
                method: file ? 'file' : 'paste',
            });
            mergeRequest.onSuccess();
            setPgnText('');
            setFile(undefined);
            onClose();
        } catch (err) {
            if (err instanceof OpeningPgnMergeError) {
                setPgnError(err.message);
                mergeRequest.onSuccess();
            } else {
                mergeRequest.onFailure(err);
            }
        }
    };

    const onMerge = async () => {
        const chapter = selected?.chapters?.[chapterIndex];
        if (!selectedSummary || !chapter) {
            return;
        }
        const pgns = (chapter.modules ?? []).flatMap((module) =>
            (module.pgns ?? []).filter((pgn) => pgn.trim()),
        );
        if (pgns.length === 0) {
            mergeRequest.onFailure(new Error('This chapter has no PGNs to import'));
            return;
        }
        mergeRequest.onStart();
        try {
            await onImportPgn(pgns, { skipEmpty: true });
            trackEvent(EventType.OpeningFromCourse, {
                courseType: selectedSummary.type,
                courseId: selectedSummary.id,
                chapterIndex,
            });
            mergeRequest.onSuccess();
            onClose();
        } catch (err) {
            mergeRequest.onFailure(err);
        }
    };

    return (
        <>
            <Dialog open={open} onClose={onClose} fullWidth maxWidth='sm'>
                <DialogTitle>Import</DialogTitle>
                <DialogContent>
                    <RequestSnackbar request={coursesRequest} />
                    <RequestSnackbar request={mergeRequest} />
                    <Stack spacing={2} sx={{ mt: 1 }}>
                        <Tabs
                            value={source}
                            onChange={(_, value: ImportSource) => setSource(value)}
                            variant='fullWidth'
                        >
                            <Tab value='course' label='Course' />
                            <Tab value='pgn' label='PGN' />
                        </Tabs>
                        <Typography variant='body2' color='text.secondary'>
                            Merges into “{repertoire.name}”: keeps your existing moves and adds new
                            variations.
                            {colorCap !== null
                                ? ' Free accounts still respect the per-color move budget.'
                                : ''}
                        </Typography>
                        {source === 'course' ? (
                            <>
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
                                            <MenuItem
                                                key={`${c.type}/${c.id}`}
                                                value={`${c.type}::${c.id}`}
                                            >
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
                                        onChange={(e) =>
                                            setChapterIndex(
                                                typeof e.target.value === 'number'
                                                    ? e.target.value
                                                    : Number(e.target.value),
                                            )
                                        }
                                    >
                                        {(selected?.chapters ?? []).map((ch, idx) => (
                                            <MenuItem key={idx} value={idx}>
                                                {ch.name || `Chapter ${idx + 1}`}
                                            </MenuItem>
                                        ))}
                                    </Select>
                                </FormControl>
                            </>
                        ) : (
                            <>
                                <FormControl error={!!pgnError} fullWidth>
                                    <OutlinedInput
                                        onClick={(e) => {
                                            e.preventDefault();
                                            fileInputRef.current?.click();
                                        }}
                                        value={file?.name ?? ''}
                                        placeholder='Select a .pgn file (multiple games are all merged)'
                                        fullWidth
                                        size='small'
                                        endAdornment={
                                            file ? (
                                                <IconButton
                                                    size='small'
                                                    aria-label='Clear file'
                                                    onClick={(e) => {
                                                        e.preventDefault();
                                                        e.stopPropagation();
                                                        setFile(undefined);
                                                    }}
                                                >
                                                    <Clear fontSize='inherit' />
                                                </IconButton>
                                            ) : undefined
                                        }
                                        sx={{ caretColor: 'transparent' }}
                                        inputProps={{ style: { cursor: 'pointer' } }}
                                    />
                                </FormControl>
                                <input
                                    ref={fileInputRef}
                                    type='file'
                                    hidden
                                    accept='.pgn,.txt'
                                    data-testid='import-pgn-file'
                                    onChange={(e) => {
                                        const picked = e.target.files?.[0];
                                        if (picked) {
                                            setFile(picked);
                                            setPgnText('');
                                            setPgnError('');
                                        }
                                        e.target.value = '';
                                    }}
                                />
                                <OrDivider />
                                <TextField
                                    label='Paste PGN'
                                    value={pgnText}
                                    onChange={(e) => {
                                        setPgnText(e.target.value);
                                        setFile(undefined);
                                        setPgnError('');
                                    }}
                                    multiline
                                    minRows={6}
                                    maxRows={6}
                                    fullWidth
                                    slotProps={{ htmlInput: { 'data-testid': 'import-pgn-text' } }}
                                />
                                {pgnError && <Alert severity='error'>{pgnError}</Alert>}
                            </>
                        )}
                    </Stack>
                </DialogContent>
                <DialogActions>
                    <Button onClick={onClose}>Cancel</Button>
                    <Button
                        variant='contained'
                        onClick={source === 'course' ? onMerge : onImportPgnClick}
                        disabled={
                            mergeRequest.isLoading() ||
                            (source === 'course' ? !selected : !file && !pgnText.trim())
                        }
                    >
                        Merge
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
