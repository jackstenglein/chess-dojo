import { Chess } from '@jackstenglein/chess';
import { describe, expect, it } from 'vitest';
import { estimateGameDuration, getGameDuration, isShortGame } from './gameDuration';

const game = (timeControl: string, moves: string) =>
    new Chess({ pgn: `${timeControl && `[TimeControl "${timeControl}"]\n`}\n${moves} *` });

describe('getGameDuration', () => {
    it('adds up both clocks, including increments', () => {
        const chess = game(
            '1800+30',
            '1. e4 {[%clk 0:30:00]} e5 {[%clk 0:25:30]} 2. Nf3 {[%clk 0:20:30]} Nc6 {[%clk 0:16:00]}',
        );
        // White used 0:30 + 10:00, Black 5:00 + 10:00.
        expect(getGameDuration(chess)).toBe(26);
    });

    it('covers moves without a clock by the next clock', () => {
        const chess = game('1800', '1. e4 e5 2. Nf3 {[%clk 0:20:00]} Nc6 {[%clk 0:15:00]}');
        expect(getGameDuration(chess)).toBe(25);
    });

    it('is unknown if the clocks stop before the end', () => {
        const chess = game('1800', '1. e4 {[%clk 0:20:00]} e5 {[%clk 0:20:00]} 2. Nf3 Nc6');
        expect(getGameDuration(chess)).toBeUndefined();
    });

    it('is unknown without clocks, without a time control or for correspondence games', () => {
        expect(getGameDuration(game('1800', '1. e4 e5'))).toBeUndefined();
        expect(getGameDuration(game('', '1. e4 {[%clk 0:20:00]} e5'))).toBeUndefined();
        expect(
            getGameDuration(game('259200', '1. e4 {[%clk 10:00:00]} e5 {[%clk 10:00:00]}')),
        ).toBeUndefined();
    });
});

it('estimateGameDuration doubles the starting time', () => {
    expect(estimateGameDuration(game('5400+30', '1. e4'))).toBe(180);
    expect(estimateGameDuration(game('', '1. e4'))).toBeUndefined();
    expect(estimateGameDuration(game('259200', '1. e4'))).toBeUndefined();
});

it('isShortGame is only true for known time controls under 30 minutes', () => {
    expect(isShortGame(game('600+5', '1. e4'))).toBe(true);
    expect(isShortGame(game('1800', '1. e4'))).toBe(false);
    expect(isShortGame(game('', '1. e4'))).toBe(false);
});
