import { GameResult } from '@/database/game';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import PgnErrorBoundary from './PgnErrorBoundary';

vi.mock('@/analytics/events', () => ({
    EventType: { PgnErrorBoundary: 'pgn_error_boundary' },
    trackEvent: vi.fn(),
}));

vi.mock('@/auth/Auth', () => ({
    useAuth: () => ({ user: { username: 'student' } }),
}));

vi.mock('@/logging/logger', () => ({
    logger: { error: vi.fn() },
}));

vi.mock('next-intl', () => ({
    useTranslations: () => {
        const messages: Record<string, string> = {
            copyPgn: 'Copy PGN',
            invalidPgn: 'Invalid PGN',
            invalidPgnDescription: 'The PGN could not be displayed.',
            noComponentStack: 'No component stack',
            nullError: 'Null error',
            rawPgnLabel: 'Raw PGN:',
        };
        return (key: string) => messages[key] ?? key;
    },
}));

vi.mock('./DeleteGameButton', () => ({
    default: () => <button>Delete game</button>,
}));

function BrokenBoard(): ReactNode {
    throw new Error('Board crashed');
}

describe('PgnErrorBoundary', () => {
    const writeText = vi.fn();

    beforeEach(() => {
        vi.spyOn(console, 'error').mockImplementation(() => undefined);
        writeText.mockReset();
        writeText.mockResolvedValue(undefined);
        Object.defineProperty(navigator, 'clipboard', {
            configurable: true,
            value: { writeText },
        });
    });

    afterEach(() => {
        cleanup();
        vi.restoreAllMocks();
    });

    it('displays and copies the current PGN after the board crashes', () => {
        const currentPgn = '[Event "Analysis"]\n\n1. e4 e5 2. Nf3';

        render(
            <PgnErrorBoundary pgn='[Event "Starting"]\n\n1. e4' getCurrentPgn={() => currentPgn}>
                <BrokenBoard />
            </PgnErrorBoundary>,
        );

        expect(screen.getByText(/^Raw PGN:/).textContent).toContain(currentPgn);

        fireEvent.click(screen.getByRole('button', { name: 'Copy PGN' }));
        expect(writeText).toHaveBeenCalledWith(currentPgn);
    });

    it('hides the PGN and copy controls for a restricted game on the error screen', () => {
        const pgn = '[Event "Private"]\n\n1. c4';
        render(
            <PgnErrorBoundary pgn={pgn} disableExport>
                <BrokenBoard />
            </PgnErrorBoundary>,
        );
        expect(screen.getByText('Invalid PGN')).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Copy PGN' })).toBeNull();
        expect(screen.queryByText(/Raw PGN:/)).toBeNull();
        expect(document.body).not.toHaveTextContent(pgn);
    });

    it('honors the export stamp when a working copy is opened from My Games', () => {
        const game = {
            cohort: '1500-1600',
            id: 'copy',
            owner: 'student',
            ownerDisplayName: 'Student',
            ownerPreviousCohort: '',
            date: '',
            createdAt: '',
            pgn: '1. e4',
            positionComments: {},
            headers: {
                White: '?',
                Black: '?',
                Site: '?',
                Date: '',
                Result: GameResult.Incomplete,
                StudyItem: 'course:STUDY/x/m1/0',
                StudyExport: 'false',
            },
        };
        render(
            <PgnErrorBoundary pgn={game.pgn} game={game}>
                <BrokenBoard />
            </PgnErrorBoundary>,
        );
        expect(screen.getByText('Invalid PGN')).toBeVisible();
        expect(screen.queryByRole('button', { name: 'Copy PGN' })).toBeNull();
        expect(screen.getByRole('button', { name: 'Delete game' })).toBeVisible();
        expect(screen.queryByRole('link')).toBeNull();
    });

    it('falls back to the starting PGN when the current PGN cannot be rendered', () => {
        const startingPgn = '[Event "Starting"]\n\n1. d4';

        render(
            <PgnErrorBoundary
                pgn={startingPgn}
                getCurrentPgn={() => {
                    throw new Error('PGN rendering failed');
                }}
            >
                <BrokenBoard />
            </PgnErrorBoundary>,
        );

        expect(screen.getByText(/^Raw PGN:/).textContent).toContain(startingPgn);

        fireEvent.click(screen.getByRole('button', { name: 'Copy PGN' }));
        expect(writeText).toHaveBeenCalledWith(startingPgn);
    });

    it('preserves an empty current PGN instead of falling back to the starting PGN', () => {
        const startingPgn = '[Event "Starting"]\n\n1. d4';

        render(
            <PgnErrorBoundary pgn={startingPgn} getCurrentPgn={() => ''}>
                <BrokenBoard />
            </PgnErrorBoundary>,
        );

        expect(screen.getByText(/^Raw PGN:/).textContent).not.toContain(startingPgn);

        fireEvent.click(screen.getByRole('button', { name: 'Copy PGN' }));
        expect(writeText).toHaveBeenCalledWith('');
    });
});
