import { getAdminUsage } from '@/api/userApi';
import { GetAdminUsageResponse } from '@jackstenglein/chess-dojo-common/src/adminStats/api';
import { useEffect, useState } from 'react';

type Params = Parameters<typeof getAdminUsage>[0];

const ALL: Params = { period: 'day', tier: 'all', cohort: '', window: '' };

/** Loads the nightly training numbers, again whenever what is asked for changes. */
export function useAdminUsage(params: Partial<Params>): {
    data?: GetAdminUsageResponse;
    loading: boolean;
    failed: boolean;
} {
    const key = JSON.stringify({ ...ALL, ...params });
    const [settled, setSettled] = useState<{ key: string; data?: GetAdminUsageResponse }>();

    useEffect(() => {
        let current = true;
        getAdminUsage(JSON.parse(key) as Params)
            .then((resp) => current && setSettled({ key, data: resp.data }))
            .catch(() => current && setSettled({ key }));
        return () => {
            current = false;
        };
    }, [key]);

    // An answer to an earlier question is not shown under the new one's labels.
    const mine = settled?.key === key ? settled : undefined;
    return { data: mine?.data, loading: !mine, failed: !!mine && !mine.data };
}
