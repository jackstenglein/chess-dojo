import { getLiveClassHomework, setLiveClassHomework } from '@/api/liveClassesApi';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import { Link } from '@/components/navigation/Link';
import { canAccessCourseContent } from '@jackstenglein/chess-dojo-common/src/courses/access';
import {
    getSubscriptionTier,
    SubscriptionTier,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    canManageLiveClass,
    LiveClass,
} from '@jackstenglein/chess-dojo-common/src/liveClasses/api';
import { Download, Upload, Visibility } from '@mui/icons-material';
import { Button, Stack } from '@mui/material';
import { useTranslations } from 'next-intl';
import { ChangeEvent, useState } from 'react';
import { getHomeworkHref } from './liveClassUtils';

/** Saves the PGN to the user's device. */
function downloadPgn(name: string, pgn: string) {
    const url = URL.createObjectURL(new Blob([pgn], { type: 'application/x-chess-pgn' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `${name}.pgn`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Reads a PGN file picked by a coach and saves it as the homework of a class. */
export async function uploadHomework(classId: string, date: string, file: File) {
    const response = await setLiveClassHomework({
        classId,
        date,
        name: file.name.replace(/\.pgn$/i, ''),
        pgn: (await file.text()).replace(/^\uFEFF/, ''),
    });
    return response.data.homework;
}

/** Returns whether the user can add homework to the class. */
export function useCanUploadHomework(liveClass: LiveClass): boolean {
    const { user } = useAuth();
    return (
        canManageLiveClass(user, liveClass.coaches) &&
        liveClass.type === SubscriptionTier.Lecture &&
        !!liveClass.id
    );
}

/**
 * Renders buttons to view the homework of a live class on a board and to download its PGN.
 * Members below the Workshops tier see the upsell instead. Admins and the class's coaches can
 * also upload the PGN.
 */
export function HomeworkButtons({
    liveClass,
    date,
    homeworkName,
    onUpsell,
}: {
    liveClass: LiveClass;
    /** The date of the class the homework is for. */
    date: string;
    /** The name of the homework, if there is any. */
    homeworkName?: string;
    onUpsell: (tier: SubscriptionTier) => void;
}) {
    const t = useTranslations('learn.liveClasses.recordingsPage');
    const { user } = useAuth();
    const downloadRequest = useRequest();
    const uploadRequest = useRequest<string>();
    const [uploadedName, setUploadedName] = useState<string>();

    const canManage = canManageLiveClass(user, liveClass.coaches);
    const canUpload = useCanUploadHomework(liveClass);
    const name = uploadedName ?? homeworkName;
    if (!name && !canUpload) {
        return null;
    }

    const tier = getSubscriptionTier(user);
    const hasAccess =
        canManage ||
        (liveClass.courseId
            ? canAccessCourseContent(
                  {
                      id: liveClass.courseId,
                      includedTiers: liveClass.includedTiers,
                      availableForFreeUsers: liveClass.availableForFreeUsers,
                  },
                  user,
              )
            : tier === SubscriptionTier.Lecture || tier === SubscriptionTier.GameReview);

    const onDownload = async () => {
        if (!hasAccess) {
            onUpsell(SubscriptionTier.Lecture);
            return;
        }

        downloadRequest.onStart();
        try {
            const { homework } = (await getLiveClassHomework({ classId: liveClass.id, date })).data;
            downloadPgn(homework.name, homework.pgn);
            downloadRequest.onSuccess();
        } catch (err) {
            downloadRequest.onFailure(err);
        }
    };

    const onUpload = async (event: ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        // Lets the same file be picked again after a failure.
        event.target.value = '';
        if (!file) {
            return;
        }

        uploadRequest.onStart();
        try {
            const homework = await uploadHomework(liveClass.id, date, file);
            setUploadedName(homework.name);
            uploadRequest.onSuccess(t('homeworkSaved'));
        } catch (err) {
            uploadRequest.onFailure(err);
        }
    };

    return (
        <Stack
            spacing={1}
            sx={{
                flexShrink: 0,
                justifyContent: 'center',
                alignItems: { xs: 'flex-start', sm: 'stretch' },
                px: 2,
                pb: { xs: 2, sm: 0 },
            }}
        >
            <RequestSnackbar request={downloadRequest} />
            <RequestSnackbar request={uploadRequest} showSuccess />

            {name && (
                <Button
                    variant='contained'
                    startIcon={<Visibility />}
                    title={name}
                    {...(hasAccess
                        ? { component: Link, href: getHomeworkHref(liveClass, date) }
                        : { onClick: () => onUpsell(SubscriptionTier.Lecture) })}
                >
                    {t('viewHomework')}
                </Button>
            )}

            {name && (
                <Button
                    variant='outlined'
                    startIcon={<Download />}
                    loading={downloadRequest.isLoading()}
                    loadingPosition='start'
                    onClick={onDownload}
                    title={name}
                >
                    {t('downloadHomework')}
                </Button>
            )}

            {canUpload && (
                <Button
                    component='label'
                    size='small'
                    startIcon={<Upload />}
                    loading={uploadRequest.isLoading()}
                    loadingPosition='start'
                >
                    {name ? t('replaceHomework') : t('addHomework')}
                    <input type='file' accept='.pgn' hidden onChange={onUpload} />
                </Button>
            )}
        </Stack>
    );
}
