'use client';

import { WhatsNewCard } from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import { Stack } from '@mui/material';
import { useEffect } from 'react';
import { isWhatsNewUnread, trackWhatsNewCards } from './useWhatsNew';
import { useWhatsNewCardClick } from './useWhatsNewCardClick';
import { WhatsNewCardItem } from './WhatsNewCardItem';

/** A list of clickable What's New cards. Showing it records the cards as viewed. */
export function WhatsNewList({
    cards,
    lastSeen,
    onDone,
}: {
    cards: WhatsNewCard[];
    /** The lastSeen timestamp to highlight unread cards against. */
    lastSeen: string;
    /** Called after a card is clicked, e.g. to close the dropdown. */
    onDone?: () => void;
}) {
    const onClick = useWhatsNewCardClick(onDone);

    const ids = cards.map((c) => c.id).join(',');
    useEffect(() => {
        if (ids) {
            trackWhatsNewCards('view', ids.split(','));
        }
    }, [ids]);

    return (
        <Stack spacing={1}>
            {cards.map((card) => (
                <WhatsNewCardItem
                    key={card.id}
                    card={card}
                    unread={isWhatsNewUnread(card, lastSeen)}
                    onClick={() => onClick(card)}
                />
            ))}
        </Stack>
    );
}
