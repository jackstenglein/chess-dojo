'use client';

import { rememberGaDebug } from '@/analytics/gaSession';
import { useSearchParams } from 'next/navigation';
import { useEffect } from 'react';

/** Stores a QA or debug_mode visit so checkout can still flag the purchase. */
export function GaSession() {
    const search = useSearchParams();

    useEffect(() => {
        const query = search.toString();
        rememberGaDebug(query ? `?${query}` : '');
    }, [search]);

    return null;
}
