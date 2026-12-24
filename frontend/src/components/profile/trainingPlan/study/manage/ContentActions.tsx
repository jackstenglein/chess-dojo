import {
    Add,
    ArrowDownward,
    ArrowUpward,
    ContentCopy,
    DeleteOutlined,
    DriveFileMoveOutlined,
    EditOutlined,
} from '@mui/icons-material';
import {
    Alert,
    Button,
    Dialog,
    DialogActions,
    DialogContent,
    DialogContentText,
    DialogTitle,
    Divider,
    ListItemIcon,
    ListItemText,
    Menu,
    MenuItem,
    Stack,
    TextField,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { EditOp, ItemId, ItemView, SectionId, SectionView } from '../courseEditor';
import { useDirtyDraft } from './CommitField';
import type { ContentsCardProps } from './ContentsCard';
import { editErrorText, kilobytes } from './CourseNotice';

type SectionNameEdit = Extract<EditOp, { type: 'addSection' | 'renameSection' }>;
export type ContentAction =
    | { type: 'menu'; anchor: HTMLElement; section: SectionView; item?: ItemView }
    | SectionNameEdit
    | { type: 'deleteSection'; section: SectionView }
    | { type: 'deleteItems'; items: ItemId[] }
    | { type: 'moveItems'; items: ItemId[]; section: SectionId };

export function ContentActions({
    action,
    show,
    outline,
    apply,
    onSelectItem,
    onAddChapters,
    onCopy,
    onCopySection,
    onMoved,
    onCheck,
    checked,
}: ContentsCardProps & {
    action: ContentAction;
    show: (action?: ContentAction) => void;
    onMoved: (id: SectionId) => void;
}) {
    const t = useTranslations('study.manage');
    const close = () => show();

    if (action.type === 'addSection' || action.type === 'renameSection') {
        return (
            <SectionNameDialog
                edit={action}
                onClose={close}
                onSave={(name) => {
                    const result = apply({ ...action, name });
                    if (result.ok) {
                        if (result.created.section) onMoved(result.created.section);
                        return;
                    }
                    if (action.type === 'renameSection' && result.error.kind === 'tooLarge') {
                        return t('contents.renameTooLarge', {
                            size: kilobytes(t, result.error.bytes),
                            limit: kilobytes(t, result.error.limit),
                        });
                    }
                    return editErrorText(t, result.error, outline);
                }}
            />
        );
    }

    if (action.type === 'moveItems') {
        return (
            <MoveDialog
                sections={outline.sections.filter((section) => !section.locked)}
                initial={action.section}
                count={action.items.length}
                onClose={close}
                onMove={(section, before) => {
                    if (
                        apply({ type: 'moveItems', items: action.items, to: { section, before } })
                            .ok
                    ) {
                        onCheck([]);
                        onMoved(section);
                    }
                    close();
                }}
            />
        );
    }

    if (action.type === 'deleteSection' || action.type === 'deleteItems') {
        const section = action.type === 'deleteSection' ? action.section : undefined;
        const items =
            action.type === 'deleteItems' ? action.items : action.section.items.map((i) => i.id);
        const count = items.length;
        return (
            <Dialog open onClose={close}>
                <DialogTitle>
                    {section
                        ? t('contents.deleteSectionTitle', {
                              name: section.name || t('contents.unnamedSection'),
                          })
                        : t('contents.deleteTitle', { count })}
                </DialogTitle>
                <DialogContent>
                    <DialogContentText>
                        {section
                            ? t('contents.deleteSectionBody', { count })
                            : t('contents.deleteBody')}
                    </DialogContentText>
                </DialogContent>
                <DialogActions>
                    <Button onClick={close}>{t('cancel')}</Button>
                    <Button
                        color='error'
                        variant='contained'
                        onClick={() => {
                            const result = section
                                ? apply({ type: 'deleteSection', section: section.id })
                                : apply({ type: 'deleteItems', items });
                            if (result.ok) onCheck(checked.filter((id) => !items.includes(id)));
                            close();
                        }}
                    >
                        {t('contents.deleteConfirm')}
                    </Button>
                </DialogActions>
            </Dialog>
        );
    }

    const { anchor, section, item } = action;
    const siblings = item ? section.items : outline.sections;
    const index = siblings.findIndex((s) => s.id === (item ?? section).id);
    const locked = section.locked;
    const openChapter = (id: ItemId) => {
        close();
        onSelectItem(id);
    };
    const move = (offset: -1 | 2) => {
        close();
        if (item)
            apply({
                type: 'moveItems',
                items: [item.id],
                to: { section: section.id, before: section.items[index + offset]?.id },
            });
        else
            apply({
                type: 'moveSection',
                section: section.id,
                before: outline.sections[index + offset]?.id,
            });
    };

    return (
        <Menu open anchorEl={anchor} onClose={close}>
            <MenuItem
                onClick={() =>
                    item
                        ? openChapter(item.id)
                        : show({ type: 'renameSection', section: section.id, name: section.name })
                }
            >
                <ListItemIcon>
                    <EditOutlined fontSize='small' />
                </ListItemIcon>
                {t(item ? 'contents.details' : 'contents.rename')}
            </MenuItem>
            <MenuItem
                disabled={locked}
                onClick={() => {
                    if (item) show({ type: 'moveItems', items: [item.id], section: section.id });
                    else {
                        close();
                        onAddChapters(section.id);
                    }
                }}
            >
                <ListItemIcon>
                    {item ? <DriveFileMoveOutlined fontSize='small' /> : <Add fontSize='small' />}
                </ListItemIcon>
                {t(item ? 'contents.moveSection' : 'contents.addChapters')}
            </MenuItem>
            <MenuItem disabled={index <= 0 || (!!item && locked)} onClick={() => move(-1)}>
                <ListItemIcon>
                    <ArrowUpward fontSize='small' />
                </ListItemIcon>
                {t('contents.moveUp')}
            </MenuItem>
            <MenuItem
                disabled={index >= siblings.length - 1 || (!!item && locked)}
                onClick={() => move(2)}
            >
                <ListItemIcon>
                    <ArrowDownward fontSize='small' />
                </ListItemIcon>
                {t('contents.moveDown')}
            </MenuItem>
            {(item ? onCopy : onCopySection) && (
                <MenuItem
                    disabled={locked}
                    onClick={() => {
                        close();
                        if (item) onCopy?.([item.id]);
                        else onCopySection?.(section.id);
                    }}
                >
                    <ListItemIcon>
                        <ContentCopy fontSize='small' />
                    </ListItemIcon>
                    {t(item ? 'contents.duplicateChapter' : 'contents.duplicateSection')}
                </MenuItem>
            )}
            <Divider />
            <MenuItem
                disabled={locked}
                sx={{ color: 'error.main' }}
                onClick={() => {
                    if (item) show({ type: 'deleteItems', items: [item.id] });
                    else if (section.items.length) show({ type: 'deleteSection', section });
                    else {
                        close();
                        apply({ type: 'deleteSection', section: section.id });
                    }
                }}
            >
                <ListItemIcon>
                    <DeleteOutlined fontSize='small' color='error' />
                </ListItemIcon>
                <ListItemText
                    primary={t(item ? 'contents.deleteChapter' : 'contents.deleteSection')}
                    secondary={locked ? t('contents.lockedShort') : undefined}
                />
            </MenuItem>
        </Menu>
    );
}

function MoveDialog({
    sections,
    initial,
    count,
    onClose,
    onMove,
}: {
    sections: SectionView[];
    initial: SectionId;
    count: number;
    onClose: () => void;
    onMove: (section: SectionId, before?: ItemId) => void;
}) {
    const t = useTranslations('study.manage');
    const [target, setTarget] = useState<string>(initial);
    const [position, setPosition] = useState('end');
    const section = sections.find((s) => s.id === target);
    return (
        <Dialog open onClose={onClose} fullWidth maxWidth='xs'>
            <DialogTitle>{t('contents.moveTitle', { count })}</DialogTitle>
            <DialogContent>
                <Stack spacing={2} sx={{ pt: 1 }}>
                    <TextField
                        select
                        label={t('contents.section')}
                        value={target}
                        onChange={(event) => setTarget(event.target.value)}
                    >
                        {sections.map((s) => (
                            <MenuItem value={s.id} key={s.id}>
                                {s.name || t('contents.unnamedSection')}
                            </MenuItem>
                        ))}
                    </TextField>
                    <TextField
                        select
                        label={t('contents.position')}
                        value={position}
                        onChange={(event) => setPosition(event.target.value)}
                    >
                        <MenuItem value='end'>{t('contents.end')}</MenuItem>
                        <MenuItem value='start'>{t('contents.start')}</MenuItem>
                    </TextField>
                </Stack>
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose}>{t('cancel')}</Button>
                <Button
                    variant='contained'
                    disabled={!section}
                    onClick={() =>
                        section &&
                        onMove(section.id, position === 'start' ? section.items[0]?.id : undefined)
                    }
                >
                    {t('contents.move')}
                </Button>
            </DialogActions>
        </Dialog>
    );
}
function SectionNameDialog({
    edit,
    onClose,
    onSave,
}: {
    edit: SectionNameEdit;
    onClose: () => void;
    onSave: (name: string) => string | undefined;
}) {
    const t = useTranslations('study.manage');
    const [name, setName] = useState(edit.name);
    const [failure, setFailure] = useState<string>();
    useDirtyDraft(name !== edit.name);
    const save = () => {
        const sectionName = name.trim() || edit.name;
        if (edit.type === 'addSection' || sectionName !== edit.name) {
            const error = onSave(sectionName);
            if (error) {
                setFailure(error);
                return;
            }
        }
        onClose();
    };
    return (
        <Dialog open onClose={onClose} fullWidth maxWidth='xs'>
            <DialogTitle>
                {t(edit.type === 'addSection' ? 'contents.addSection' : 'contents.renameTitle')}
            </DialogTitle>
            <DialogContent>
                <TextField
                    autoFocus
                    fullWidth
                    label={t('contents.sectionName')}
                    value={name}
                    onChange={(event) => {
                        setName(event.target.value);
                        setFailure(undefined);
                    }}
                    onKeyDown={(event) => event.key === 'Enter' && save()}
                    sx={{ mt: 1 }}
                />
                {failure && (
                    <Alert severity='warning' variant='outlined' sx={{ mt: 2 }}>
                        {failure}
                    </Alert>
                )}
            </DialogContent>
            <DialogActions>
                <Button onClick={onClose}>{t('cancel')}</Button>
                <Button variant='contained' onClick={save}>
                    {t('contents.save')}
                </Button>
            </DialogActions>
        </Dialog>
    );
}
