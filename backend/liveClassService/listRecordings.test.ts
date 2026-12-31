import { _Object } from '@aws-sdk/client-s3';
import { SubscriptionTier, User } from '@jackstenglein/chess-dojo-common/src/database/user';
import { APIGatewayProxyEventV2 } from 'aws-lambda';
import { describe, expect, it } from 'vitest';
import { gunzipSync } from 'zlib';
import {
    addCoaches,
    addHomework,
    getLiveClasses,
    jsonResponse,
    redactCoaches,
    redactRecordings,
} from './listRecordings';
import type { MeetingInfo } from './meetingInfo';

const mockLectureInfo: MeetingInfo = {
    type: SubscriptionTier.Lecture,
    name: 'Test Lecture',
    googleMeetNames: ['Test Lecture | GM Someone'],
    googleMeetIds: ['abc-def-ghi'],
    cohortRange: '1200+',
    tags: ['Opening'],
    teacher: 'GM Someone',
    description: '',
    imageUrl: '',
    awsS3Folder: 'test-lecture',
};

const mockGameReviewInfo: MeetingInfo = {
    type: SubscriptionTier.GameReview,
    name: 'Peer Review',
    googleMeetNames: ['Peer Review'],
    googleMeetIds: ['peer-id'],
    cohortRange: 'All',
    tags: [],
    teacher: 'Sensei',
    description: '',
    imageUrl: '',
    awsS3Folder: 'peer-review',
};

function s3Item(key: string): _Object {
    return { Key: key };
}

describe('getLiveClasses', () => {
    it('returns empty array when s3Items is empty', () => {
        expect(getLiveClasses([], [mockLectureInfo])).toEqual([]);
    });

    it('returns empty array when no s3 item matches any meeting info', () => {
        const items = [s3Item('LECTURE/unknown-folder/2025-02-27')];
        expect(getLiveClasses(items, [mockLectureInfo])).toEqual([]);
    });

    it('returns one LiveClass with one recording when one item matches', () => {
        const items = [s3Item('LECTURE/test-lecture/2025-02-27')];
        const result = getLiveClasses(items, [mockLectureInfo]);
        expect(result).toHaveLength(1);
        expect(result[0]).toMatchObject({
            name: 'Test Lecture',
            type: SubscriptionTier.Lecture,
            cohortRange: '1200+',
            teacher: 'GM Someone',
        });
        expect(result[0].recordings).toEqual([
            { date: '2025-02-27', s3Key: 'LECTURE/test-lecture/2025-02-27' },
        ]);
    });

    it('skips item when key last segment is not a valid date', () => {
        const items = [
            s3Item('LECTURE/test-lecture/2025-02-27'),
            s3Item('LECTURE/test-lecture/not-a-date'),
        ];
        const result = getLiveClasses(items, [mockLectureInfo]);
        expect(result).toHaveLength(1);
        expect(result[0].recordings).toHaveLength(1);
        expect(result[0].recordings[0].date).toBe('2025-02-27');
    });

    it('groups multiple recordings for same meeting into one LiveClass', () => {
        const items = [
            s3Item('LECTURE/test-lecture/2025-03-01'),
            s3Item('LECTURE/test-lecture/2025-02-27'),
        ];
        const result = getLiveClasses(items, [mockLectureInfo]);
        expect(result).toHaveLength(1);
        expect(result[0].recordings).toHaveLength(2);
        expect(result[0].recordings.map((r) => r.date)).toEqual(['2025-03-01', '2025-02-27']);
    });

    it('sorts classes by first recording date', () => {
        const items = [
            s3Item('LECTURE/test-lecture/Test (2025-03-05).mp4'),
            s3Item('GAME_REVIEW/peer-review/Peer Review (2025-02-28).mp4'),
        ];
        const result = getLiveClasses(items, [mockLectureInfo, mockGameReviewInfo]);
        expect(result).toHaveLength(2);
        expect(result[0].name).toBe('Peer Review');
        expect(result[1].name).toBe('Test Lecture');
    });

    it('returns multiple LiveClasses when items match different meetings', () => {
        const items = [
            s3Item('LECTURE/test-lecture/2025-02-27'),
            s3Item('GAME_REVIEW/peer-review/2025-02-28'),
        ];
        const result = getLiveClasses(items, [mockLectureInfo, mockGameReviewInfo]);
        expect(result).toHaveLength(2);
        const byName = Object.fromEntries(result.map((c) => [c.name, c]));
        expect(byName['Test Lecture'].recordings).toEqual([
            { date: '2025-02-27', s3Key: 'LECTURE/test-lecture/2025-02-27' },
        ]);
        expect(byName['Peer Review'].recordings).toEqual([
            { date: '2025-02-28', s3Key: 'GAME_REVIEW/peer-review/2025-02-28' },
        ]);
    });

    it('exactly matches key to awsS3Folder', () => {
        const items = [s3Item('LECTURE/some-prefix-test-lecture-suffix/2025-02-27')];
        const result = getLiveClasses(items, [mockLectureInfo]);
        expect(result).toEqual([]);
    });

    it('sorts recordings by date in descending order for each class', () => {
        const items = [
            s3Item('LECTURE/test-lecture/Test (2025-03-05).mp4'),
            s3Item('LECTURE/test-lecture/Test (2025-02-27).mp4'),
            s3Item('LECTURE/test-lecture/2025-04-01'),
        ];
        const result = getLiveClasses(items, [mockLectureInfo]);
        expect(result[0].recordings).toEqual([
            { date: '2025-04-01', s3Key: 'LECTURE/test-lecture/2025-04-01' },
            { date: '2025-03-05', s3Key: 'LECTURE/test-lecture/Test (2025-03-05).mp4' },
            { date: '2025-02-27', s3Key: 'LECTURE/test-lecture/Test (2025-02-27).mp4' },
        ]);
    });
});

describe('jsonResponse', () => {
    const value = { classes: [{ name: 'Test Lecture' }] };

    it('gzips when the client accepts it', () => {
        const event = { headers: { 'accept-encoding': 'gzip, deflate, br' } };
        const resp = jsonResponse(event as unknown as APIGatewayProxyEventV2, value);
        if (typeof resp === 'string') throw new Error('expected a structured response');
        expect(resp.headers?.['Content-Encoding']).toBe('gzip');
        expect(resp.isBase64Encoded).toBe(true);
        const body = gunzipSync(Buffer.from(resp.body ?? '', 'base64')).toString();
        expect(JSON.parse(body)).toEqual(value);
    });

    it('returns plain JSON otherwise', () => {
        const event = { headers: {} };
        const resp = jsonResponse(event as unknown as APIGatewayProxyEventV2, value);
        if (typeof resp === 'string') throw new Error('expected a structured response');
        expect(resp.headers?.['Content-Encoding']).toBeUndefined();
        expect(JSON.parse(resp.body ?? '')).toEqual(value);
    });
});

describe('addHomework', () => {
    it('adds only the name, to the recording with the same class and date', () => {
        const classes = ['class-1', 'class-2'].map((id) => ({
            ...getLiveClasses(
                [
                    s3Item('LECTURE/test-lecture/2026-01-18'),
                    s3Item('LECTURE/test-lecture/2026-01-24'),
                ],
                [mockLectureInfo],
            )[0],
            id,
        }));
        addHomework(classes, [{ id: 'class-1/2026-01-18', name: 'HW 1' }]);
        expect(classes[0].recordings.map((r) => r.homework)).toEqual([undefined, { name: 'HW 1' }]);
        expect(classes[1].recordings.map((r) => r.homework)).toEqual([undefined, undefined]);
    });

    const classOn = (...dates: string[]) => ({
        ...getLiveClasses(
            dates.map((date) => s3Item(`LECTURE/test-lecture/${date}`)),
            [mockLectureInfo],
        )[0],
        id: 'class-1',
    });

    it('lists the homework of classes that are not recorded yet, soonest first', () => {
        const liveClass = classOn('2026-01-18');
        addHomework(
            [liveClass],
            [
                { id: 'class-1/2026-02-01', name: 'HW 3' },
                { id: 'class-1/2026-01-24', name: 'HW 2' },
                { id: 'class-2/2026-01-24', name: 'Other class' },
            ],
        );
        expect(liveClass.recordings[0].homework).toBeUndefined();
        expect(liveClass.upcomingHomework).toEqual([
            { name: 'HW 2', date: '2026-01-24' },
            { name: 'HW 3', date: '2026-02-01' },
        ]);
    });

    it('moves homework to the next recording when the class took place later', () => {
        const liveClass = classOn('2026-01-18', '2026-01-25', '2026-02-01');
        addHomework(
            [liveClass],
            [
                { id: 'class-1/2026-01-18', name: 'HW 1' },
                { id: 'class-1/2026-01-24', name: 'HW 2' },
            ],
        );
        const byDate = Object.fromEntries(liveClass.recordings.map((r) => [r.date, r.homework]));
        expect(byDate).toEqual({
            '2026-01-18': { name: 'HW 1' },
            '2026-01-25': { name: 'HW 2', date: '2026-01-24' },
            '2026-02-01': undefined,
        });
        expect(liveClass.upcomingHomework).toBeUndefined();
    });
});

describe('redactRecordings', () => {
    it('hides lecture URLs from Core subscribers when the course is Workshops-only', () => {
        const liveClass = {
            type: SubscriptionTier.Lecture,
            id: 'class-1',
            name: 'Test Lecture',
            recordings: [
                { date: '2026-01-18', s3Key: 'LECTURE/test/2026-01-18', url: 'https://youtu.be/a' },
            ],
        };
        redactRecordings(
            {
                username: 'core',
                subscriptionStatus: 'SUBSCRIBED',
                subscriptionTier: SubscriptionTier.Basic,
            } as User,
            [liveClass as never],
            [
                {
                    type: 'WORKSHOP',
                    id: 'course-1',
                    name: 'Test Lecture',
                    liveClassId: 'class-1',
                    includedTiers: [SubscriptionTier.Lecture, SubscriptionTier.GameReview],
                },
            ],
        );
        expect(liveClass.recordings[0].url).toBeUndefined();
    });
});

describe('coaches', () => {
    const coaches = [{ username: 'coach', displayName: 'Coach' }];

    it.each([
        ['the public', undefined, [undefined, undefined]],
        ['coaches of the class', { username: 'coach' }, [coaches, undefined]],
        ['other members', { username: 'other', isCoach: true }, [undefined, undefined]],
        ['admins', { username: 'admin', isAdmin: true }, [coaches, undefined]],
    ])('shows the right coaches to %s', (_, user, expected) => {
        const classes = ['class-1', 'class-2'].map((id) => ({
            ...getLiveClasses([s3Item('LECTURE/test-lecture/2026-01-18')], [mockLectureInfo])[0],
            id,
        }));
        addCoaches(classes, [{ id: 'class-1', coaches }]);
        redactCoaches(user as User | undefined, classes);
        expect(classes.map((c) => c.coaches)).toEqual(expected);
    });
});
