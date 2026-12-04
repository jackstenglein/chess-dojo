'use client';

import { WhatsNewCard } from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import { Stack } from '@mui/material';
import { isWhatsNewUnread } from './useWhatsNew';
import { useWhatsNewCardClick } from './useWhatsNewCardClick';
import { WhatsNewCardItem } from './WhatsNewCardItem';

/** A list of clickable What's New cards. */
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
