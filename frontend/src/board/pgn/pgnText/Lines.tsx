import { useAuth } from '@/auth/Auth';
import useGame from '@/context/useGame';
import { CommentType, Event, EventType, Move } from '@jackstenglein/chess';
import { Box, Collapse, Divider, Stack, Tooltip, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { Fragment, useEffect, useMemo, useRef, useState, type JSX } from 'react';
import { useLocalStorage } from 'usehooks-ts';
import { getInlineCommentsForMove } from '../boardTools/underboard/comments/positionComments';
import {
    isSuggestedVariation,
    isVariationSuggestor,
} from '../boardTools/underboard/comments/suggestVariation';
import {
    ShowInlineCommentsInPgn,
    ShowSuggestedVariations,
} from '../boardTools/underboard/settings/ViewerSettings';
import { scalePgnRem } from '../boardTools/underboard/settings/viewerSettingsConstants';
import { useChess } from '../PgnBoard';
import { Comments } from './Comments';
import MoveButton, { MoveButtonSlotProps } from './MoveButton';

const borderWidth = 1.5; // px
const lineInset = 8; // px

interface LineProps {
    suppressRootVariations?: boolean;
    line: Move[];
    depth: number;
    handleScroll: (child: HTMLElement | null) => void;
    onExpand: () => void;
    forceShowSuggestedVariations?: boolean;
    showInlinePositionComments?: boolean;
    slotProps?: {
        moveButton?: MoveButtonSlotProps;
    };
}

export const Line: React.FC<LineProps> = ({
    suppressRootVariations,
    line,
    depth,
    handleScroll,
    onExpand,
    forceShowSuggestedVariations,
    showInlinePositionComments = true,
    slotProps,
}) => {
    const { user } = useAuth();
    const { chess } = useChess();
    const { game } = useGame();
    const [, setForceRender] = useState(0);
    const [showSuggestedVariations] = useLocalStorage<boolean>(
        ShowSuggestedVariations.key,
        ShowSuggestedVariations.default,
    );
    const [showInlineCommentsInPgn] = useLocalStorage<boolean>(
        ShowInlineCommentsInPgn.key,
        ShowInlineCommentsInPgn.default,
    );

    useEffect(() => {
        if (chess) {
            const observer = {
                types: [EventType.NewVariation, EventType.DeleteMove],
                handler: (event: Event) => {
                    if (event.previousMove && line.includes(event.previousMove)) {
                        setForceRender((v) => v + 1);
                    }
                },
            };

            chess.addObserver(observer);
            return () => chess.removeObserver(observer);
        }
    }, [chess, line, setForceRender]);

    const result: JSX.Element[] = [];

    for (let i = 0; i < line.length; i++) {
        const move = line[i];
        if (
            !forceShowSuggestedVariations &&
            !showSuggestedVariations &&
            isSuggestedVariation(move) &&
            !isVariationSuggestor(user?.username, move)
        ) {
            break;
        }

        if (i > 0 && move.variations.length > 0) {
            result.push(
                <Lines
                    key={`line-${i}`}
                    lines={[line.slice(i), ...move.variations]}
                    rootVariationsRendered
                    depth={depth + 1}
                    handleScroll={handleScroll}
                    expandParent={onExpand}
                    forceShowSuggestedVariations={forceShowSuggestedVariations}
                    showInlinePositionComments={showInlinePositionComments}
                    slotProps={slotProps}
                />,
            );
            break;
        }

        result.push(
            <Fragment key={`fragment-${i}`}>
                <Comments move={move} type={CommentType.Before} inline inlineComments={[]} />
                <MoveButton
                    inline
                    forceShowPly={i === 0}
                    move={move}
                    handleScroll={handleScroll}
                    slotProps={slotProps?.moveButton}
                />
                <Comments
                    move={move}
                    inline
                    inlineComments={
                        showInlinePositionComments && showInlineCommentsInPgn
                            ? getInlineCommentsForMove(game, chess, move)
                            : []
                    }
                />
            </Fragment>,
        );
        // The first move can itself have a forced continuation. It is already
        // rendered above, so only render its nested lines here.
        if (i === 0 && !suppressRootVariations && move.variations.length > 0) {
            result.push(
                <Lines
                    key='root-variations'
                    lines={move.variations}
                    depth={depth + 1}
                    handleScroll={handleScroll}
                    expandParent={onExpand}
                    forceShowSuggestedVariations={forceShowSuggestedVariations}
                    showInlinePositionComments={showInlinePositionComments}
                    slotProps={slotProps}
                />,
            );
        }
    }

    return (
        <Box
            sx={{
                display: 'block',
                pl: `${lineInset}px`,
                mt: 0.5,
                position: 'relative',
            }}
        >
            <Divider
                sx={{
                    borderWidth: `${borderWidth}px`,
                    width: `${lineInset}px`,
                    display: 'inline-block',
                    position: 'absolute',
                    left: 0,
                    top: scalePgnRem(0.65),
                }}
            />

            {result}
        </Box>
    );
};

const SCROLL_EXPANSION_INTO_VIEW_Y = 110;

/** Whether a variation group starts expanded in the PGN panel. */
export function defaultPgnVariationExpanded(params: {
    depth: number;
    forceExpansion: boolean;
    collapseDeepVariations?: boolean;
}): boolean {
    if (params.forceExpansion) {
        return true;
    }
    if (params.collapseDeepVariations) {
        return params.depth === 0;
    }
    return params.depth < 3 || params.depth % 2 === 0;
}

interface LinesProps {
    rootVariationsRendered?: boolean;
    lines: Move[][];
    depth?: number;
    handleScroll: (child: HTMLElement | null) => void;
    expandParent?: () => void;
    forceShowSuggestedVariations?: boolean;
    showInlinePositionComments?: boolean;
    slotProps?: {
        moveButton?: MoveButtonSlotProps;
    };
}

const Lines: React.FC<LinesProps> = ({
    rootVariationsRendered,
    lines,
    depth = 0,
    handleScroll,
    expandParent,
    forceShowSuggestedVariations,
    showInlinePositionComments = true,
    slotProps,
}) => {
    const { chess, slotProps: boardSlotProps } = useChess();
    const t = useTranslations('analysisBoard.pgnText');
    const collapseDeepVariations = Boolean(boardSlotProps?.pgnText?.collapseDeepVariations);

    const forceExpansion = useMemo(() => {
        const variation = chess?.currentMove()?.variation;
        for (const m of variation ?? []) {
            for (const line of lines) {
                if (m === line[0]) {
                    return true;
                }
            }
            if (m === chess?.currentMove()) {
                return false;
            }
        }
        return false;
    }, [chess, lines]);

    const [expanded, setExpanded] = useState(
        defaultPgnVariationExpanded({ depth, forceExpansion, collapseDeepVariations }),
    );
    const expandRef = useRef<HTMLHRElement>(null);

    useEffect(() => {
        if (collapseDeepVariations && forceExpansion) {
            setExpanded(true);
            expandParent?.();
        }
    }, [collapseDeepVariations, forceExpansion, expandParent]);

    useEffect(() => {
        if (chess) {
            const observer = {
                types: [EventType.NewVariation, EventType.LegalMove],
                handler: (event: Event) => {
                    for (const m of event.move?.variation ?? []) {
                        for (const line of lines) {
                            if (m === line[0]) {
                                setExpanded(true);
                                expandParent?.();
                                return;
                            }
                        }
                        if (m === event.move) {
                            // We found the move that triggered the event, and it comes before
                            // all of the lines, so we don't need to expand anything.
                            return;
                        }
                    }
                },
            };

            chess.addObserver(observer);
            return () => chess.removeObserver(observer);
        }
    }, [chess, lines, setExpanded, expandParent]);

    if (lines.length === 0) {
        return null;
    }

    const onCollapse = () => {
        setExpanded(false);
        if (
            expandRef.current &&
            expandRef.current.getBoundingClientRect().y < SCROLL_EXPANSION_INTO_VIEW_Y
        ) {
            handleScroll(expandRef.current);
        }
    };

    return (
        <Box
            ref={expandRef}
            sx={{
                display: 'block',
                position: 'relative',
                pl: depth > -1 ? `${2 * borderWidth}px` : 0,
            }}
        >
            <Stack
                direction='row'
                sx={{
                    alignItems: expanded ? undefined : 'center',
                }}
            >
                {expanded ? (
                    <Tooltip key='collapse' title={t('collapseVariations')} followCursor>
                        <Divider
                            component='div'
                            orientation='vertical'
                            onClick={onCollapse}
                            sx={{
                                position: 'absolute',
                                borderWidth: `${borderWidth}px`,
                                height: 1,
                                left: 0,
                                cursor: 'pointer',
                                ':hover': {
                                    borderColor: 'primary.main',
                                },
                            }}
                        />
                    </Tooltip>
                ) : (
                    <Tooltip key='expand' title={t('expandVariations')}>
                        <Box
                            onClick={() => setExpanded(true)}
                            sx={{
                                bgcolor: 'text.disabled',
                                borderRadius: '50%',
                                minWidth: '20px',
                                minHeight: '20px',
                                display: 'flex',
                                justifyContent: 'center',
                                alignItems: 'center',
                                mb: '2px',
                                cursor: 'pointer',
                                aspectRatio: '1',

                                ...(depth === 0
                                    ? {
                                          mt: '2px',
                                      }
                                    : {}),
                            }}
                        >
                            <Typography
                                variant='caption'
                                sx={{
                                    color: 'background.paper',
                                    mx: '2px',
                                    fontSize: scalePgnRem(0.75),
                                }}
                            >
                                +{lines.length}
                            </Typography>
                        </Box>
                    </Tooltip>
                )}
            </Stack>

            <Collapse in={expanded} unmountOnExit={true}>
                {lines.map((l, idx) => (
                    <Line
                        key={idx}
                        suppressRootVariations={idx === 0 && rootVariationsRendered}
                        line={l}
                        depth={depth}
                        handleScroll={handleScroll}
                        onExpand={() => {
                            setExpanded(true);
                            expandParent?.();
                        }}
                        forceShowSuggestedVariations={forceShowSuggestedVariations}
                        showInlinePositionComments={showInlinePositionComments}
                        slotProps={slotProps}
                    />
                ))}
            </Collapse>
        </Box>
    );
};

export default Lines;
