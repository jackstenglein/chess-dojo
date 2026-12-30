'use client';

import { getLiveClassHomework } from '@/api/liveClassesApi';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { DefaultUnderboardTab } from '@/board/pgn/boardTools/underboard/underboardTabs';
import PgnBoard, { PgnBoardApi } from '@/board/pgn/PgnBoard';
import { Link } from '@/components/navigation/Link';
import PgnErrorBoundary from '@/games/view/PgnErrorBoundary';
import LoadingPage from '@/loading/LoadingPage';
import { ArrowBack, FormatListNumbered, NavigateBefore, NavigateNext } from '@mui/icons-material';
import { Button, CardContent, Container, IconButton, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useParams } from 'next/navigation';
import { useEffect, useMemo, useRef, useState } from 'react';
import PgnSelector from '../../../../../courses/[type]/[id]/[chapter]/[module]/PgnSelector';
import { getHomeworkPositions, HomeworkPosition } from '../../../homeworkPositions';

/**
 * Shows every position of a live class homework on an analysis board, with a list to switch
 * between them. There is no engine, so that students solve the positions themselves.
 */
export function HomeworkPage() {
    const t = useTranslations('learn.liveClasses.homeworkPage');
    const { classId, date } = useParams<{ classId: string; date: string }>();
    const request = useRequest<{ name: string; positions: HomeworkPosition[] }>();

    useEffect(() => {
        if (request.isSent()) {
            return;
        }
        request.onStart();
        getLiveClassHomework({ classId, date })
            .then(({ data }) =>
                request.onSuccess({
                    name: data.homework.name,
                    positions: getHomeworkPositions(data.homework.pgn),
                }),
            )
            .catch((err: unknown) => request.onFailure(err));
    }, [request, classId, date]);

    if (!request.data && !request.isFailure()) {
        return <LoadingPage />;
    }

    const back = (
        <Button component={Link} href={`/learn/live-classes/${classId}`} startIcon={<ArrowBack />}>
            {t('back')}
        </Button>
    );

    if (!request.data?.positions.length) {
        return (
            <Container sx={{ py: 5 }}>
                <RequestSnackbar request={request} />
                {back}
                <Typography sx={{ mt: 2 }}>{t('unavailable')}</Typography>
            </Container>
        );
    }

    return <HomeworkBoard {...request.data} back={back} />;
}

function HomeworkBoard({
    name,
    positions,
    back,
}: {
    name: string;
    positions: HomeworkPosition[];
    back: React.ReactNode;
}) {
    const t = useTranslations('learn.liveClasses.homeworkPage');
    const boardRef = useRef<PgnBoardApi>(null);
    const [index, setIndex] = useState(0);
    /** The PGNs of the positions visited so far, with the moves the student added. */
    const [worked, setWorked] = useState<Record<number, string>>({});

    const headers = useMemo(
        () =>
            positions.map((position) => ({
                PgnName: position.name ?? t(`${position.toMove}ToPlay`),
                White: '',
                Black: '',
                Result: '',
            })),
        [positions, t],
    );

    const onSelect = (next: number) => {
        if (next === index) {
            return;
        }
        const pgn = boardRef.current?.getPgn();
        if (pgn) {
            setWorked((prev) => ({ ...prev, [index]: pgn }));
        }
        setIndex(next);
    };

    const pgn = worked[index] ?? positions[index].pgn;

    return (
        <Container
            maxWidth={false}
            sx={(theme) => ({
                pt: 2,
                pb: 4,
                // On phones the notation sits between the board and the positions, and would
                // otherwise leave a gap as high as the board while there are no moves.
                [theme.breakpoints.down('sm')]: { '& [data-notation-pane]': { height: 'auto' } },
            })}
        >
            <Stack
                direction='row'
                sx={{ alignItems: 'center', flexWrap: 'wrap', columnGap: 2, mb: 1 }}
            >
                {back}
                <Typography variant='h6' component='h1' sx={{ flexGrow: 1 }}>
                    {name}
                </Typography>
                <Stack direction='row' sx={{ alignItems: 'center' }}>
                    <IconButton
                        aria-label={t('previous')}
                        disabled={index === 0}
                        onClick={() => onSelect(index - 1)}
                    >
                        <NavigateBefore />
                    </IconButton>
                    <Typography data-testid='homework-position'>
                        {t('position', { current: index + 1, total: positions.length })}
                    </Typography>
                    <IconButton
                        aria-label={t('next')}
                        disabled={index === positions.length - 1}
                        onClick={() => onSelect(index + 1)}
                    >
                        <NavigateNext />
                    </IconButton>
                </Stack>
            </Stack>

            <PgnErrorBoundary pgn={pgn}>
                <PgnBoard
                    ref={boardRef}
                    pgn={pgn}
                    startOrientation={positions[index].orientation}
                    disableEngine
                    allowMoveDeletion
                    slotProps={{ pgnText: { hideResult: true } }}
                    initialUnderboardTab='positions'
                    underboardTabs={[
                        {
                            name: 'positions',
                            tooltip: t('positions'),
                            icon: <FormatListNumbered />,
                            element: (
                                <CardContent>
                                    <PgnSelector
                                        headers={headers}
                                        selectedIndex={index}
                                        setSelectedIndex={onSelect}
                                        noCard
                                    />
                                </CardContent>
                            ),
                        },
                        DefaultUnderboardTab.Editor,
                        DefaultUnderboardTab.Settings,
                    ]}
                />
            </PgnErrorBoundary>
        </Container>
    );
}
