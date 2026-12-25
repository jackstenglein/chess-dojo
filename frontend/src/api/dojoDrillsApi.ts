import {
    DojoDrillsStats,
    RecordDojoDrillsEventsRequest,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/api';
import { AxiosResponse } from 'axios';
import { axiosService } from './axiosService';

/** Saves what the signed-in member did in Dojo Drills. */
export function recordDojoDrillsEvents(
    request: RecordDojoDrillsEventsRequest,
): Promise<AxiosResponse<{ saved: number }>> {
    return axiosService.post<{ saved: number }>('/dojo-drills/events', request, {
        functionName: 'recordDojoDrillsEvents',
    });
}

/** Returns the usage of Dojo Drills over the last days, today included. Admins only. */
export function getDojoDrillsStats(days: number): Promise<AxiosResponse<DojoDrillsStats>> {
    return axiosService.get<DojoDrillsStats>('/admin/dojo-drills/stats', {
        params: { days },
        functionName: 'getDojoDrillsStats',
    });
}
