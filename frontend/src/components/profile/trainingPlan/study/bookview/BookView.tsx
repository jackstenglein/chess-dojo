import { Chess, Move } from '@jackstenglein/chess';
import { ChevronLeft, ChevronRight, Close, MyLocation } from '@mui/icons-material';
import { Box, Button, IconButton, Paper, Stack, Tooltip, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useEffect, useEffectEvent, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { isEmptyPage } from '../courseEditor';
import { Flow } from './Flow';
import { DiagramContext, moveLabel, Position, type Diagram } from './shared';

interface BookViewProps {
    pgn: string;
    orientation: 'white' | 'black';
    itemKey: string;
}

export function BookView({ itemKey, ...props }: BookViewProps) {
    return <BookChapter key={itemKey} {...props} />;
}

type Selection = { kind: 'line'; moves: Move[]; index: number } | ({ kind: 'diagram' } & Diagram);

interface ReadingPlace {
    node: Node;
    box: Range | Element;
    top: number;
}

function characterAt(x: number, y: number) {
    let range: Range | null | undefined;
    if (document.caretPositionFromPoint) {
        const caret = document.caretPositionFromPoint(x, y);
        if (!caret) return;
        range = document.createRange();
        range.setStart(caret.offsetNode, caret.offset);
    } else {
        // eslint-disable-next-line @typescript-eslint/no-deprecated -- Older WebKit exposes only the Range API.
        range = document.caretRangeFromPoint?.(x, y);
    }
    const text = range?.startContainer;
    if (!range || !(text instanceof Text) || !text.length) return;
    const offset = Math.min(range.startOffset, text.length - 1);
    range.setStart(text, offset);
    range.setEnd(text, offset + 1);
    return range;
}

function readingPlace(pane: HTMLElement, button?: HTMLButtonElement | null): ReadingPlace | null {
    const bounds = pane.getBoundingClientRect();
    if (button && pane.contains(button)) {
        const rect = button.getBoundingClientRect();
        if (rect.bottom > bounds.top && rect.top < bounds.bottom) {
            return { node: button, box: button, top: rect.top - bounds.top };
        }
    }

    const article = pane.querySelector('article');
    if (!article) return null;
    const x = article.getBoundingClientRect().left + 1;
    const y = Math.max(bounds.top, 0) + 1;
    // In the gap between lines the browser can return a caret on the line above the pane.
    const lineHeight = parseFloat(getComputedStyle(article).lineHeight);
    for (const point of [y, y + lineHeight / 2]) {
        const range = characterAt(x, point);
        if (!range || !article.contains(range.startContainer)) continue;
        const rect = range.getBoundingClientRect();
        if (rect.width && rect.bottom > Math.max(0, bounds.top) && rect.top < bounds.bottom) {
            return { node: range.startContainer, box: range, top: rect.top - bounds.top };
        }
    }

    // Use a visible element when the browser cannot locate a caret in a gap or image.
    const element = document.elementFromPoint?.(x, y);
    return element && article.contains(element)
        ? { node: element, box: element, top: element.getBoundingClientRect().top - bounds.top }
        : null;
}

function BookChapter({ pgn, orientation }: Omit<BookViewProps, 'itemKey'>) {
    const t = useTranslations('study.bookView');
    const controls = useTranslations('analysisBoard.boardButtons');
    const game = useMemo(() => new Chess({ pgn }), [pgn]);
    const [selection, setSelection] = useState<Selection | null>(null);
    const book = useRef<HTMLDivElement>(null);
    const pane = useRef<HTMLDivElement>(null);
    const anchor = useRef<ReadingPlace | null>(null);
    const focusReturn = useRef<HTMLButtonElement | null>(null);
    const line = selection?.kind === 'line' ? selection : null;
    const diagram = selection?.kind === 'diagram' ? selection : null;
    const current = line?.moves[line.index] ?? null;
    const previous = line && line.index >= 0;
    const next = line && line.index + 1 < line.moves.length;
    const locateLabel = t(current ? 'locate' : 'locatePosition');

    function select(move: Move) {
        if (move === current) {
            close();
            return;
        }
        // Stepping back across a fork must keep the continuation the reader chose.
        const end = move.variation[move.variation.length - 1];
        const moves = game.pgn.history.historyToMove(end);
        setSelection({ kind: 'line', moves, index: moves.indexOf(move) });
    }

    function step(delta: -1 | 1) {
        if (line && (delta === -1 ? previous : next)) {
            setSelection({ ...line, index: line.index + delta });
        }
    }

    function selectedButton() {
        return pane.current?.querySelector<HTMLButtonElement>('[aria-current="step"]');
    }

    function capturePlace(button?: HTMLButtonElement | null) {
        if (pane.current) anchor.current = readingPlace(pane.current, button);
    }

    function close() {
        (selectedButton() ?? focusReturn.current ?? pane.current)?.focus({ preventScroll: true });
        setSelection(null);
    }

    function locate() {
        const button = selectedButton();
        if (!pane.current) return;
        if (!button) {
            pane.current.scrollTop = 0;
            return;
        }
        pane.current.scrollTop +=
            button.getBoundingClientRect().top -
            pane.current.getBoundingClientRect().top -
            pane.current.clientHeight / 3;
    }

    const onKeyDown = useEffectEvent((event: KeyboardEvent) => {
        const target = event.target;
        if (
            target instanceof Element &&
            target !== document.body &&
            !book.current?.contains(target)
        )
            return;
        if (
            !selection ||
            event.defaultPrevented ||
            event.altKey ||
            event.ctrlKey ||
            event.metaKey ||
            event.shiftKey
        )
            return;
        if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            step(event.key === 'ArrowLeft' ? -1 : 1);
        } else if (event.key === 'Escape' && !book.current?.closest(':fullscreen, dialog:modal')) {
            event.preventDefault();
            close();
        }
    });

    const boardOpen = selection !== null;
    useLayoutEffect(() => {
        const scroll = pane.current;
        const article = scroll?.querySelector('article');
        if (!scroll || !article || typeof ResizeObserver === 'undefined') return;

        let width = article.getBoundingClientRect().width;
        let height = scroll.clientHeight;
        let knownScrollTop = scroll.scrollTop;
        const onScroll = () => {
            // A resize can emit a scroll event before its observer sees the new layout.
            if (article.getBoundingClientRect().width !== width || scroll.clientHeight !== height)
                return;
            if (scroll.scrollTop !== knownScrollTop) {
                knownScrollTop = scroll.scrollTop;
                capturePlace();
            }
        };

        const observer = new ResizeObserver(() => {
            const nextWidth = article.getBoundingClientRect().width;
            const nextHeight = scroll.clientHeight;
            if (nextWidth === width && nextHeight === height) return;
            width = nextWidth;
            height = nextHeight;
            const saved = anchor.current;
            if (!saved?.node.isConnected || !scroll.contains(saved.node)) return;
            const top = saved.box.getBoundingClientRect().top - scroll.getBoundingClientRect().top;
            scroll.scrollTop += top - saved.top;
            // Preserve the fractional offset across resizes and the scroll event we just triggered.
            knownScrollTop = scroll.scrollTop;
        });
        observer.observe(article);
        observer.observe(scroll);
        scroll.addEventListener('scroll', onScroll);
        return () => {
            observer.disconnect();
            scroll.removeEventListener('scroll', onScroll);
        };
    }, []);

    useLayoutEffect(() => {
        const button = selectedButton();
        if (selection && button !== anchor.current?.node) capturePlace(button);
    }, [selection]);

    useEffect(() => {
        if (!boardOpen) return;
        document.addEventListener('keydown', onKeyDown);
        return () => document.removeEventListener('keydown', onKeyDown);
    }, [boardOpen]);

    return (
        <Box
            ref={book}
            sx={{
                display: 'grid',
                flex: 1,
                minHeight: 0,
                gridTemplateColumns: {
                    xs: 'minmax(0, 1fr)',
                    sm: boardOpen ? 'minmax(0, 1fr) min(32%, 360px)' : undefined,
                },
                gridTemplateRows: {
                    xs: boardOpen
                        ? 'minmax(0, 1fr) min(187px, calc(22svh + 32px))'
                        : 'minmax(0, 1fr)',
                    sm: 'minmax(0, 1fr)',
                },
                gap: 1,
                px: { xs: 1, sm: 1.5 },
                pb: 1,
            }}
        >
            <Box
                ref={pane}
                tabIndex={0}
                data-book-scroll
                onClickCapture={(event) => {
                    if (event.target instanceof Element) {
                        const button = event.target.closest('button');
                        if (button) {
                            focusReturn.current = button;
                            capturePlace(button);
                        }
                    }
                }}
                sx={{
                    minWidth: 0,
                    minHeight: 0,
                    outline: 'none',
                    '&:focus-visible': {
                        outline: '2px solid',
                        outlineColor: 'primary.main',
                        outlineOffset: '-2px',
                    },
                    overflowY: 'auto',
                    overflowAnchor: 'none',
                    scrollbarGutter: 'stable',
                    px: { xs: 1, md: 2 },
                    py: 1.5,
                }}
            >
                <DiagramContext.Provider
                    value={{
                        active: diagram?.id,
                        show: (position) => {
                            if (position.id === diagram?.id) close();
                            else setSelection({ kind: 'diagram', ...position });
                        },
                    }}
                >
                    <Flow game={game} current={current} select={select} />
                </DiagramContext.Provider>
                {!game.history().length && !isEmptyPage(game) && (
                    <Button
                        size='small'
                        aria-current={line ? 'step' : undefined}
                        onClick={() =>
                            line ? close() : setSelection({ kind: 'line', moves: [], index: -1 })
                        }
                    >
                        {t('startingPosition')}
                    </Button>
                )}
            </Box>
            {selection && (
                <Paper
                    component='aside'
                    aria-label={t('board')}
                    variant='outlined'
                    sx={{
                        display: { xs: 'grid', sm: 'flex' },
                        gridTemplateColumns: 'auto auto',
                        gridTemplateRows: 'minmax(0, 1fr) auto',
                        flexDirection: 'column',
                        justifySelf: { xs: 'center', sm: 'stretch' },
                        alignSelf: { xs: 'stretch', sm: 'start' },
                        alignItems: 'center',
                        maxWidth: 1,
                        maxHeight: 1,
                        overflowY: 'auto',
                        gap: 0.75,
                        p: 1,
                    }}
                >
                    <Box
                        sx={{
                            height: { xs: 1, sm: 'auto' },
                            width: { sm: 1 },
                            aspectRatio: '1',
                            flexShrink: 0,
                        }}
                    >
                        <Position
                            game={game}
                            move={current}
                            diagramFen={diagram?.fen}
                            orientation={orientation}
                        />
                    </Box>
                    <Stack
                        sx={{
                            gridColumn: 2,
                            gridRow: '1 / 3',
                            flexDirection: { xs: 'column', sm: 'row' },
                            width: { sm: 1 },
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            flexWrap: 'wrap',
                        }}
                    >
                        <Typography variant='subtitle2' aria-live='polite'>
                            {current
                                ? moveLabel(current)
                                : t(diagram ? 'board' : 'startingPosition')}
                        </Typography>
                        <Stack direction='row'>
                            <IconButton
                                size='small'
                                aria-label={controls('previousMoveAria')}
                                disabled={!previous}
                                onClick={() => step(-1)}
                            >
                                <ChevronLeft />
                            </IconButton>
                            <IconButton
                                size='small'
                                aria-label={controls('nextMoveAria')}
                                disabled={!next}
                                onClick={() => step(1)}
                            >
                                <ChevronRight />
                            </IconButton>
                            <Tooltip title={locateLabel}>
                                <IconButton size='small' aria-label={locateLabel} onClick={locate}>
                                    <MyLocation fontSize='small' />
                                </IconButton>
                            </Tooltip>
                        </Stack>
                    </Stack>
                    <Button
                        variant='outlined'
                        size='small'
                        startIcon={<Close />}
                        onClick={close}
                        sx={{ gridColumn: 1, gridRow: 2, flexShrink: 0, alignSelf: 'stretch' }}
                    >
                        {t('close')}
                    </Button>
                </Paper>
            )}
        </Box>
    );
}
