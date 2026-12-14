import { Edit } from '@mui/icons-material';
import { Stack } from '@mui/material';
import { useTranslations } from 'next-intl';
import { inheritedMode } from '../book';
import { CourseSettings, EditOp, ItemView, SectionView } from '../courseEditor';
import { CommitField, FieldDraft } from './CommitField';
import { ItemOfferedModesSelect } from './ItemOfferedModesSelect';
import { ModeSelect, SideSelect } from './ItemSelects';
import { LinkButton } from './LinkButton';
import { ManageCard } from './ManageCard';

export interface SelectedItemCardProps {
    item: ItemView;
    /** The item's section. Its mode settings come before the course's. */
    section: SectionView | undefined;
    course: Pick<CourseSettings, 'defaultMode' | 'offeredModes'>;
    fieldDraft: FieldDraft;
    /** Apply the edit or show the error and return false. */
    apply: (op: EditOp) => boolean;
    /** The Reader URL becomes available after the first save. */
    readerHref?: string;
    /** Open the Reader after saving the course. */
    onFollow: (href: string) => void;
}

export function SelectedItemCard({
    item,
    section,
    course,
    fieldDraft,
    apply,
    readerHref,
    onFollow,
}: SelectedItemCardProps) {
    const t = useTranslations('study.manage');
    const inherited = inheritedMode(item.pgn, section, course, false);
    return (
        <ManageCard title={t('selected.title')} data-testid='selected-item'>
            <Stack sx={{ gap: 2.5 }}>
                {/* Keyed by the item, so a title typed for one chapter never commits to another. */}
                <CommitField
                    key={item.id}
                    fieldDraft={fieldDraft}
                    label={t('selected.name')}
                    value={item.title}
                    onCommit={(title) => apply({ type: 'renameItem', item: item.id, title })}
                    fullWidth
                />
                <Stack direction='row' sx={{ gap: 1 }}>
                    <ModeSelect
                        look='field'
                        value={item.settings.mode}
                        inherited={inherited}
                        onChange={(mode) =>
                            apply({ type: 'setItemSettings', items: [item.id], settings: { mode } })
                        }
                    />
                    <SideSelect
                        look='field'
                        value={item.settings.side}
                        onChange={(side) =>
                            apply({ type: 'setItemSettings', items: [item.id], settings: { side } })
                        }
                    />
                </Stack>
                <ItemOfferedModesSelect
                    item={item}
                    openingMode={
                        item.settings.mode === 'inherit' ? inherited.mode : item.settings.mode
                    }
                    sectionModes={section?.offeredModes}
                    courseModes={course.offeredModes}
                    apply={apply}
                />
                <LinkButton
                    href={readerHref && `${readerHref}?item=${encodeURIComponent(item.key)}&edit=1`}
                    onFollow={onFollow}
                    variant='outlined'
                    startIcon={<Edit />}
                    sx={{ alignSelf: 'flex-start' }}
                >
                    {t('selected.editMoves')}
                </LinkButton>
            </Stack>
        </ManageCard>
    );
}
