'use client';

import { PuzzleTile } from '@/components/exams/PuzzleTile';
import { useTranslations } from 'next-intl';
import { useEffect, useState } from 'react';
import { getPuzzlebaseClient } from './puzzlebaseClient';

/**
 * The PuzzleBase card for the Learn page. Only Puzzle Contributors and admins see it; it is hidden
 * for everyone else, and until we know who is looking.
 */
export function PuzzleBaseCard() {
    const t = useTranslations('exams.landing');
    const [canContribute, setCanContribute] = useState(false);

    useEffect(() => {
        let cancelled = false;
        getPuzzlebaseClient()
            .getStatus()
            .then((status) => {
                if (!cancelled) setCanContribute(status.canContribute);
            })
            .catch(() => {
                // Not signed in, or the server is unreachable: leave the card out.
            });
        return () => {
            cancelled = true;
        };
    }, []);

    if (!canContribute) {
        return null;
    }
    return (
        <PuzzleTile
            name='Dojo PuzzleBase'
            href='/puzzles/base'
            picture='puzzlePiece'
            color='#7c4a21'
            badge={t('beta')}
        />
    );
}
