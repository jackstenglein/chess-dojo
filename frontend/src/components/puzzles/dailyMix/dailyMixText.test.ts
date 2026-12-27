import { expect, it } from 'vitest';
import { formatPercent, formatTime, shareText } from './dailyMixText';

it('writes times', () => {
    expect([0, 59_000, 161_000, 3_725_000].map(formatTime)).toEqual([
        '0:00',
        '0:59',
        '2:41',
        '1:02:05',
    ]);
});

it('writes percentages', () => {
    expect(formatPercent({ correct: 3, total: 4 })).toBe('75%');
});

it('writes a result to share', () => {
    const marks = [true, false, true, true, true, false, true, true];
    const result = { marks, correct: 6, ms: 161_000, rating: 1480 };
    const rank = { place: 3, players: 12 };
    const text = shareText(
        { ...result, rank },
        '2026-12-27',
        'easy',
        'https://example.com/daily-mix',
    );
    expect(text.split('\n')).toEqual([
        'Dojo Daily Mix · Light · Dec 27',
        'Solved 6/8 in 2:41',
        'Performance rating 1480',
        'Rank 3 of 12',
        '🟩🟥🟩🟩',
        '🟩🟥🟩🟩',
        'https://example.com/daily-mix',
    ]);
    expect(shareText(result, '2026-12-27', 'easy', '')).not.toContain('Rank');
});
