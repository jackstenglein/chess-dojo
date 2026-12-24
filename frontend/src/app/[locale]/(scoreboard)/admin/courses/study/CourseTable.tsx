import { Link } from '@/components/navigation/Link';
import { CourseCover } from '@/components/profile/trainingPlan/study/CourseCover';
import {
    COURSE_KINDS,
    CourseKind,
    CourseSummary,
} from '@/components/profile/trainingPlan/study/courseEditor';
import { dojoCohorts } from '@/database/user';
import {
    Box,
    Button,
    MenuItem,
    Stack,
    TextField,
    Typography,
    useMediaQuery,
    useTheme,
} from '@mui/material';
import { DataGridPro, GridColDef, GridRenderCellParams, GridSortModel } from '@mui/x-data-grid-pro';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { assignmentTitle, cohortRanges, CourseAssignments } from './courseAssignments';

export type CourseRow = CourseSummary & {
    details: 'loading' | 'failed' | { kind?: CourseKind; chapters: number };
};

const rowId = (row: CourseRow) => row.ref.id;
const byName: GridSortModel = [{ field: 'name', sort: 'asc' }];
const autoHeight = () => 'auto' as const;

export function CourseTable({
    rows,
    loading,
    assignments,
}: {
    rows: CourseRow[];
    loading: boolean;
    assignments?: CourseAssignments | 'failed' | 'loading';
}) {
    const t = useTranslations('study');
    const [query, setQuery] = useState('');
    const [kind, setKind] = useState('all');
    const [audience, setAudience] = useState('all');
    const [cohort, setCohort] = useState('all');
    const [sortModel, setSortModel] = useState<GridSortModel>(byName);
    const personal = assignments === undefined;
    const compact = useMediaQuery(useTheme().breakpoints.down('sm')) && !personal;
    const trimmed = query.trim().toLocaleLowerCase();
    const specificCohort = cohort !== 'all' && cohort !== 'unassigned';
    const visible = useMemo(() => {
        const filtered = rows.flatMap((row) => {
            if (
                !row.name.toLocaleLowerCase().includes(trimmed) ||
                (audience !== 'all' && row.audience !== audience) ||
                (kind !== 'all' &&
                    (typeof row.details !== 'object' || (row.details.kind ?? 'unset') !== kind))
            )
                return [];
            const assigned = assignments instanceof Map ? (assignments.get(row.ref.id) ?? []) : [];
            const tasks = specificCohort
                ? assigned.filter((item) => item.cohorts.includes(cohort))
                : assigned;
            if ((cohort === 'unassigned' && assigned.length) || (specificCohort && !tasks.length))
                return [];
            const cohorts = dojoCohorts.filter((value) =>
                assigned.some((item) => item.cohorts.includes(value)),
            );
            return [{ ...row, tasks, cohorts }];
        });
        return specificCohort
            ? filtered.sort((a, b) => a.tasks[0].order - b.tasks[0].order)
            : filtered;
    }, [rows, trimmed, audience, kind, cohort, assignments, specificCohort]);
    type DisplayRow = (typeof visible)[number];

    const audienceLabels = useMemo(
        () => ({
            editors: personal ? t('overview.private') : t('manage.audiences.dojo.editors'),
            members: personal ? t('overview.visibleToMembers') : t('manage.audiences.dojo.members'),
        }),
        [personal, t],
    );
    const columns = useMemo((): GridColDef<DisplayRow>[] => {
        const unknown =
            assignments === 'failed'
                ? t('admin.unavailable')
                : assignments === 'loading'
                  ? '…'
                  : undefined;
        const taskNames = (row: DisplayRow) =>
            unknown ??
            (row.tasks.length
                ? row.tasks.map(({ task }) => (
                      <Box key={task.id}>{assignmentTitle(task, cohort)}</Box>
                  ))
                : t('admin.noTask'));
        const taskColumn: GridColDef<DisplayRow> = {
            field: 'task',
            headerName: t('admin.task'),
            minWidth: 175,
            flex: 1.8,
            sortable: false,
            renderCell: ({ row }) => <Box>{taskNames(row)}</Box>,
        };
        const cohortColumn: GridColDef<DisplayRow> = {
            field: 'cohorts',
            headerName: t('admin.cohorts'),
            width: compact ? 120 : 128,
            valueGetter: (_, row) =>
                row.cohorts.length ? dojoCohorts.indexOf(row.cohorts[0]) : null,
            getSortComparator: (direction) => (a: number | null, b: number | null) =>
                a === b
                    ? 0
                    : a === null
                      ? 1
                      : b === null
                        ? -1
                        : direction === 'asc'
                          ? a - b
                          : b - a,
            renderCell: ({ row }) =>
                unknown ??
                (row.cohorts.length === dojoCohorts.length
                    ? t('admin.allCohorts')
                    : cohortRanges(row.cohorts) || '—'),
        };
        return [
            {
                field: 'name',
                headerName: t('manage.selected.name'),
                minWidth: 200,
                flex: 1.8,
                valueGetter: (_, row) => row.name || t('manage.untitled'),
                renderCell: ({ row, value }) => (
                    <Stack
                        direction='row'
                        sx={{ alignItems: 'center', gap: 1, minWidth: 0, height: '100%' }}
                    >
                        <CourseCover src={row.coverUrl} kind={row.kind} size={32} />
                        <Box sx={{ minWidth: 0 }}>
                            <Box>{value}</Box>
                            {compact && (
                                <Typography
                                    variant='caption'
                                    component='div'
                                    color='text.secondary'
                                >
                                    {taskNames(row)}
                                </Typography>
                            )}
                        </Box>
                    </Stack>
                ),
            },
            ...(!personal ? [...(compact ? [] : [taskColumn]), cohortColumn] : []),
            {
                field: 'kind',
                headerName: t('manage.settings.kind'),
                minWidth: 105,
                flex: 0.8,
                valueGetter: (_, { details }) =>
                    typeof details === 'object'
                        ? details.kind
                            ? t(`manage.kinds.${details.kind}`)
                            : t('admin.unsetKind')
                        : null,
                renderCell: ({
                    value,
                    row,
                }: GridRenderCellParams<CourseRow, string | number | null>) =>
                    value ?? (row.details === 'failed' ? t('admin.unavailable') : '…'),
            },
            {
                field: 'chapters',
                type: 'number',
                headerName: t('admin.chapters'),
                width: 110,
                valueGetter: (_, { details }) =>
                    typeof details === 'object' ? details.chapters : null,
                renderCell: ({
                    value,
                    row,
                }: GridRenderCellParams<CourseRow, string | number | null>) =>
                    value ?? (row.details === 'failed' ? t('admin.unavailable') : '…'),
            },
            {
                field: 'audience',
                headerName: t('manage.settings.audience'),
                minWidth: 165,
                flex: 1,
                valueGetter: (_, row) => audienceLabels[row.audience],
            },
            {
                field: 'actions',
                headerName: t('admin.actions'),
                width: 164,
                sortable: false,
                renderCell: ({ row, tabIndex }) => {
                    const href = `/study/course/${row.ref.type}/${encodeURIComponent(row.ref.id)}`;
                    return (
                        <Stack direction='row' sx={{ height: 1, alignItems: 'center', gap: 0.5 }}>
                            <Button component={Link} href={href} size='small' tabIndex={tabIndex}>
                                {t('overview.read')}
                            </Button>
                            <Button
                                component={Link}
                                href={`${href}/manage`}
                                size='small'
                                variant='outlined'
                                tabIndex={tabIndex}
                            >
                                {t('overview.manage')}
                            </Button>
                        </Stack>
                    );
                },
            },
        ];
    }, [t, audienceLabels, personal, compact, cohort, assignments]);
    return (
        <Stack spacing={2}>
            {!personal && (
                <Typography variant='body2' color='text.secondary'>
                    {t('admin.assignmentHelp')}
                </Typography>
            )}
            <Stack direction={{ xs: 'column', sm: 'row' }} sx={{ gap: 1.5 }}>
                {!personal && (
                    <TextField
                        select
                        size='small'
                        label={t('admin.cohort')}
                        value={cohort}
                        disabled={!(assignments instanceof Map)}
                        onChange={(event) => {
                            const value = event.target.value;
                            setCohort(value);
                            setSortModel(value === 'all' || value === 'unassigned' ? byName : []);
                        }}
                        sx={{ minWidth: 165 }}
                    >
                        <MenuItem value='all'>{t('admin.allCohorts')}</MenuItem>
                        {dojoCohorts.map((value) => (
                            <MenuItem key={value} value={value}>
                                {value}
                            </MenuItem>
                        ))}
                        <MenuItem value='unassigned'>{t('admin.noTask')}</MenuItem>
                    </TextField>
                )}
                <TextField
                    size='small'
                    label={t('admin.search')}
                    value={query}
                    onChange={(event) => setQuery(event.target.value)}
                    sx={{ flex: 1 }}
                />
                <TextField
                    select
                    size='small'
                    label={t('manage.settings.kind')}
                    value={kind}
                    onChange={(event) => setKind(event.target.value)}
                    sx={{ minWidth: 150 }}
                >
                    <MenuItem value='all'>{t('admin.allKinds')}</MenuItem>
                    {COURSE_KINDS.map((value) => (
                        <MenuItem key={value} value={value}>
                            {t(`manage.kinds.${value}`)}
                        </MenuItem>
                    ))}
                    <MenuItem value='unset'>{t('admin.unsetKind')}</MenuItem>
                </TextField>
                <TextField
                    select
                    size='small'
                    label={t('manage.settings.audience')}
                    value={audience}
                    onChange={(event) => setAudience(event.target.value)}
                    sx={{ minWidth: 195 }}
                >
                    <MenuItem value='all'>{t('admin.allAudiences')}</MenuItem>
                    <MenuItem value='editors'>{audienceLabels.editors}</MenuItem>
                    <MenuItem value='members'>{audienceLabels.members}</MenuItem>
                </TextField>
            </Stack>
            <Box sx={{ display: 'flex', flexDirection: 'column', maxHeight: '70vh' }}>
                <DataGridPro<DisplayRow>
                    aria-label={t(personal ? 'admin.memberCourses' : 'admin.dojoCourses')}
                    rows={visible}
                    getRowId={rowId}
                    columns={columns}
                    loading={loading}
                    sortModel={sortModel}
                    onSortModelChange={setSortModel}
                    disableRowSelectionOnClick
                    disableColumnMenu
                    rowHeight={48}
                    getRowHeight={personal ? undefined : autoHeight}
                    sx={
                        personal
                            ? undefined
                            : {
                                  '& .MuiDataGrid-cell': {
                                      display: 'flex',
                                      alignItems: 'center',
                                      minHeight: 48,
                                      py: 1,
                                      whiteSpace: 'normal',
                                      lineHeight: 1.4,
                                  },
                                  '& .MuiDataGrid-cell--textRight': { justifyContent: 'flex-end' },
                              }
                    }
                    pagination
                    initialState={{
                        pagination: { paginationModel: { page: 0, pageSize: 25 } },
                    }}
                    pageSizeOptions={[10, 25, 50, 100]}
                    localeText={{
                        noRowsLabel: rows.length ? t('admin.noMatches') : t('admin.empty'),
                    }}
                />
            </Box>
        </Stack>
    );
}
