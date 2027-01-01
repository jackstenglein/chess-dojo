import {
    SubscriptionStatus,
    SubscriptionTier,
    User,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import { describe, expect, it } from 'vitest';
import {
    formatSeminarDay,
    formatSeminarTime,
    getJanuaryAngle,
    getJanuaryAudience,
    getJanuaryNote,
    getJanuaryPhase,
    hasSeminarEnded,
    JANUARY_SEMINARS,
    seminarGoogleCalendarUrl,
    seminarIcs,
    upgradeTiers,
} from './promo';
import { parsePreviewAt } from './useJanuaryNow';

function member(tier: SubscriptionTier, createdAt: string): User {
    return {
        subscriptionStatus: SubscriptionStatus.Subscribed,
        subscriptionTier: tier,
        createdAt,
    } as User;
}

const beforePromo = '2026-06-01T00:00:00.000Z';
const duringSignup = '2026-12-28T00:00:00.000Z';

describe('getJanuaryPhase', () => {
    it.each([
        ['2026-12-20T07:59:59.000Z', 'before'],
        ['2026-12-20T08:00:00.000Z', 'signup'],
        // January 9 runs to midnight US Pacific, so signups close before January 10.
        ['2027-01-10T07:59:59.000Z', 'signup'],
        ['2027-01-10T08:00:00.000Z', 'training'],
        ['2027-02-01T07:59:59.000Z', 'training'],
        ['2027-02-01T08:00:00.000Z', 'claim'],
        ['2027-02-16T07:59:59.000Z', 'claim'],
        ['2027-02-16T08:00:00.000Z', 'over'],
    ])('%s is %s', (at, phase) => {
        expect(getJanuaryPhase(new Date(at))).toBe(phase);
    });
});

describe('getJanuaryAngle', () => {
    it('is the gift angle through December 25 and the resolution angle after', () => {
        expect(getJanuaryAngle(new Date('2026-12-26T07:59:59.000Z'))).toBe('gift');
        expect(getJanuaryAngle(new Date('2026-12-26T08:00:00.000Z'))).toBe('resolution');
    });

    it('follows the angle a link asks for', () => {
        expect(getJanuaryAngle(new Date('2027-01-02T00:00:00.000Z'), 'gift')).toBe('gift');
        expect(getJanuaryAngle(new Date('2026-12-21T00:00:00.000Z'), 'resolution')).toBe(
            'resolution',
        );
    });

    it('ignores an angle it does not know', () => {
        expect(getJanuaryAngle(new Date('2026-12-21T00:00:00.000Z'), 'sale')).toBe('gift');
    });
});

describe('getJanuaryAudience', () => {
    it('treats visitors, free accounts and canceled members as newcomers', () => {
        expect(getJanuaryAudience(undefined)).toBe('newcomer');
        expect(
            getJanuaryAudience({
                subscriptionStatus: SubscriptionStatus.NotSubscribed,
                createdAt: beforePromo,
            } as User),
        ).toBe('newcomer');
        expect(
            getJanuaryAudience({
                subscriptionStatus: SubscriptionStatus.Canceled,
                subscriptionTier: SubscriptionTier.Lecture,
                createdAt: beforePromo,
            } as User),
        ).toBe('newcomer');
    });

    it('puts Core accounts created in the signup window in the cohort', () => {
        expect(getJanuaryAudience(member(SubscriptionTier.Basic, duringSignup))).toBe('cohort');
        expect(getJanuaryAudience(member(SubscriptionTier.Lecture, duringSignup))).toBe('member');
        expect(getJanuaryAudience(member(SubscriptionTier.GameReview, duringSignup))).toBe('top');
    });

    it('keeps paying members from before apart, by whether they can move up', () => {
        expect(getJanuaryAudience(member(SubscriptionTier.Basic, beforePromo))).toBe('member');
        expect(getJanuaryAudience(member(SubscriptionTier.Lecture, beforePromo))).toBe('member');
        expect(getJanuaryAudience(member(SubscriptionTier.GameReview, beforePromo))).toBe('top');
    });

    it('does not count an account created after signups closed as cohort', () => {
        expect(getJanuaryAudience(member(SubscriptionTier.Basic, '2027-01-10T08:00:00.000Z'))).toBe(
            'member',
        );
    });
});

describe('upgradeTiers', () => {
    it('lists the tiers above the current one', () => {
        expect(upgradeTiers(SubscriptionTier.Basic)).toEqual([
            SubscriptionTier.Lecture,
            SubscriptionTier.GameReview,
        ]);
        expect(upgradeTiers(SubscriptionTier.Lecture)).toEqual([SubscriptionTier.GameReview]);
        expect(upgradeTiers(SubscriptionTier.GameReview)).toEqual([]);
    });
});

describe('getJanuaryNote', () => {
    const cohort = member(SubscriptionTier.Basic, duringSignup);
    const existing = member(SubscriptionTier.Basic, beforePromo);
    const training = new Date('2027-01-15T00:00:00.000Z');
    const claim = new Date('2027-02-05T00:00:00.000Z');

    it('shows nothing before the promotion or after it', () => {
        expect(getJanuaryNote(cohort, new Date('2026-12-01T00:00:00.000Z'), false)).toBeUndefined();
        expect(getJanuaryNote(cohort, new Date('2027-03-01T00:00:00.000Z'), true)).toBeUndefined();
    });

    it('shows nothing to a signed-in free account, since the cohort must be on Core', () => {
        const free = {
            subscriptionStatus: SubscriptionStatus.NotSubscribed,
            createdAt: beforePromo,
        } as User;
        expect(getJanuaryNote(free, training, false)).toBeUndefined();
    });

    it('shows nothing to visitors and Sensei Review members from before', () => {
        expect(getJanuaryNote(undefined, training, false)).toBeUndefined();
        expect(
            getJanuaryNote(member(SubscriptionTier.GameReview, beforePromo), training, false),
        ).toBeUndefined();
    });

    it('tells a cohort member on the Starter Plan about the deadline', () => {
        expect(getJanuaryNote(cohort, training, false)).toEqual({ kind: 'cohortProgress' });
    });

    it('drops the deadline note once the deadline has passed', () => {
        expect(getJanuaryNote(cohort, claim, false)).toBeUndefined();
    });

    it('tells a cohort member who is through the plan what happens next', () => {
        expect(getJanuaryNote(cohort, training, true)).toEqual({
            kind: 'cohortDone',
            canClaimUpgrade: false,
        });
        expect(getJanuaryNote(cohort, claim, true)).toEqual({
            kind: 'cohortDone',
            canClaimUpgrade: true,
        });
    });

    it('tells a member from before how to earn the upgrade, then to claim it', () => {
        expect(getJanuaryNote(existing, training, false)).toEqual({
            kind: 'memberUpgrade',
            canClaimUpgrade: false,
        });
        expect(getJanuaryNote(existing, claim, false)).toEqual({
            kind: 'memberUpgrade',
            canClaimUpgrade: true,
        });
    });
});

describe('seminars', () => {
    const [first] = JANUARY_SEMINARS;

    it('formats the start in the given time zone', () => {
        expect(formatSeminarTime(first, 'America/New_York')).toBe('Mon, Jan 4, 10:00 AM');
        expect(formatSeminarTime(first, 'Europe/Warsaw')).toBe('Mon, Jan 4, 4:00 PM');
    });

    it('names the day it falls on for the viewer', () => {
        expect(formatSeminarDay(first, 'America/New_York')).toBe('Monday');
        expect(formatSeminarDay(first, 'Asia/Tokyo')).toBe('Tuesday');
    });

    it('sends Monday and Tuesday to their own Google Meet rooms', () => {
        expect(
            JANUARY_SEMINARS.map((s) => [formatSeminarDay(s, 'America/New_York'), s.meetUrl]),
        ).toEqual([
            ['Monday', 'https://meet.google.com/irs-zdas-qci'],
            ['Tuesday', 'https://meet.google.com/jfz-pfwb-ssz'],
        ]);
    });

    it('ends an hour after it starts', () => {
        expect(hasSeminarEnded(first, new Date('2027-01-04T15:59:59.000Z'))).toBe(false);
        expect(hasSeminarEnded(first, new Date('2027-01-04T16:00:00.000Z'))).toBe(true);
    });

    it('builds a Google Calendar link with the start and end in UTC', () => {
        const url = new URL(seminarGoogleCalendarUrl(first));
        expect(url.searchParams.get('dates')).toBe('20270104T150000Z/20270104T160000Z');
    });

    it.each(JANUARY_SEMINARS)('puts the Meet room of $id in both calendar events', (seminar) => {
        const { searchParams } = new URL(seminarGoogleCalendarUrl(seminar));
        expect(searchParams.get('location')).toBe(seminar.meetUrl);
        expect(searchParams.get('details')).toContain(seminar.meetUrl);

        const ics = seminarIcs(seminar).replace(/\r\n /g, '');
        expect(ics).toContain(`LOCATION:${seminar.meetUrl}\r\n`);
        expect(ics).toContain(`URL:${seminar.meetUrl}\r\n`);
        expect(ics).toMatch(new RegExp(`DESCRIPTION:.*${seminar.meetUrl}\r\n`));
    });

    it('builds an .ics event with the same times', () => {
        const ics = seminarIcs(first);
        expect(ics).toContain('DTSTART:20270104T150000Z');
        expect(ics).toContain('DTEND:20270104T160000Z');
        expect(ics.startsWith('BEGIN:VCALENDAR')).toBe(true);
    });
});

describe('parsePreviewAt', () => {
    it('reads a date as noon US Pacific on that day', () => {
        expect(parsePreviewAt('2026-12-27')).toBe(Date.parse('2026-12-27T20:00:00.000Z'));
    });

    it('reads a full timestamp as is', () => {
        expect(parsePreviewAt('2027-01-08T08:00:00.000Z')).toBe(
            Date.parse('2027-01-08T08:00:00.000Z'),
        );
    });

    it('returns undefined for nothing or nonsense', () => {
        expect(parsePreviewAt(null)).toBeUndefined();
        expect(parsePreviewAt('soon')).toBeUndefined();
    });
});
