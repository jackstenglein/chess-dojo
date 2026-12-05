import {
    GetSaleBannerResponse,
    SaleBanner,
    SetSaleBannerRequest,
} from '@jackstenglein/chess-dojo-common/src/saleBanner/api';
import { AxiosResponse } from 'axios';
import { axiosService } from './axiosService';

/** Gets the sale banner, or null if none was ever saved. */
export function getSaleBanner(): Promise<AxiosResponse<GetSaleBannerResponse>> {
    return axiosService.get<GetSaleBannerResponse>('/sale-banner', {
        functionName: 'getSaleBanner',
    });
}

/** Saves the sale banner. Admins only. */
export function setSaleBanner(request: SetSaleBannerRequest): Promise<AxiosResponse<SaleBanner>> {
    return axiosService.put<SaleBanner>('/sale-banner', request, {
        functionName: 'setSaleBanner',
    });
}
