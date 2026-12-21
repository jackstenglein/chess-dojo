'use client';

import { signupCta } from '@/app/[locale]/sensei-review/navCta';
import { barlowCondensed } from '@/components/landing/fonts';
import { usePathname } from '@/i18n/navigation';
import { DonateIcon } from '@/style/DonateIcon';
import { fontFamily } from '@/style/font';
import { PresenterIcon } from '@/style/PresenterIcon';
import {
    ChevronRight,
    Diamond,
    ExpandLess,
    ExpandMore,
    Forum,
    ImportContacts,
    Menu as MenuIcon,
    Sell,
    Storefront,
    EmojiEvents as Tournaments,
} from '@mui/icons-material';
import LoginIcon from '@mui/icons-material/Login';
import SensorOccupiedIcon from '@mui/icons-material/SensorOccupied';
import {
    Button,
    Chip,
    Collapse,
    IconButton,
    List,
    ListItemIcon,
    Menu,
    MenuItem,
    Stack,
    Tooltip,
    Typography,
    useMediaQuery,
} from '@mui/material';
import { useTranslations } from 'next-intl';
import React, { useState, type JSX } from 'react';
import { Logo, NavMenuItem, NavbarItem, StartItem } from './NavbarMenu';
import { WCC_EXTRA, wccNavItem } from './wccNavItem';

const UnauthenticatedMenu = () => {
    const largeMenu = useMediaQuery('(min-width:450px)');
    if (largeMenu) {
        return <LargeMenuUnauthenticated />;
    }
    return <ExtraSmallMenuUnauthenticated />;
};

export default UnauthenticatedMenu;

function unauthenticatedStartItems(
    toggleExpansion: (item: string) => void,
    t: ReturnType<typeof useTranslations>,
): NavbarItem[] {
    return [
        wccNavItem(),
        {
            id: 'live-classes',
            name: (
                <>
                    {t('liveClasses')}{' '}
                    <Chip label={t('new')} color='success' size='small' sx={{ ml: 1 }} />{' '}
                </>
            ),
            icon: <PresenterIcon sx={{ fontSize: '24px' }} />,
            href: '/live-classes',
        },
        {
            id: 'pricing',
            name: t('pricing'),
            icon: <Diamond />,
            href: '/prices',
        },
        {
            id: 'tournaments',
            name: t('tournaments'),
            icon: <Tournaments />,
            href: '/tournaments',
        },
        {
            id: 'blog',
            name: t('blog'),
            icon: <Forum />,
            href: '/blog',
        },
        {
            id: 'shop',
            name: t('shop'),
            icon: <Sell />,
            onClick: () => toggleExpansion('shop'),
            children: [
                {
                    id: 'courses',
                    name: t('courses'),
                    icon: <ImportContacts />,
                    href: '/courses',
                },
                {
                    id: 'merch',
                    name: t('merch'),
                    icon: <Storefront />,
                    href: 'https://www.chessdojo.shop/shop',
                    target: '_blank',
                },
                {
                    id: 'donate',
                    name: t('donate'),
                    href: '/donate',
                    icon: <DonateIcon />,
                },
            ],
        },
    ];
}

function useNavbarItems(handleClose: () => void) {
    const [openItems, setOpenItems] = useState<Record<string, boolean>>({});
    const t = useTranslations('navbar');

    // 150px more than before for the 2026 WCC item; lower it again with the item.
    const showAll = useMediaQuery('(min-width:1290px)');
    const showPricing = useMediaQuery('(min-width:980px)');
    const hide2 = useMediaQuery('(min-width:840px)');
    const hide3 = useMediaQuery('(min-width:676px)');

    const startItems = unauthenticatedStartItems(
        (item: string) => setOpenItems((v) => ({ ...v, [item]: !(v[item] || false) })),
        t,
    );

    // The 2026 WCC item is extra, so one more item folds into the menu at each
    // width than before. Drop WCC_EXTRA (and the showAll change) with the item.
    let startItemCount = 0;
    if (showAll) {
        startItemCount = startItems.length;
    } else if (showPricing) {
        startItemCount = startItems.length - 2 - WCC_EXTRA;
    } else if (hide2) {
        startItemCount = startItems.length - 3 - WCC_EXTRA;
    } else if (hide3) {
        startItemCount = startItems.length - 4 - WCC_EXTRA;
    } else {
        startItemCount = startItems.length - 5 - WCC_EXTRA;
    }
    startItemCount = Math.max(0, startItemCount);

    const shownStartItems: JSX.Element[] = startItems
        .slice(0, startItemCount)
        .map((item) => <StartItem key={item.id} item={item} meetingCount={0} />);

    const menuItems: JSX.Element[] = startItems
        .slice(startItemCount)
        .map((item) => (
            <NavMenuItem
                key={item.id}
                item={item}
                openItems={openItems}
                handleClose={handleClose}
            />
        ));

    return {
        startItems: shownStartItems,
        menuItems: menuItems,
    };
}

export const LargeMenuUnauthenticated = () => {
    const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
    const t = useTranslations('navbar');
    const signup = signupCta(usePathname(), t('signUp'));

    const handleOpen = (event: React.MouseEvent<HTMLElement>) => {
        setAnchorEl(event.currentTarget);
    };

    const handleClose = () => {
        setAnchorEl(null);
    };

    const { startItems, menuItems } = useNavbarItems(handleClose);

    return (
        <>
            <Logo />
            <Typography
                component='a'
                href='/'
                sx={{
                    fontFamily: (theme) => fontFamily(theme, barlowCondensed),
                    fontSize: '2rem',
                    fontWeight: '600',
                    letterSpacing: '2%',
                    textDecoration: 'none',
                    color: 'white',
                }}
            >
                ChessDojo
            </Typography>

            <Stack spacing={1} direction='row' sx={{ flexGrow: 1, justifyContent: 'end' }}>
                {startItems}

                {menuItems.length > 0 && (
                    <>
                        <Tooltip title={t('more')}>
                            <IconButton
                                data-testid='navbar-more-button'
                                onClick={handleOpen}
                                sx={{ color: 'white' }}
                            >
                                <MenuIcon />
                            </IconButton>
                        </Tooltip>
                        <Menu
                            id='menu-appbar'
                            anchorEl={anchorEl}
                            open={Boolean(anchorEl)}
                            onClose={handleClose}
                        >
                            {menuItems}
                        </Menu>
                    </>
                )}

                <Button href='/signin' color='dojoOrange' sx={{ fontWeight: 'bold' }}>
                    {t('signIn')}
                </Button>
                <Button href={signup.href} color='dojoOrange' sx={{ fontWeight: 'bold' }}>
                    {signup.label}
                </Button>
            </Stack>
        </>
    );
};

export const ExtraSmallMenuUnauthenticated = () => {
    const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
    const [openItems, setOpenItems] = useState<Record<string, boolean>>({});
    const t = useTranslations('navbar');
    const signup = signupCta(usePathname(), t('signUp'));

    const startItems = unauthenticatedStartItems(
        (item: string) => setOpenItems((v) => ({ ...v, [item]: !(v[item] || false) })),
        t,
    );

    const handleOpen = (event: React.MouseEvent<HTMLElement>) => {
        setAnchorEl(event.currentTarget);
    };

    const handleClose = () => {
        setAnchorEl(null);
        setOpenItems({});
    };

    return (
        <Stack
            direction='row'
            sx={{
                justifyContent: 'space-between',
                alignItems: 'center',
                flexGrow: 1,
                height: 1,
            }}
        >
            <Stack
                direction='row'
                sx={{
                    alignItems: 'center',
                }}
            >
                <Logo />
                <Typography
                    component='a'
                    href='/'
                    sx={{
                        fontFamily: (theme) => fontFamily(theme, barlowCondensed),
                        fontSize: '1.5rem',
                        fontWeight: '600',
                        letterSpacing: '2%',
                        textDecoration: 'none',
                        color: 'white',
                    }}
                >
                    ChessDojo
                </Typography>
            </Stack>
            <IconButton
                data-testid='navbar-more-button'
                size='medium'
                aria-label={t('navigationMenu')}
                aria-controls='menu-appbar'
                aria-haspopup='true'
                onClick={handleOpen}
                color='inherit'
            >
                <MenuIcon />
            </IconButton>
            <Menu
                id='menu-appbar'
                anchorEl={anchorEl}
                open={Boolean(anchorEl)}
                onClose={handleClose}
            >
                <MenuItem component='a' href='/signin'>
                    <ListItemIcon>
                        <LoginIcon />
                    </ListItemIcon>
                    <Typography
                        sx={{
                            textAlign: 'center',
                        }}
                    >
                        {t('signIn')}
                    </Typography>
                </MenuItem>
                <MenuItem component='a' href={signup.href}>
                    <ListItemIcon>
                        <SensorOccupiedIcon />
                    </ListItemIcon>
                    <Typography
                        sx={{
                            textAlign: 'center',
                        }}
                    >
                        {signup.label}
                    </Typography>
                </MenuItem>

                {startItems.map((item) => [
                    <MenuItem
                        key={item.id}
                        onClick={item.children ? item.onClick : undefined}
                        component={item.href ? 'a' : 'li'}
                        href={item.href}
                    >
                        <ListItemIcon>{item.icon}</ListItemIcon>
                        <Typography
                            sx={{
                                textAlign: 'center',
                            }}
                        >
                            {item.name}
                        </Typography>
                        {item.children &&
                            (openItems[item.id] ? (
                                <ListItemIcon sx={{ position: 'absolute', right: 0 }}>
                                    <ExpandLess />
                                </ListItemIcon>
                            ) : (
                                <ListItemIcon sx={{ position: 'absolute', right: 0 }}>
                                    <ExpandMore />
                                </ListItemIcon>
                            ))}
                    </MenuItem>,
                    item.children ? (
                        <Collapse in={openItems[item.id]}>
                            <List component='div' disablePadding>
                                {item.children.map((child) => (
                                    <MenuItem
                                        key={child.id}
                                        onClick={handleClose}
                                        component={child.href ? 'a' : 'li'}
                                        href={child.href}
                                        target={child.target}
                                        sx={{ pl: 3 }}
                                    >
                                        {child.icon ? (
                                            <ListItemIcon>{child.icon}</ListItemIcon>
                                        ) : (
                                            <ListItemIcon>
                                                <ChevronRight />
                                            </ListItemIcon>
                                        )}
                                        <Typography
                                            sx={{
                                                textAlign: 'center',
                                            }}
                                        >
                                            {child.name}
                                        </Typography>
                                    </MenuItem>
                                ))}
                            </List>
                        </Collapse>
                    ) : null,
                ])}
            </Menu>
        </Stack>
    );
};
