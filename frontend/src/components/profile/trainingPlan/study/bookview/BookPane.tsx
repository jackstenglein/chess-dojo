import PgnErrorBoundary from '@/games/view/PgnErrorBoundary';
import LoadingPage from '@/loading/LoadingPage';
import { useLightMode } from '@/style/useLightMode';
import { Box, Card } from '@mui/material';
import { useTranslations } from 'next-intl';
import { CSSProperties, ReactNode, Ref, useEffect, useRef, useState } from 'react';
import type { StudyItem } from '../book';
import { bookTypography, readerTypographyStyle, useBookSettings } from '../ReaderTypography';
import { DOCKED_CATALOG } from '../StudyLayout';
import { EditChapterButton, StudyPanel, type StudyPanelProps } from '../StudyPanel';
import type { StudyBoard } from '../useStudy';
import { BookSettings } from './BookSettings';
import { BookView } from './BookView';
import { useBookWidth } from './BookWidth';

export function BookPane({
    board,
    panel,
    fullscreenHeader,
    children,
}: {
    board?: StudyBoard;
    panel: StudyPanelProps;
    fullscreenHeader?: Ref<HTMLDivElement>;
    children: ReactNode;
}) {
    const light = useLightMode();
    const t = useTranslations('study.bookView');
    const [settings, change, size] = useBookSettings();
    const width = useBookWidth();
    const [screen, setScreen] = useState<'browser' | 'focus' | null>(null);
    const [error, setError] = useState(false);
    const shell = useRef<HTMLDialogElement>(null);
    const reader = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const onFullscreen = () => {
            setScreen((current) =>
                document.fullscreenElement === reader.current
                    ? 'browser'
                    : current === 'browser'
                      ? null
                      : current,
            );
        };
        const escape = (event: KeyboardEvent) => {
            if (
                event.key === 'Escape' &&
                !event.defaultPrevented &&
                document.fullscreenElement === reader.current &&
                reader.current
            ) {
                event.preventDefault();
                void document.exitFullscreen().catch(() => setError(true));
            }
        };
        document.addEventListener('fullscreenchange', onFullscreen);
        document.addEventListener('keydown', escape);
        return () => {
            document.removeEventListener('fullscreenchange', onFullscreen);
            document.removeEventListener('keydown', escape);
        };
    }, []);

    function leaveFocus() {
        const dialog = shell.current;
        if (!dialog) return;
        dialog.close();
        dialog.show();
        setScreen(null);
    }

    async function toggle() {
        const dialog = shell.current;
        const card = reader.current;
        if (!dialog || !card) return;
        setError(false);
        try {
            if (screen === 'focus') {
                leaveFocus();
                return;
            }
            if (document.fullscreenElement === card) {
                await document.exitFullscreen();
                return;
            }
            if (document.fullscreenEnabled && card.requestFullscreen) {
                try {
                    await card.requestFullscreen();
                    return;
                } catch {
                    // A browser may expose fullscreen but deny this request.
                    if (!card.isConnected) return;
                }
            }
            dialog.close();
            dialog.showModal();
            setScreen('focus');
        } catch {
            setError(true);
        }
    }

    return (
        <Box
            component='dialog'
            open
            ref={shell}
            role={screen === 'focus' ? 'dialog' : 'presentation'}
            aria-label={screen === 'focus' ? t('screen') : undefined}
            onCancel={(e) => {
                if (screen === 'focus') {
                    e.preventDefault();
                    leaveFocus();
                }
            }}
            sx={{
                position: 'static',
                p: 0,
                m: 0,
                border: 0,
                width: 1,
                maxWidth: 'none',
                maxHeight: 'none',
                background: 'transparent',
                color: 'inherit',
                '&:modal': { position: 'fixed', inset: 0, height: '100dvh', overflow: 'hidden' },
            }}
        >
            <Card
                ref={reader}
                variant={light ? 'outlined' : 'elevation'}
                elevation={light ? undefined : 3}
                sx={{
                    '--preview-height': fullscreenHeader ? '56px' : '0px',
                    // Leave room for the button that opens the catalog drawer.
                    height: 'max(400px, calc(100svh - var(--navbar-height, 64px) - var(--preview-height) - 80px))',
                    [`@media ${DOCKED_CATALOG}`]: {
                        height: 'max(400px, calc(100svh - var(--navbar-height, 64px) - var(--preview-height) - 32px))',
                    },
                    '&:fullscreen, dialog:modal > &': {
                        height: '100%',
                        width: '100%',
                        borderRadius: 0,
                    },
                    display: 'flex',
                    flexDirection: 'column',
                    boxShadow: 'none',
                    '--book-font-size': `${size / 16}rem`,
                }}
                // Inline width avoids a new CSS class for each slider step.
                style={
                    {
                        ...readerTypographyStyle(bookTypography(settings)),
                        '--book-width': width.css,
                    } as CSSProperties
                }
            >
                {screen && fullscreenHeader && (
                    <Box ref={fullscreenHeader} sx={{ flexShrink: 0 }} />
                )}
                <StudyPanel
                    {...panel}
                    bookControls={
                        <BookSettings
                            settings={settings}
                            size={size}
                            change={change}
                            width={width}
                            screen={screen !== null}
                            toggle={() => void toggle()}
                            container={() => reader.current}
                            error={error ? t('screenFailed') : null}
                            editButton={
                                <EditChapterButton
                                    onClick={panel.onEditChapter}
                                    container={() => (screen && reader.current) ?? document.body}
                                />
                            }
                        />
                    }
                    bookContent={
                        board ? (
                            <PgnErrorBoundary
                                key={board.key}
                                pgn={board.pgn}
                                disableExport={board.disableExport}
                            >
                                {children}
                                <BookChapterView board={board} item={panel.current} />
                            </PgnErrorBoundary>
                        ) : (
                            <LoadingPage />
                        )
                    }
                />
            </Card>
        </Box>
    );
}

function BookChapterView({ board, item }: { board: StudyBoard; item: StudyItem }) {
    const [pgn] = useState(board.latestPgn);
    return <BookView pgn={pgn} orientation={board.orientation} itemKey={item.key} />;
}
