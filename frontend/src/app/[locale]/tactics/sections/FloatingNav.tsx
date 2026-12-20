'use client';

import { Link } from '@/components/navigation/Link';
import { ExpandMore } from '@mui/icons-material';
import { Box, Button, GlobalStyles, Menu, MenuItem, Stack } from '@mui/material';
import { useEffect, useState } from 'react';
import { OFFER_ELEMENT_ID } from '../../class/sections/shared';
import { FORGER_LOGO } from '../content';
import { GUIDE_ELEMENT_ID } from './Results';
import { TESTS_ELEMENT_ID } from './TestCards';

/** The page's sections, in the order they come, as the bar links to them. */
export const FORGER_ELEMENT_ID = 'forger';
export const FEATURES_ELEMENT_ID = 'features';
export const HOW_IT_WORKS_ELEMENT_ID = 'how-it-works';
export const FAQ_ELEMENT_ID = 'faq';

/** The bar shows once the page's own header has scrolled away. */
const SHOW_AFTER_PX = 120;

/** A section counts as the one being read once its top passes this line. */
const ACTIVE_LINE_PX = 140;

const LINKS: { label: string; id: string }[] = [
    { label: 'Get your rating', id: TESTS_ELEMENT_ID },
    { label: 'What is it', id: FORGER_ELEMENT_ID },
    { label: 'Features', id: FEATURES_ELEMENT_ID },
    { label: 'How the test works', id: HOW_IT_WORKS_ELEMENT_ID },
    { label: 'Guide', id: GUIDE_ELEMENT_ID },
    { label: 'Plans', id: OFFER_ELEMENT_ID },
    { label: 'FAQ', id: FAQ_ELEMENT_ID },
];

/** The last section whose top has passed the active line. */
function activeSection(): string | undefined {
    let active: string | undefined;
    for (const link of LINKS) {
        const top = document.getElementById(link.id)?.getBoundingClientRect().top;
        if (top !== undefined && top <= ACTIVE_LINE_PX) {
            active = link.id;
        }
    }
    return active;
}

function scrollToId(id: string) {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth' });
}

/**
 * A rounded bar that floats over the top of the page once the visitor scrolls,
 * with a link to each part of the page and a button back to the tests.
 */
export function FloatingNav({ onTests }: { onTests: () => void }) {
    const [shown, setShown] = useState(false);
    const [active, setActive] = useState<string>();
    const [menuAnchor, setMenuAnchor] = useState<HTMLElement | null>(null);

    const go = (id: string) => (id === TESTS_ELEMENT_ID ? onTests() : scrollToId(id));
    const activeLabel = LINKS.find((link) => link.id === active)?.label ?? 'Sections';

    useEffect(() => {
        const update = () => {
            setShown(window.scrollY > SHOW_AFTER_PX);
            setActive(activeSection());
        };
        update();
        window.addEventListener('scroll', update, { passive: true });
        return () => window.removeEventListener('scroll', update);
    }, []);

    return (
        <>
            {/* Anchors land below the bar, not under it. */}
            <GlobalStyles styles={{ html: { scrollPaddingTop: 88 } }} />
            <Box
                component='nav'
                aria-label='On this page'
                aria-hidden={!shown}
                sx={{
                    position: 'fixed',
                    top: { xs: 8, md: 14 },
                    left: '50%',
                    zIndex: 1200,
                    width: 'min(calc(100% - 16px), 1100px)',
                    transform: shown ? 'translate(-50%, 0)' : 'translate(-50%, -140%)',
                    opacity: shown ? 1 : 0,
                    pointerEvents: shown ? 'auto' : 'none',
                    transition: 'transform 250ms ease, opacity 250ms ease',
                    borderRadius: 999,
                    border: '1px solid rgba(255, 255, 255, 0.12)',
                    bgcolor: 'rgba(12, 13, 18, 0.72)',
                    backdropFilter: 'blur(14px) saturate(140%)',
                    WebkitBackdropFilter: 'blur(14px) saturate(140%)',
                    boxShadow: '0 10px 30px rgba(0, 0, 0, 0.35)',
                }}
            >
                <Stack
                    direction='row'
                    sx={{
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 1,
                        pl: { xs: 1.5, md: 2.25 },
                        pr: 0.75,
                        py: 0.75,
                    }}
                >
                    <Stack
                        component={Link}
                        href='/'
                        tabIndex={shown ? 0 : -1}
                        aria-label='ChessDojo home'
                        sx={{ color: 'common.white', alignItems: 'center', minHeight: 44 }}
                    >
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img src={FORGER_LOGO} alt='' width={46} height={46} />
                    </Stack>

                    <Stack
                        direction='row'
                        sx={{ display: { xs: 'none', md: 'flex' }, gap: 0.5, alignItems: 'center' }}
                    >
                        {LINKS.map((link) => (
                            <Button
                                key={link.label}
                                tabIndex={shown ? 0 : -1}
                                aria-current={active === link.id ? 'location' : undefined}
                                onClick={() => go(link.id)}
                                sx={{
                                    color:
                                        active === link.id
                                            ? 'common.white'
                                            : 'rgba(255, 255, 255, 0.72)',
                                    bgcolor:
                                        active === link.id
                                            ? 'rgba(255, 255, 255, 0.12)'
                                            : 'transparent',
                                    whiteSpace: 'nowrap',
                                    fontWeight: 500,
                                    textTransform: 'none',
                                    fontSize: '0.95rem',
                                    borderRadius: 999,
                                    px: 1.5,
                                    minHeight: 40,
                                    '&:hover': {
                                        color: 'common.white',
                                        bgcolor: 'rgba(255, 255, 255, 0.08)',
                                    },
                                }}
                            >
                                {link.label}
                            </Button>
                        ))}
                    </Stack>

                    {/* On a phone the sections sit in a menu, named after the one being read. */}
                    <Button
                        tabIndex={shown ? 0 : -1}
                        aria-haspopup='menu'
                        aria-expanded={!!menuAnchor}
                        endIcon={<ExpandMore />}
                        onClick={(event) => setMenuAnchor(event.currentTarget)}
                        sx={{
                            display: { xs: 'inline-flex', md: 'none' },
                            flexGrow: 1,
                            justifyContent: 'center',
                            minWidth: 0,
                            minHeight: 44,
                            color: 'common.white',
                            textTransform: 'none',
                            fontWeight: 500,
                            fontSize: '0.95rem',
                            borderRadius: 999,
                            whiteSpace: 'nowrap',
                        }}
                    >
                        {activeLabel}
                    </Button>
                    <Menu
                        anchorEl={menuAnchor}
                        open={!!menuAnchor}
                        onClose={() => setMenuAnchor(null)}
                        sx={{ zIndex: 1300 }}
                        slotProps={{
                            paper: {
                                sx: {
                                    mt: 1,
                                    minWidth: 220,
                                    bgcolor: '#15161D',
                                    backgroundImage: 'none',
                                    border: '1px solid rgba(255, 255, 255, 0.12)',
                                    borderRadius: 2,
                                },
                            },
                        }}
                    >
                        {LINKS.map((link) => (
                            <MenuItem
                                key={link.label}
                                selected={active === link.id}
                                onClick={() => {
                                    setMenuAnchor(null);
                                    go(link.id);
                                }}
                                sx={{ minHeight: 44 }}
                            >
                                {link.label}
                            </MenuItem>
                        ))}
                    </Menu>

                    <Button
                        variant='contained'
                        color='dojoOrange'
                        tabIndex={shown ? 0 : -1}
                        onClick={onTests}
                        sx={{ borderRadius: 999, px: 2.5, minHeight: 44, fontWeight: 600 }}
                    >
                        Take a test
                    </Button>
                </Stack>
            </Box>
        </>
    );
}
