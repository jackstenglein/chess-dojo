import { ImageOutlined } from '@mui/icons-material';
import { Alert, Box, Button, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { CourseCover } from '../CourseCover';
import { CourseEditor } from '../courseEditor';
import { useDirtyDraft } from './CommitField';
import { COURSE_COVER_TYPES, CoverInputLimit, prepareCourseCover } from './prepareCourseCover';

export function CourseCoverField({
    coverUrl,
    kind,
    setCover,
    pending,
    setPending,
}: {
    coverUrl?: string;
    kind?: string;
    setCover: CourseEditor['setCover'];
    pending?: string | null;
    setPending: (url?: string | null) => void;
}) {
    const t = useTranslations('study.courseSettings.cover');
    const input = useRef<HTMLInputElement>(null);
    const mounted = useRef(false);
    useEffect(() => {
        mounted.current = true;
        return () => {
            mounted.current = false;
        };
    }, []);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<
        Exclude<Awaited<ReturnType<CourseEditor['setCover']>>, 'saved'> | 'size' | 'dimensions'
    >();
    useDirtyDraft(busy || pending !== undefined);

    async function upload(url: string | null) {
        setBusy(true);
        setError(undefined);
        setPending(url);
        try {
            const result = await setCover(url === null ? null : url.slice(url.indexOf(',') + 1));
            if (!mounted.current) return;
            if (result === 'saved') {
                setPending(undefined);
                return;
            }
            setError(result);
            if (
                result === 'tooLarge' ||
                result === 'invalid' ||
                result === 'notFound' ||
                result === 'forbidden'
            ) {
                setPending(undefined);
            }
        } catch {
            if (mounted.current) setError('unavailable');
        } finally {
            if (mounted.current) setBusy(false);
        }
    }

    async function select(file: File) {
        setError(undefined);
        setPending(undefined);
        setBusy(true);
        try {
            const url = await prepareCourseCover(file);
            if (mounted.current) await upload(url);
        } catch (error) {
            if (mounted.current) {
                setError(error instanceof CoverInputLimit ? error.reason : 'invalid');
                setBusy(false);
            }
        }
    }

    const label = t(coverUrl ? 'replace' : 'upload');
    return (
        <Stack sx={{ gap: 1 }}>
            <Stack direction='row' sx={{ gap: { xs: 1.5, sm: 2.5 }, alignItems: 'center' }}>
                <CourseCover
                    src={pending === undefined ? coverUrl : (pending ?? undefined)}
                    kind={kind}
                    size={{ xs: 80, sm: 100 }}
                />
                <Stack sx={{ gap: 0.75 }}>
                    <Box sx={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 0.5 }}>
                        <Button
                            startIcon={<ImageOutlined />}
                            size='small'
                            variant='outlined'
                            disabled={busy}
                            onClick={() => input.current?.click()}
                        >
                            {label}
                        </Button>
                        <input
                            ref={input}
                            hidden
                            type='file'
                            accept={COURSE_COVER_TYPES.join(',')}
                            aria-label={label}
                            onChange={(event) => {
                                const file = event.currentTarget.files?.[0];
                                event.currentTarget.value = '';
                                if (file) void select(file);
                            }}
                        />
                        {coverUrl && (
                            <Button size='small' disabled={busy} onClick={() => void upload(null)}>
                                {t('remove')}
                            </Button>
                        )}
                    </Box>
                    <Typography
                        variant='caption'
                        color='text.secondary'
                        role={busy ? 'status' : undefined}
                    >
                        {t(busy ? 'saving' : 'hint')}
                    </Typography>
                </Stack>
            </Stack>
            {error && (
                <Alert severity='error'>
                    {t(`errors.${error}`)}
                    {error === 'conflict' && (
                        <Stack direction='row' sx={{ gap: 1, alignItems: 'center', mt: 1 }}>
                            <CourseCover src={coverUrl} kind={kind} size={44} />
                            <Typography variant='caption'>{t('current')}</Typography>
                        </Stack>
                    )}
                    {pending !== undefined && (
                        <Stack direction='row'>
                            <Button size='small' onClick={() => void upload(pending)}>
                                {t('retry')}
                            </Button>
                            <Button
                                size='small'
                                onClick={() => {
                                    setPending(undefined);
                                    setError(undefined);
                                }}
                            >
                                {t('discard')}
                            </Button>
                        </Stack>
                    )}
                </Alert>
            )}
        </Stack>
    );
}
