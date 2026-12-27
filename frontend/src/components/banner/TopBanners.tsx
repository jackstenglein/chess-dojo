import { AuthStatus, useAuth } from '@/auth/Auth';
import { JanuaryBanner } from '@/components/january/JanuaryBanner';
import { isFree } from '@/database/user';
import { usePathname } from '@/i18n/navigation';
import {
    isSiteContentAdmin,
    SubscriptionTier,
} from '@jackstenglein/chess-dojo-common/src/database/user';
import { Box } from '@mui/material';
import { useEffect, useRef } from 'react';
import { SiteBanners } from './SiteBanners';

/** Pages that show visitors no banners, so that nothing comes before what they came for. */
const NO_VISITOR_BANNERS = ['/daily-mix'];

/**
 * The live banners, right under the navbar's menu row on every page: a member's
 * banners when signed in, the ones marked for visitors when not. They sit inside the
 * navbar, so they stay with it as the page scrolls.
 *
 * Their height is published as --site-banners-height, which is part of
 * --navbar-height, so pages sized or pinned below the navbar leave room for them.
 */
export function TopBanners() {
    const auth = useAuth();
    // Also while sign-in is being checked, or a banner would flash by.
    const hidden =
        NO_VISITOR_BANNERS.includes(usePathname()) && auth.status !== AuthStatus.Authenticated;
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const element = ref.current;
        if (!element || typeof ResizeObserver === 'undefined') {
            return;
        }
        const root = document.documentElement;
        const update = () =>
            root.style.setProperty('--site-banners-height', `${element.offsetHeight}px`);
        update();
        const observer = new ResizeObserver(update);
        observer.observe(element);
        return () => {
            observer.disconnect();
            root.style.removeProperty('--site-banners-height');
        };
    }, []);

    let banners = null;
    if (auth.status === AuthStatus.Authenticated && auth.user) {
        const tier = isFree(auth.user)
            ? SubscriptionTier.Free
            : auth.user.subscriptionTier || SubscriptionTier.Basic;
        banners = <SiteBanners tier={tier} isAdmin={isSiteContentAdmin(auth.user)} />;
    } else if (auth.status === AuthStatus.Unauthenticated) {
        banners = <SiteBanners visitor />;
    }

    return (
        <Box ref={ref} data-testid='top-banners'>
            {!hidden && (
                <>
                    <JanuaryBanner />
                    {banners}
                </>
            )}
        </Box>
    );
}
