'use client';

import { usePostmortemRedirect } from '@/components/profile/yearReview/usePostmortemRedirect';
import LoadingPage from '@/loading/LoadingPage';

export function PostmortemRedirect() {
    usePostmortemRedirect();
    return <LoadingPage />;
}
