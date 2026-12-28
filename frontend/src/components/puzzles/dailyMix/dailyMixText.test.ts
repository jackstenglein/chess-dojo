import { describe, expect, it } from 'vitest';
import {
    finishedDay,
    formatPercent,
    formatPlace,
    formatPlayers,
    formatTime,
    formatTimeLeft,
    shareText,
    streakDeadline,
} from './dailyMixText';

it('writes times', () => {
    expect([0, 59_000, 161_000, 3_725_000].map(formatTime)).toEqual([
        '0:00',
        '0:59',
        '2:41',
        '1:02:05',
    ]);
});

it('writes places', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 102, 113].map(formatPlace)).toEqual([
        '1st',
        '2nd',
        '3rd',
        '4th',
        '11th',
        '12th',
        '13th',
        '21st',
        '102nd',
        '113th',
    ]);
    expect(formatPlayers(1)).toBe('of 1 player');
});

it('writes percentages', () => {
    expect(formatPercent({ correct: 3, total: 4 })).toBe('75%');
});

it('writes a result to share', () => {
    const marks = [true, false, true, true, true, false, true, true];
    const result = { marks, correct: 6, ms: 161_000, rating: 1480, name: 'Jesse' };
    const rank = { place: 3, players: 12 };
    const text = shareText({ ...result, rank }, '2026-12-27', 'easy', 'https://example.com/daily');
    expect(text.split('\n')).toEqual([
        'Dojo Daily Mix · Dec 27',
        'Light (0–1400)',
        'Solved 6/8 in 2:41',
        'Performance rating 1480',
        '3rd of 12 players',
        '🟩🟥🟩🟩',
        '🟩🟥🟩🟩',
        'https://example.com/daily',
    ]);
    expect(shareText(result, '2026-12-27', 'easy', '')).not.toContain('player');
});

describe('streakDeadline', () => {
    it('is about today on normal days', () => {
        expect(streakDeadline(['2027-01-05'], '2027-01-05', '2027-01-05')).toBe(
            'Finish a set by midnight your time',
        );
    });

    it('names the days that are still open at the launch', () => {
        const due = '2027-01-02';
        const text = (...missing: string[]) => streakDeadline(missing, due, '2027-01-01');
        const end = 'by the end of Jan 2, your time';
        expect(text('2026-12-27')).toBe(`Finish a set from Dec 27 ${end}`);
        expect(text('2026-12-27', '2026-12-28')).toBe(
            `Finish one set each for Dec 27 and\u00a028 ${end}`,
        );
        expect(text('2026-12-27', '2026-12-28', '2026-12-29')).toBe(
            `Finish one set each for Dec 27–29 ${end}`,
        );
        expect(text('2026-12-27', '2026-12-29', '2026-12-31', '2027-01-01')).toBe(
            `Finish one set each for Dec 27, 29, 31 and\u00a0Jan 1 ${end}`,
        );
        const all = ['27', '28', '29', '30', '31'].map((d) => `2026-12-${d}`);
        expect(streakDeadline([...all, '2027-01-01', due], due, due)).toBe(
            'Finish one set each for Dec 27–Jan 2 by midnight your time',
        );
    });
});

it('formats the time left', () => {
    const minute = 60_000;
    expect(formatTimeLeft(59_999)).toBe('under a minute');
    expect(formatTimeLeft(42 * minute)).toBe('42m');
    expect(formatTimeLeft((5 * 60 + 12) * minute)).toBe('5h 12m');
    expect(formatTimeLeft((3 * 24 + 5) * 60 * minute)).toBe('3d 5h');
});

it('keeps the day a result was finished', () => {
    expect(finishedDay('2026-12-28')).toBe('2026-12-28');
    expect(finishedDay('2026-12-28T12:00:00Z')).toMatch(/^2026-12-2[89]$/);
});
