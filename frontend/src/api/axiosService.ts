import { EventType, trackEvent } from '@/analytics/events';
import { getConfig } from '@/config';
import { logger } from '@/logging/logger';
import { fetchAuthSession } from 'aws-amplify/auth';
import axios, { AxiosError } from 'axios';

const config = getConfig();

export const axiosService = axios.create({
    baseURL: config.api.baseUrl,
});

axiosService.interceptors.request.use(async (request) => {
    request.startTime = new Date().getTime();
    if (!request.url || !request.url.startsWith('/') || request.url.startsWith('/public/')) {
        return request;
    }

    const authTokens = await fetchAuthSession();
    const idToken = authTokens.tokens?.idToken?.toString();
    if (idToken) {
        request.headers.Authorization = `Bearer ${idToken}`;
    }

    return request;
});

axiosService.interceptors.request.use((request) => {
    logger.debug?.(
        `${request.functionName ?? request.url} request:`,
        request.omitPayloadFromLogs ? request.method : request,
    );
    return request;
});

axiosService.interceptors.response.use(
    (response) => {
        const endTime = new Date().getTime();
        const startTime = response.config.startTime ?? 0;
        response.latencyMillis = endTime - startTime;
        logger.debug?.(
            `${response.config.functionName ?? response.config.url} response:`,
            response.config.omitPayloadFromLogs ? response.status : response,
        );
        return response;
    },
    (err: AxiosError) => {
        const endTime = new Date().getTime();
        const startTime = err.config?.startTime ?? 0;
        err.latencyMillis = endTime - startTime;
        const message = `${err.config?.functionName ?? err.config?.url} error:`;
        if (err.config?.omitPayloadFromLogs) {
            logger.error?.(message, err.response?.status, err.message);
        } else {
            logger.error?.(message, err, JSON.stringify(err, null, 2));
        }
        trackEvent(EventType.ApiRequest, {
            result: 'failure',
            statusCode: err.status,
            url: err.config?.url,
            functionName: err.config?.functionName,
            latencyMillis: err.latencyMillis,
        });
        return Promise.reject(err);
    },
);
