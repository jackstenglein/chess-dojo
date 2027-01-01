import { AxiosError } from 'axios';

/** Returns what to tell the user about a failed request. */
export function errorMessage(err: unknown): string {
    const response = (err as AxiosError<{ message?: string }>).response;
    return response?.data.message ?? 'Something went wrong. Please try again.';
}
