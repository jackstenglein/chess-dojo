import { useLightMode } from '@/style/useLightMode';
import { KeyboardDoubleArrowRight, MenuOpen } from '@mui/icons-material';
import { Box, Card, Drawer, IconButton, Stack, Theme, useMediaQuery } from '@mui/material';
import { useTranslations } from 'next-intl';
import { ReactNode, useEffect, useState } from 'react';

export interface StudyLayoutProps {
    /** Allow the desktop catalog to collapse. Close the drawer when a selection opens the board. */
    catalog: (onCollapse?: () => void, onNavigate?: () => void) => ReactNode;
    catalogOpen: boolean;
    /** Keep the drawer open while the member switches tabs or expands milestones. */
    hasMilestones?: boolean;
    onToggleCatalog: () => void;
    children: ReactNode;
}

const CATALOG_WIDTH = 300;
const COLLAPSED_WIDTH = 36;

/**
 * At the medium breakpoint and above, the catalog matches the board's height. On smaller
 * screens it opens in a drawer.
 */
export function StudyLayout({
    catalog,
    catalogOpen,
    hasMilestones,
    onToggleCatalog,
    children,
}: StudyLayoutProps) {
    const t = useTranslations('study.catalog');
    const wide = useMediaQuery((theme: Theme) => theme.breakpoints.up('md'));
    const light = useLightMode();
    const [drawerOpen, setDrawerOpen] = useState(false);

    const closeDrawer = () => setDrawerOpen(false);

    // The board only resizes on window events.
    useEffect(() => {
        window.dispatchEvent(new Event('resize'));
    }, [catalogOpen]);

    return (
        <Stack
            direction={{ xs: 'column', md: 'row' }}
            sx={{ py: 2, px: { xs: 1, md: 2 }, gap: { md: 2 }, alignItems: 'stretch' }}
        >
            {!wide ? (
                <>
                    <Stack direction='row' sx={{ mb: 1 }}>
                        <IconButton onClick={() => setDrawerOpen(true)} aria-label='catalog'>
                            <MenuOpen />
                        </IconButton>
                    </Stack>
                    <Drawer
                        open={drawerOpen}
                        onClose={closeDrawer}
                        sx={(theme) => ({ zIndex: theme.zIndex.modal + 1 })}
                    >
                        <Stack
                            sx={{ width: CATALOG_WIDTH, height: 1 }}
                            onClick={hasMilestones ? undefined : closeDrawer}
                        >
                            {catalog(undefined, hasMilestones ? closeDrawer : undefined)}
                        </Stack>
                    </Drawer>
                </>
            ) : catalogOpen ? (
                // Let the board set the row height even when the catalog is longer.
                <Box sx={{ width: CATALOG_WIDTH, flexShrink: 0, position: 'relative' }}>
                    <Card
                        elevation={light ? undefined : 3}
                        variant={light ? 'outlined' : 'elevation'}
                        sx={{
                            position: 'absolute',
                            inset: 0,
                            display: 'flex',
                            flexDirection: 'column',
                            overflow: 'hidden',
                            boxShadow: 'none',
                        }}
                    >
                        {catalog(onToggleCatalog)}
                    </Card>
                </Box>
            ) : (
                <Box sx={{ width: COLLAPSED_WIDTH, flexShrink: 0 }}>
                    <IconButton
                        onClick={onToggleCatalog}
                        aria-label={t('expand')}
                        data-testid='study-catalog-expand'
                        size='small'
                    >
                        <KeyboardDoubleArrowRight />
                    </IconButton>
                </Box>
            )}
            <Box sx={{ flexGrow: 1, minWidth: 0 }}>{children}</Box>
        </Stack>
    );
}
