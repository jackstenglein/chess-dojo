'use client';

import { AuthStatus, useAuth } from '@/auth/Auth';
import { useRouter } from '@/hooks/useRouter';
import { usePathname } from '@/i18n/navigation';
import LoadingPage from '@/loading/LoadingPage';
import { isSiteContentAdmin } from '@jackstenglein/chess-dojo-common/src/database/user';
import { useEffect } from 'react';
import { canOpenAdminPage } from './adminTools';

export default function AdminLayout({ children }: { children: React.ReactNode }) {
    const auth = useAuth();
    const router = useRouter();
    const allowed = canOpenAdminPage(auth.user, usePathname());
    // Junior admins who open a page they can't use land on the list of those they can.
    const fallback = isSiteContentAdmin(auth.user) ? '/admin' : '/profile';

    useEffect(() => {
        if (auth.status !== AuthStatus.Loading && !allowed) {
            router.replace(fallback);
        }
    }, [auth.status, allowed, fallback, router]);

    if (auth.status === AuthStatus.Loading || !allowed) {
        return <LoadingPage />;
    }

    return <>{children}</>;
}
