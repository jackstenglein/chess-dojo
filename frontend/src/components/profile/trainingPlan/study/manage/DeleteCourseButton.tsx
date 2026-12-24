import { DeleteOutlined, MoreVert } from '@mui/icons-material';
import {
    Alert,
    Button,
    ButtonProps,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    IconButton,
    Menu,
    MenuItem,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { deleteCourse } from '../courseEditor';

export type DeleteResult =
    Awaited<ReturnType<typeof deleteCourse>> | { ok: false; error: 'savePending' };
type DeleteFailure = Exclude<Extract<DeleteResult, { ok: false }>['error'], 'notFound'>;

export interface DeleteCourseButtonProps {
    name: string;
    chapters?: number;
    label: string;
    variant?: ButtonProps['variant'];
    inMenu?: boolean;
    onDelete: () => Promise<DeleteResult>;
    /** Run after deletion even if another user deleted the course first. */
    onDeleted: () => void;
}

export function DeleteCourseButton({
    name,
    chapters,
    label,
    variant,
    inMenu,
    onDelete,
    onDeleted,
}: DeleteCourseButtonProps) {
    const t = useTranslations('study.manage');
    const [status, setStatus] = useState<'closed' | 'confirming' | 'deleting' | DeleteFailure>(
        'closed',
    );
    const [menu, setMenu] = useState<HTMLElement>();
    const deleting = status === 'deleting';
    const failure =
        status !== 'closed' && status !== 'confirming' && !deleting ? status : undefined;

    const close = () => {
        if (!deleting) setStatus('closed');
    };
    const confirm = async () => {
        setStatus('deleting');
        const result = await onDelete();
        if (result.ok || result.error === 'notFound') {
            setStatus('closed');
            onDeleted();
        } else {
            setStatus(result.error);
        }
    };

    return (
        <>
            {inMenu ? (
                <>
                    <IconButton
                        size='small'
                        aria-label={t('settings.courseActions', { name: name || t('untitled') })}
                        onClick={(event) => setMenu(event.currentTarget)}
                        sx={{ flexShrink: 0 }}
                    >
                        <MoreVert fontSize='small' />
                    </IconButton>
                    <Menu anchorEl={menu} open={!!menu} onClose={() => setMenu(undefined)}>
                        <MenuItem
                            onClick={() => {
                                setMenu(undefined);
                                setStatus('confirming');
                            }}
                        >
                            {label}
                        </MenuItem>
                    </Menu>
                </>
            ) : (
                <Button
                    color='error'
                    variant={variant}
                    size='small'
                    startIcon={<DeleteOutlined />}
                    onClick={() => setStatus('confirming')}
                    sx={{ flexShrink: 0 }}
                >
                    {label}
                </Button>
            )}
            <Dialog open={status !== 'closed'} onClose={close}>
                <DialogTitle>
                    {t('settings.deleteTitle', { name: name || t('untitled') })}
                </DialogTitle>
                <DialogContent>
                    <DialogContentText>
                        {chapters === undefined
                            ? t('settings.deleteBodyAll')
                            : t('settings.deleteBody', { count: chapters })}
                    </DialogContentText>
                    {failure && (
                        <Alert severity='warning' variant='outlined' sx={{ mt: 2 }}>
                            {t(`settings.deleteFailed.${failure}`)}
                        </Alert>
                    )}
                </DialogContent>
                <DialogActions>
                    <Button onClick={close} disabled={deleting}>
                        {t('cancel')}
                    </Button>
                    <Button
                        color='error'
                        variant='contained'
                        disabled={deleting}
                        onClick={() => void confirm()}
                    >
                        {t('settings.deleteConfirm')}
                    </Button>
                </DialogActions>
            </Dialog>
        </>
    );
}
