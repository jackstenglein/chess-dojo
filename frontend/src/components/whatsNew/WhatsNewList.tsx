'use client';

import { RequestSnackbar } from '@/api/Request';
import { WhatsNewCard } from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import { Stack } from '@mui/material';
import { useState } from 'react';
import { isWhatsNewUnread } from './useWhatsNew';
import { useIsOnStarterPlan, useWhatsNewCardClick } from './useWhatsNewCardClick';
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
    /** Called after a card is clicked, e.g. to close the popover. */
    onDone?: () => void;
}) {
    const { onClick, request } = useWhatsNewCardClick(onDone);
    const onStarterPlan = useIsOnStarterPlan();
    const [clickedId, setClickedId] = useState<string>();

    return (
        <Stack spacing={1}>
            <RequestSnackbar request={request} />
            {cards.map((card) => (
                <WhatsNewCardItem
                    key={card.id}
                    card={card}
                    unread={isWhatsNewUnread(card, lastSeen)}
                    onStarterPlan={onStarterPlan}
                    loading={request.isLoading() && clickedId === card.id}
                    onClick={() => {
                        setClickedId(card.id);
                        void onClick(card);
                    }}
                />
            ))}
        </Stack>
    );
}
