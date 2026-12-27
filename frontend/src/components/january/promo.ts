import {
    getSubscriptionTier,
    SubscriptionStatus,
    SubscriptionTier,
    User,
} from '@jackstenglein/chess-dojo-common/src/database/user';

/**
 * The January Starter Cohort promotion. Every date and term of the offer lives in
 * this file, so a change to the offer is a change here and nowhere else.
 *
 * Days end at midnight US Pacific (08:00 UTC), like the banner dates.
 */
export const JANUARY_PROMO = {
    name: 'January Starter Cohort',
    /** The page the offer lives on. /january redirects here. */
    path: '/live-classes',
    signupOpensAt: '2026-12-20T08:00:00.000Z',
    /** The gift angle runs through December 25. The resolution angle follows. */
    resolutionAngleAt: '2026-12-26T08:00:00.000Z',
    /** Signups close at the end of January 7. */
    signupClosesAt: '2027-01-08T08:00:00.000Z',
    /** The Starter Plan, or the hours of Dojo Work, must be done by the end of January 31. */
    ruleDeadlineAt: '2027-02-01T08:00:00.000Z',
    /** The half-price upgrade must be claimed by the end of February 15. */
    upgradeClaimByAt: '2027-02-16T08:00:00.000Z',

    signupClosesLabel: 'January 7',
    ruleDeadlineLabel: 'January 31',
    upgradeClaimByLabel: 'February 15',

    upgradeDiscountPercent: 50,
    upgradeDiscountMonths: 3,
    /** What current members log in January to earn the upgrade. */
    memberDojoWorkHours: 15,
} as const;

export interface JanuarySeminar {
    id: string;
    /** When the seminar starts, in ISO 8601. */
    startsAt: string;
    minutes: number;
    host: string;
    /** The Google Meet room the seminar is held in. */
    meetUrl: string;
}

/** The two live orientation seminars for the cohort, both at 10:00 am US Eastern. */
export const JANUARY_SEMINARS: JanuarySeminar[] = [
    {
        id: 'orientation-1',
        startsAt: '2027-01-04T15:00:00.000Z',
        minutes: 60,
        host: 'GM Jesse Kraai',
        meetUrl: 'https://meet.google.com/irs-zdas-qci',
    },
    {
        id: 'orientation-2',
        startsAt: '2027-01-05T15:00:00.000Z',
        minutes: 60,
        host: 'GM Jesse Kraai',
        meetUrl: 'https://meet.google.com/jfz-pfwb-ssz',
    },
];

/**
 * Where the promotion stands:
 * before - not announced yet, the site looks as it always does.
 * signup - December 20 to January 7, the offer is open.
 * training - January 8 to 31, signups are closed and the cohort is doing the work.
 * claim - February 1 to 15, earned upgrades can be claimed.
 * over - nothing of the promotion shows.
 */
export type JanuaryPhase = 'before' | 'signup' | 'training' | 'claim' | 'over';

export function getJanuaryPhase(now: Date): JanuaryPhase {
    const time = now.getTime();
    if (time < Date.parse(JANUARY_PROMO.signupOpensAt)) {
        return 'before';
    }
    if (time < Date.parse(JANUARY_PROMO.signupClosesAt)) {
        return 'signup';
    }
    if (time < Date.parse(JANUARY_PROMO.ruleDeadlineAt)) {
        return 'training';
    }
    if (time < Date.parse(JANUARY_PROMO.upgradeClaimByAt)) {
        return 'claim';
    }
    return 'over';
}

/** The two ways the offer is told: as a gift before Christmas, as a resolution after. */
export type JanuaryAngle = 'gift' | 'resolution';

/** Returns the angle for the date, unless a link asks for one with ?angle=. */
export function getJanuaryAngle(now: Date, requested?: string | null): JanuaryAngle {
    if (requested === 'gift' || requested === 'resolution') {
        return requested;
    }
    return now.getTime() < Date.parse(JANUARY_PROMO.resolutionAngleAt) ? 'gift' : 'resolution';
}

/**
 * Who is looking at the offer:
 * newcomer - a visitor or a free account, who can join the cohort.
 * cohort - a paying member whose account was created during the signup window.
 * member - a paying member from before, who can earn the upgrade.
 * top - a Sensei Review member from before, who has no tier to move up to.
 *
 * The user record has no subscription start date, so an old free account that
 * subscribes during the window counts as member or top here. The copy for those two
 * covers that case, and who earned what is settled from Stripe's subscription dates.
 */
export type JanuaryAudience = 'newcomer' | 'cohort' | 'member' | 'top';

export function getJanuaryAudience(user: User | undefined): JanuaryAudience {
    if (user?.subscriptionStatus !== SubscriptionStatus.Subscribed) {
        return 'newcomer';
    }
    const tier = getSubscriptionTier(user);
    if (tier === SubscriptionTier.Free) {
        return 'newcomer';
    }
    const created = Date.parse(user.createdAt ?? '');
    if (
        created >= Date.parse(JANUARY_PROMO.signupOpensAt) &&
        created < Date.parse(JANUARY_PROMO.signupClosesAt)
    ) {
        return 'cohort';
    }
    return tier === SubscriptionTier.GameReview ? 'top' : 'member';
}

/** The tiers a member can move up to with the half-price upgrade. */
export function upgradeTiers(tier: SubscriptionTier): SubscriptionTier[] {
    switch (tier) {
        case SubscriptionTier.GameReview:
            return [];
        case SubscriptionTier.Lecture:
            return [SubscriptionTier.GameReview];
        default:
            return [SubscriptionTier.Lecture, SubscriptionTier.GameReview];
    }
}

/** What a signed-in player is shown on their training plan about the promotion. */
export type JanuaryNote =
    /** In the cohort and still on the Starter Plan. */
    | { kind: 'cohortProgress' }
    /** In the cohort and off the Starter Plan. Whether every step was done is checked by hand. */
    | { kind: 'cohortDone'; canClaimUpgrade: boolean }
    /** A member from before, who can earn the upgrade with Dojo Work. */
    | { kind: 'memberUpgrade'; canClaimUpgrade: boolean };

/**
 * Returns the note for the player, or undefined when they get none: visitors, Sensei
 * Review members from before, and everyone outside the promotion.
 * @param starterPlanFinished Whether the member finished or skipped the Starter Plan.
 */
export function getJanuaryNote(
    user: User | undefined,
    now: Date,
    starterPlanFinished: boolean,
): JanuaryNote | undefined {
    const phase = getJanuaryPhase(now);
    if (phase === 'before' || phase === 'over') {
        return undefined;
    }
    const canClaimUpgrade = phase === 'claim';
    const audience = getJanuaryAudience(user);
    // January is free, so a signed-in free account on the Starter Plan is in the cohort.
    switch (user && audience === 'newcomer' ? 'cohort' : audience) {
        case 'cohort':
            if (starterPlanFinished) {
                return { kind: 'cohortDone', canClaimUpgrade };
            }
            // Past the deadline an unfinished plan earns nothing, so the note goes away.
            return canClaimUpgrade ? undefined : { kind: 'cohortProgress' };
        case 'member':
            return { kind: 'memberUpgrade', canClaimUpgrade };
        default:
            return undefined;
    }
}

export function hasSeminarEnded(seminar: JanuarySeminar, now: Date): boolean {
    return now.getTime() >= Date.parse(seminar.startsAt) + seminar.minutes * 60_000;
}

/** Formats a seminar's start in the viewer's own time zone, e.g. "Mon, Jan 4, 4:00 PM". */
export function formatSeminarTime(seminar: JanuarySeminar, timeZone?: string): string {
    return new Intl.DateTimeFormat('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        hour: 'numeric',
        minute: '2-digit',
        timeZone,
    }).format(new Date(seminar.startsAt));
}

function calendarStamp(date: Date): string {
    return date
        .toISOString()
        .replace(/[-:]/g, '')
        .replace(/\.\d{3}/, '');
}

const SEMINAR_TITLE = 'ChessDojo January orientation seminar';

function seminarDetails(seminar: JanuarySeminar): string {
    return `Meet the senseis and the players starting with you. Bring your chess goals for the year. Recorded. Join on Google Meet: ${seminar.meetUrl}`;
}

/** A link that adds the seminar to the viewer's Google Calendar. */
export function seminarGoogleCalendarUrl(seminar: JanuarySeminar): string {
    const start = new Date(seminar.startsAt);
    const end = new Date(start.getTime() + seminar.minutes * 60_000);
    const params = new URLSearchParams({
        action: 'TEMPLATE',
        text: SEMINAR_TITLE,
        dates: `${calendarStamp(start)}/${calendarStamp(end)}`,
        details: seminarDetails(seminar),
        location: seminar.meetUrl,
    });
    return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

/** The seminar's weekday in the viewer's own time zone, e.g. "Monday". */
export function formatSeminarDay(seminar: JanuarySeminar, timeZone?: string): string {
    return new Intl.DateTimeFormat('en-US', { weekday: 'long', timeZone }).format(
        new Date(seminar.startsAt),
    );
}

/** When the seminar events were written, which calendars read as the event's version. */
const SEMINAR_STAMP = '20261227T000000Z';

function icsText(value: string): string {
    return value.replace(/\\/g, '\\\\').replace(/([,;])/g, '\\$1');
}

/** RFC 5545 caps a line at 75 octets; longer ones continue on a line starting with a space. */
function foldIcsLine(line: string): string {
    const parts = [line.slice(0, 75)];
    for (let i = 75; i < line.length; i += 74) {
        parts.push(line.slice(i, i + 74));
    }
    return parts.join('\r\n ');
}

/** The seminar as an .ics file, for calendars other than Google's. */
export function seminarIcs(seminar: JanuarySeminar): string {
    const start = new Date(seminar.startsAt);
    const end = new Date(start.getTime() + seminar.minutes * 60_000);
    return [
        'BEGIN:VCALENDAR',
        'VERSION:2.0',
        'PRODID:-//ChessDojo//January Starter Cohort//EN',
        'BEGIN:VEVENT',
        `UID:${seminar.id}@chessdojo.club`,
        `DTSTAMP:${SEMINAR_STAMP}`,
        `DTSTART:${calendarStamp(start)}`,
        `DTEND:${calendarStamp(end)}`,
        `SUMMARY:${icsText(SEMINAR_TITLE)}`,
        `DESCRIPTION:${icsText(seminarDetails(seminar))}`,
        `LOCATION:${icsText(seminar.meetUrl)}`,
        `URL:${seminar.meetUrl}`,
        'END:VEVENT',
        'END:VCALENDAR',
    ]
        .map(foldIcsLine)
        .join('\r\n');
}
