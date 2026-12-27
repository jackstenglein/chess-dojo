import { expect, it } from 'vitest';
import { formatPercent, formatPlace, formatPlayers, formatTime, shareText } from './dailyMixText';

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
