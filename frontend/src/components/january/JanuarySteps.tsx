'use client';

import {
    Body,
    Condensed,
    HAIRLINE,
    Heading,
    INK_RAISED,
    MUTED,
    ORANGE,
    revealSx,
    Section,
} from '@/app/[locale]/class/sections/shared';
import { anton } from '@/components/landing/fonts';
import { fontFamily } from '@/style/font';
import { CalendarMonth, FileDownload } from '@mui/icons-material';
import { Box, Button, Stack, Typography } from '@mui/material';
import { useSyncExternalStore } from 'react';
import { MEMBER_COHORT_LINE, MEMBER_STEPS, SEMINAR_COPY } from './content';
import {
    formatSeminarTime,
    JANUARY_SEMINARS,
    JanuarySeminar,
    seminarGoogleCalendarUrl,
    seminarIcs,
} from './promo';

export const SEMINARS_ELEMENT_ID = 'seminars';

const SERVER_TIME_ZONE = 'America/New_York';
const subscribeToNothing = () => () => undefined;

/** The viewer's time zone. The server renders US Eastern, then the browser corrects it. */
function useTimeZone(): string {
    return useSyncExternalStore(
        subscribeToNothing,
        () => Intl.DateTimeFormat().resolvedOptions().timeZone,
        () => SERVER_TIME_ZONE,
    );
}

function SeminarCard({
    seminar,
    timeZone,
    onAdd,
}: {
    seminar: JanuarySeminar;
    timeZone: string;
    onAdd: (seminar: JanuarySeminar, calendar: 'google' | 'ics') => void;
}) {
    return (
        <Box
            data-testid={seminar.id}
            sx={{
                p: { xs: 2.5, md: 3 },
                borderRadius: 3,
                bgcolor: INK_RAISED,
                border: `1px solid ${HAIRLINE}`,
            }}
        >
            <Condensed sx={{ fontSize: { xs: '1.75rem', md: '2rem' } }}>
                {formatSeminarTime(seminar, timeZone)}
            </Condensed>
            <Typography variant='body2' sx={{ mt: 0.5, color: MUTED }}>
                {seminar.minutes} minutes with {seminar.host}. Shown in your time,{' '}
                {timeZone.replace(/_/g, ' ')}.
            </Typography>
            <Stack direction='row' sx={{ mt: 2, gap: 1, flexWrap: 'wrap' }}>
                <Button
                    component='a'
                    href={seminarGoogleCalendarUrl(seminar)}
                    target='_blank'
                    rel='noopener'
                    onClick={() => onAdd(seminar, 'google')}
                    variant='outlined'
                    color='inherit'
                    startIcon={<CalendarMonth />}
                    sx={{ minHeight: 44, borderColor: 'rgba(255, 255, 255, 0.5)' }}
                >
                    Add to Google Calendar
                </Button>
                <Button
                    component='a'
                    href={`data:text/calendar;charset=utf-8,${encodeURIComponent(seminarIcs(seminar))}`}
                    download={`chessdojo-${seminar.id}.ics`}
                    onClick={() => onAdd(seminar, 'ics')}
                    color='inherit'
                    startIcon={<FileDownload />}
                    sx={{ minHeight: 44, color: MUTED }}
                >
                    Other calendars
                </Button>
            </Stack>
        </Box>
    );
}

/** The two orientation seminars of the cohort's first week, in the viewer's own time. */
export function JanuarySeminars({
    onAddSeminar,
}: {
    onAddSeminar: (seminar: JanuarySeminar, calendar: 'google' | 'ics') => void;
}) {
    const timeZone = useTimeZone();

    return (
        <Section
            id={SEMINARS_ELEMENT_ID}
            sx={{
                pt: { xs: '4rem', md: '6rem' },
                pb: { xs: '0.5rem', md: '1rem' },
                scrollMarginTop: 'var(--navbar-height, 0px)',
            }}
        >
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', md: '1fr 1.25fr' },
                    gap: { xs: 3, md: 7 },
                    alignItems: 'start',
                }}
            >
                <Heading description={SEMINAR_COPY.body} sx={{ mb: 0 }}>
                    {SEMINAR_COPY.heading}
                </Heading>
                <Stack sx={{ gap: 2 }}>
                    {JANUARY_SEMINARS.map((seminar) => (
                        <SeminarCard
                            key={seminar.id}
                            seminar={seminar}
                            timeZone={timeZone}
                            onAdd={onAddSeminar}
                        />
                    ))}
                </Stack>
            </Box>
        </Section>
    );
}

/** How a member from before the cohort earns the half-price upgrade, in three steps. */
export function JanuaryMemberSteps() {
    return (
        <Section sx={{ pb: { xs: '3.5rem', md: '5rem' } }}>
            <Heading>How the January upgrade works</Heading>

            <Box
                component='ol'
                data-testid='january-member-steps'
                sx={{
                    m: 0,
                    p: 0,
                    listStyle: 'none',
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', md: 'repeat(3, 1fr)' },
                    columnGap: { md: 5 },
                }}
            >
                {MEMBER_STEPS.map((step, index) => (
                    <Box
                        component='li'
                        key={step.title}
                        sx={{ ...revealSx, py: 3, borderTop: `1px solid ${HAIRLINE}` }}
                    >
                        <Typography
                            aria-hidden
                            sx={{
                                fontFamily: (theme) => fontFamily(theme, anton),
                                fontSize: '3rem',
                                lineHeight: 1,
                                color: ORANGE,
                            }}
                        >
                            {index + 1}
                        </Typography>
                        <Condensed
                            component='h3'
                            sx={{ mt: 1.5, fontSize: { xs: '1.6rem', md: '1.85rem' } }}
                        >
                            {step.title}
                        </Condensed>
                        <Body sx={{ mt: 1, fontSize: '1.08rem' }}>{step.description}</Body>
                    </Box>
                ))}
            </Box>

            <Body sx={{ mt: 2 }}>{MEMBER_COHORT_LINE}</Body>
        </Section>
    );
}
