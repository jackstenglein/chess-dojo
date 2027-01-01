import { Dialog, DialogProps } from '@mui/material';
import { useIsPhone } from './useIsPhone';

/** A dialog with a form, which fills the screen on phones. */
export function FormDialog(props: DialogProps) {
    return <Dialog fullWidth maxWidth='sm' fullScreen={useIsPhone()} {...props} />;
}
