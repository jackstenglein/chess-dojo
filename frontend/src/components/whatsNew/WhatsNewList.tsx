'use client';

import { WhatsNewCard } from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import { Stack } from '@mui/material';
import { useEffect } from 'react';
import { trackWhatsNewCards } from './useWhatsNew';
import { useWhatsNewCardClick } from './useWhatsNewCardClick';
import { WhatsNewCardItem } from './WhatsNewCardItem';

/** A list of clickable What's New cards. Showing it records the cards as viewed. */
export function WhatsNewList({
    cards,
    isUnread,
    onMarkRead,
    onDone,
}: {
    cards: WhatsNewCard[];
    /** Returns whether to highlight the card as new. */
    isUnread: (card: WhatsNewCard) => boolean;
    /** Called with the card's id when the member marks it read. */
    onMarkRead: (id: string) => void;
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
            {cards.map((card, index) => (
                <WhatsNewCardItem
                    key={card.id}
                    card={card}
                    index={index}
                    unread={isUnread(card)}
                    onMarkRead={() => onMarkRead(card.id)}
                    onClick={() => onClick(card)}
                />
            ))}
        </Stack>
    );
}
