import { useLightMode } from '@/style/useLightMode';
import { KeyboardDoubleArrowRight, MenuOpen } from '@mui/icons-material';
import { Box, Card, Drawer, IconButton, Stack, useMediaQuery } from '@mui/material';
import { useTranslations } from 'next-intl';
import { ReactNode, useEffect, useState } from 'react';

export interface StudyLayoutProps {
    /** Allow the desktop catalog to collapse. Close the drawer when a selection opens the board. */
    catalog: (onCollapse?: () => void, onNavigate?: () => void) => ReactNode;
    catalogOpen: boolean;
    /** Keep the drawer open while the member switches tabs or expands milestones. */
    onToggleCatalog: () => void;
    children: ReactNode;
}

const CATALOG_WIDTH = 300;
const COLLAPSED_WIDTH = 36;

/**
 * In a narrower window the board and commentary do not fit side by side next to the catalog.
 * The em unit follows the browser's font size.
 */
export const DOCKED_CATALOG = '(min-width: 76.5em)';

/** The catalog matches the height of the pane on desktop and opens in a drawer on smaller screens. */
export function StudyLayout({ catalog, catalogOpen, onToggleCatalog, children }: StudyLayoutProps) {
    const t = useTranslations('study.catalog');
    const wide = useMediaQuery(DOCKED_CATALOG);
    const light = useLightMode();
    const [drawerOpen, setDrawerOpen] = useState(false);
    // Rotating a tablet back must not reopen the drawer.
    if (wide && drawerOpen) setDrawerOpen(false);

    const closeDrawer = () => setDrawerOpen(false);

    // The board only resizes on window events, which can come before the catalog docks.
    useEffect(() => {
        window.dispatchEvent(new Event('resize'));
    }, [catalogOpen, wide]);

    return (
        <Stack
            direction={wide ? 'row' : 'column'}
            sx={{ py: 2, px: { xs: 1, md: 2 }, gap: wide ? 2 : 0, alignItems: 'stretch' }}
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
                        // Above the navbar, but below a dialog that opens from the catalog.
                        sx={(theme) => ({ zIndex: theme.zIndex.modal })}
                    >
                        <Stack sx={{ width: CATALOG_WIDTH, height: 1 }}>
                            {catalog(undefined, closeDrawer)}
                        </Stack>
                    </Drawer>
                </>
            ) : catalogOpen ? (
                // Let the pane set the row height even when the catalog is longer.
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
