'use client';

import {
    BLUE_BAND,
    Body,
    Condensed,
    HAIRLINE,
    Heading,
    INK,
    INK_RAISED,
    MUTED,
    ORANGE,
    revealSx,
    Section,
} from '@/app/[locale]/class/sections/shared';
import { anton } from '@/components/landing/fonts';
import jesseImage from '@/components/landing/jesse.webp';
import { fontFamily } from '@/style/font';
import { CalendarMonth, FileDownload, Videocam } from '@mui/icons-material';
import { Box, Button, Stack, Typography } from '@mui/material';
import Image from 'next/image';
import { useSyncExternalStore } from 'react';
import { MEMBER_COHORT_LINE, MEMBER_STEPS, SEMINAR_COPY } from './content';
import {
    formatSeminarDay,
    formatSeminarTime,
    hasSeminarEnded,
    JANUARY_SEMINARS,
    JanuarySeminar,
    seminarGoogleCalendarUrl,
    seminarIcs,
} from './promo';
import { useJanuaryNow } from './useJanuaryNow';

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

/** A 16:9 cover with GM Jesse Kraai. Type is sized to the cover, so it scales with the card. */
function SeminarThumbnail({ day, background }: { day: string; background: string }) {
    return (
        <Box
            aria-hidden
            sx={{
                position: 'relative',
                aspectRatio: '16 / 9',
                overflow: 'hidden',
                background,
                containerType: 'inline-size',
            }}
        >
            <Box
                sx={{
                    position: 'absolute',
                    right: '-1.5%',
                    top: '7%',
                    width: '50%',
                    '& img': { display: 'block', width: '100%', height: 'auto' },
                }}
            >
                <Image src={jesseImage} alt='' sizes='(max-width: 900px) 50vw, 300px' />
            </Box>
            <Stack
                sx={{
                    position: 'absolute',
                    inset: 0,
                    justifyContent: 'center',
                    pl: '6cqw',
                    color: 'white',
                }}
            >
                <Typography
                    component='span'
                    sx={{
                        fontFamily: (theme) => fontFamily(theme, anton),
                        fontSize: '8.8cqw',
                        lineHeight: 1.12,
                    }}
                >
                    {day}
                    <br />
                    orientation
                </Typography>
                <Condensed component='span' sx={{ mt: '2cqw', fontSize: '4.3cqw' }}>
                    Live with GM Jesse Kraai
                </Condensed>
            </Stack>
        </Box>
    );
}

const THUMBNAIL_BACKGROUNDS = [INK, BLUE_BAND];

/** What was clicked on a seminar card. */
type SeminarAction = 'meet' | 'calendar_google' | 'calendar_ics';

function SeminarCard({
    seminar,
    background,
    timeZone,
    ended,
    onAction,
}: {
    seminar: JanuarySeminar;
    background: string;
    timeZone: string;
    ended: boolean;
    onAction: (action: SeminarAction) => void;
}) {
    return (
        <Box
            data-testid={seminar.id}
            sx={{
                overflow: 'hidden',
                borderRadius: 3,
                bgcolor: INK_RAISED,
                border: `1px solid ${HAIRLINE}`,
            }}
        >
            <SeminarThumbnail day={formatSeminarDay(seminar, timeZone)} background={background} />
            <Box sx={{ p: { xs: 2.5, md: 3 } }}>
                <Condensed sx={{ fontSize: { xs: '1.75rem', md: '2rem' } }}>
                    {formatSeminarTime(seminar, timeZone)}
                </Condensed>
                <Typography variant='body2' sx={{ mt: 0.5, color: MUTED }}>
                    {seminar.minutes} minutes with {seminar.host}. Shown in your time,{' '}
                    {timeZone.replace(/_/g, ' ')}.
                </Typography>
                {!ended && (
                    <Button
                        component='a'
                        href={seminar.meetUrl}
                        target='_blank'
                        rel='noopener'
                        onClick={() => onAction('meet')}
                        variant='contained'
                        startIcon={<Videocam />}
                        sx={{ mt: 2, minHeight: 44 }}
                    >
                        Join on Google Meet
                    </Button>
                )}
                <Stack direction='row' sx={{ mt: 1, gap: 1, flexWrap: 'wrap' }}>
                    <Button
                        component='a'
                        href={seminarGoogleCalendarUrl(seminar)}
                        target='_blank'
                        rel='noopener'
                        onClick={() => onAction('calendar_google')}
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
                        onClick={() => onAction('calendar_ics')}
                        color='inherit'
                        startIcon={<FileDownload />}
                        sx={{ minHeight: 44, color: MUTED }}
                    >
                        Other calendars
                    </Button>
                </Stack>
            </Box>
        </Box>
    );
}

/** The two orientation seminars of the cohort's first week, in the viewer's own time. */
export function JanuarySeminars({
    onSeminarAction,
}: {
    onSeminarAction: (action: SeminarAction) => void;
}) {
    const timeZone = useTimeZone();
    const now = useJanuaryNow();

    return (
        <Section
            id={SEMINARS_ELEMENT_ID}
            sx={{
                pt: { xs: '4rem', md: '6rem' },
                pb: { xs: '0.5rem', md: '1rem' },
                scrollMarginTop: 'var(--navbar-height, 0px)',
            }}
        >
            <Heading description={SEMINAR_COPY.body}>{SEMINAR_COPY.heading}</Heading>
            <Box
                sx={{
                    display: 'grid',
                    gridTemplateColumns: { xs: '1fr', md: '1fr 1fr' },
                    gap: { xs: 2.5, md: 3 },
                }}
            >
                {JANUARY_SEMINARS.map((seminar, index) => (
                    <SeminarCard
                        key={seminar.id}
                        seminar={seminar}
                        background={THUMBNAIL_BACKGROUNDS[index % THUMBNAIL_BACKGROUNDS.length]}
                        timeZone={timeZone}
                        ended={!!now && hasSeminarEnded(seminar, now)}
                        onAction={onSeminarAction}
                    />
                ))}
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
