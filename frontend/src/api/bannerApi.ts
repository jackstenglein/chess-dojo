import {
    Banner,
    CreateBannerRequest,
    ListBannersResponse,
    UpdateBannerRequest,
} from '@jackstenglein/chess-dojo-common/src/banner/api';
import { AxiosResponse } from 'axios';
import { axiosService } from './axiosService';

/**
 * Lists banners, newest start first.
 * @param all If true, every banner, including hidden and ended ones. Admins only.
 */
export function listBanners(all = false): Promise<AxiosResponse<ListBannersResponse>> {
    return axiosService.get<ListBannersResponse>('/banners', {
        params: all ? { all: 'true' } : undefined,
        functionName: 'listBanners',
    });
}

/** Lists the banners for visitors who are not signed in. Needs no sign-in. */
export function listPublicBanners(): Promise<AxiosResponse<ListBannersResponse>> {
    return axiosService.get<ListBannersResponse>('/public/banners', {
        functionName: 'listPublicBanners',
    });
}

/** Creates a banner. Admins only. */
export function createBanner(request: CreateBannerRequest): Promise<AxiosResponse<Banner>> {
    return axiosService.post<Banner>('/banners', request, {
        functionName: 'createBanner',
    });
}

/** Updates a banner. Admins only. */
export function updateBanner({
    id,
    ...request
}: UpdateBannerRequest): Promise<AxiosResponse<Banner>> {
    return axiosService.put<Banner>(`/banners/${encodeURIComponent(id)}`, request, {
        functionName: 'updateBanner',
    });
}

/** Deletes a banner. Admins only. */
export function deleteBanner(id: string): Promise<AxiosResponse<{ id: string }>> {
    return axiosService.delete<{ id: string }>(`/banners/${encodeURIComponent(id)}`, {
        functionName: 'deleteBanner',
    });
}
