'use client';

import { useEvents } from '@/api/cache/Cache';
import { useAuth } from '@/auth/Auth';
import { TopBanners } from '@/components/banner/TopBanners';
import { Event, EventStatus, getEventEnd } from '@/database/event';
import { usePathname } from '@/i18n/navigation';
import {
    AppBar,
    Container,
    Slide,
    Theme,
    Toolbar,
    useMediaQuery,
    useScrollTrigger,
} from '@mui/material';
import NavbarMenu from './NavbarMenu';

interface HideOnScrollProps {
    children: React.ReactElement;
}

function HideOnScroll(props: HideOnScrollProps) {
    const isMedium = useMediaQuery((theme: Theme) => theme.breakpoints.up('md'));
    const trigger = useScrollTrigger({ threshold: 20 });

    return (
        <Slide appear={false} direction='down' in={!trigger || isMedium}>
            {props.children}
        </Slide>
    );
}

const Navbar = () => {
    const auth = useAuth();
    const pathname = usePathname();

    const filterTime = new Date(new Date().getTime()).toISOString();
    const { events } = useEvents();

    const meetingCount = events.filter((e: Event) => {
        if (!e.participants || Object.values(e.participants).length === 0) {
            return false;
        }
        if (e.owner !== auth.user?.username && !e.participants[auth.user?.username || '']) {
            return false;
        }
        return e.status !== EventStatus.Canceled && getEventEnd(e).toISOString() >= filterTime;
    }).length;

    // The /class campaign pages have one goal, so they drop the site navigation.
    if (pathname === '/class') {
        return null;
    }

    return (
        <HideOnScroll>
            <AppBar data-testid='navbar' position='sticky' sx={{ zIndex: 1300 }}>
                <Container maxWidth={false} sx={{ height: 'var(--navbar-bar-height)' }}>
                    <Toolbar disableGutters sx={{ height: 1 }}>
                        <NavbarMenu meetingCount={meetingCount} />
                    </Toolbar>
                </Container>
                {/* Live banners hug the menu row on every page. */}
                <TopBanners />
            </AppBar>
        </HideOnScroll>
    );
};

export default Navbar;
