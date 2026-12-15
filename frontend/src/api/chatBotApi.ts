import {
    ChatFeedbackRequest,
    ChatRequest,
    ChatResponse,
    GetChatHistoryResponse,
} from '@jackstenglein/chess-dojo-common/src/chatBot/api';
import { AxiosResponse } from 'axios';
import { axiosService } from './axiosService';

/**
 * Sends a message to DojoAI.
 * @param request The request to send.
 * @param isAuthenticated Whether the caller is signed in (uses JWT-authenticated route).
 * @returns An Axios Response containing DojoAI's response.
 */
export async function sendMessage(
    request: ChatRequest,
    isAuthenticated = false,
): Promise<AxiosResponse<ChatResponse>> {
    const url = isAuthenticated ? '/dojoai/chat' : '/public/dojoai/chat';
    return await axiosService.post(url, request, {
        functionName: 'sendMessage',
    });
}

/**
 * Gets the DojoAI message history for the given thread.
 * @param threadId The ID of the thread to get.
 * @param isAuthenticated Whether the caller is signed in (uses JWT-authenticated route).
 * @returns The message history.
 */
export async function getChatHistory(
    threadId?: string,
    isAuthenticated = false,
): Promise<AxiosResponse<GetChatHistoryResponse>> {
    const url = isAuthenticated ? '/dojoai/chat' : '/public/dojoai/chat';
    return await axiosService.get(url, {
        params: threadId ? { threadId } : undefined,
        functionName: 'getChatHistory',
    });
}

/**
 * Submits thumbs-up / thumbs-down feedback for a DojoAI reply.
 * @param request The feedback payload.
 * @param isAuthenticated Whether the caller is signed in.
 * @returns An Axios Response confirming the feedback was recorded.
 */
export async function sendChatFeedback(
    request: ChatFeedbackRequest,
    isAuthenticated = false,
): Promise<AxiosResponse<{ ok: boolean }>> {
    const url = isAuthenticated ? '/dojoai/feedback' : '/public/dojoai/feedback';
    return await axiosService.post(url, request, {
        functionName: 'sendChatFeedback',
    });
}
