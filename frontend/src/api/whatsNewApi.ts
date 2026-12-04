import { getConfig } from '@/config';
import {
    CreateWhatsNewCardRequest,
    UpdateWhatsNewCardRequest,
    UploadWhatsNewImageRequest,
    UploadWhatsNewImageResponse,
    WhatsNewCard,
} from '@jackstenglein/chess-dojo-common/src/whatsNew/api';
import { AxiosResponse } from 'axios';
import { axiosService } from './axiosService';

export interface ListWhatsNewCardsResponse {
    cards: WhatsNewCard[];
}

/**
 * Lists What's New cards, newest first.
 * @param includeInactive If true, inactive cards are included. Admins only.
 */
export function listWhatsNewCards(
    includeInactive = false,
): Promise<AxiosResponse<ListWhatsNewCardsResponse>> {
    return axiosService.get<ListWhatsNewCardsResponse>('/whats-new', {
        params: includeInactive ? { includeInactive: 'true' } : undefined,
        functionName: 'listWhatsNewCards',
    });
}

/** Creates a What's New card. Admins only. */
export function createWhatsNewCard(
    request: CreateWhatsNewCardRequest,
): Promise<AxiosResponse<WhatsNewCard>> {
    return axiosService.post<WhatsNewCard>('/whats-new', request, {
        functionName: 'createWhatsNewCard',
    });
}

/** Updates a What's New card. Admins only. */
export function updateWhatsNewCard({
    id,
    ...request
}: UpdateWhatsNewCardRequest): Promise<AxiosResponse<WhatsNewCard>> {
    return axiosService.put<WhatsNewCard>(`/whats-new/${encodeURIComponent(id)}`, request, {
        functionName: 'updateWhatsNewCard',
    });
}

/** Deletes a What's New card. Admins only. */
export function deleteWhatsNewCard(id: string): Promise<AxiosResponse<{ id: string }>> {
    return axiosService.delete<{ id: string }>(`/whats-new/${encodeURIComponent(id)}`, {
        functionName: 'deleteWhatsNewCard',
    });
}

/**
 * Uploads a What's New thumbnail to the public pictures bucket. Admins only.
 * @returns The public URL of the uploaded image.
 */
export async function uploadWhatsNewImage(request: UploadWhatsNewImageRequest): Promise<string> {
    const res = await axiosService.post<UploadWhatsNewImageResponse>('/whats-new/images', request, {
        functionName: 'uploadWhatsNewImage',
    });
    return `${getConfig().media.picturesBucket}/${res.data.key}`;
}
