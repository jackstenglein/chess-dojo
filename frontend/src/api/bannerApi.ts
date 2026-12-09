import {
    Banner,
    CreateBannerRequest,
    ListBannersResponse,
    TrackBannersRequest,
    TrackPublicBannersRequest,
    UpdateBannerRequest,
} from '@jackstenglein/chess-dojo-common/src/banner/api';
import { AxiosResponse } from 'axios';
import { axiosService } from './axiosService';

/**
 * Lists banners, newest start first.
 * @param all If true, every banner, including hidden and ended ones, and its view, click
 * and close counts. Admins only.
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

/** Records that the member saw, clicked or closed banners. Each member counts once. */
export function trackBanners(request: TrackBannersRequest): Promise<AxiosResponse<unknown>> {
    return axiosService.post('/banners/events', request, {
        functionName: 'trackBanners',
    });
}

/**
 * Records that a visitor who is not signed in saw, clicked or closed banners. Needs no
 * sign-in. Each visitor id counts once.
 */
export function trackPublicBanners(
    request: TrackPublicBannersRequest,
): Promise<AxiosResponse<unknown>> {
    return axiosService.post('/public/banners/events', request, {
        functionName: 'trackPublicBanners',
    });
}
