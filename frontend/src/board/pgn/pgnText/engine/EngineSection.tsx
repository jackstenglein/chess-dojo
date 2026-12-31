import { normalizeChessDBScore } from '@/api/chessdbService';
import { useChess } from '@/board/pgn/PgnBoard';
import {
    CLOUD_EVAL_ENABLED,
    ENGINE_LINE_COUNT,
    ENGINE_NAME,
    ENGINE_SHOW_EVAL,
    engines,
    LineEval,
    PERSIST_ENGINE_LINES,
} from '@/stockfish/engine/engine';
import { useChessDB } from '@/stockfish/hooks/useChessDb';
import { useEval } from '@/stockfish/hooks/useEval';
import Icon from '@/style/Icon';
import { Color } from '@jackstenglein/chess';
import { Cloud } from '@mui/icons-material';
import { Box, Paper, Stack, Switch, Tooltip, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useContext, useState } from 'react';
import { useLocalStorage } from 'usehooks-ts';
import { EngineControlContext } from './EngineControl';
import { EvaluationSection } from './EvaluationSection';
import { formatLineEval } from './LineEval';
import Settings from './Settings';

export default function EngineSection({
    onToggle,
}: {
    /** Callback invoked when the engine is toggled on or off. */
    onToggle?: (enabled: boolean) => void;
}) {
    const t = useTranslations('analysisBoard.engine');
    const [engineName] = useLocalStorage(ENGINE_NAME.Key, ENGINE_NAME.Default);
    let engineInfo = engines.find((e) => e.name === engineName);
    if (!engineInfo) {
        engineInfo = engines[0];
    }

    const [linesNumber] = useLocalStorage(ENGINE_LINE_COUNT.Key, ENGINE_LINE_COUNT.Default);
    const [showEval] = useLocalStorage(ENGINE_SHOW_EVAL.Key, ENGINE_SHOW_EVAL.Default);
    const [persistEngineLines] = useLocalStorage<boolean>(
        PERSIST_ENGINE_LINES.Key,
        PERSIST_ENGINE_LINES.Default,
    );

    const control = useContext(EngineControlContext);
    const [ownEnabled, setOwnEnabled] = useState(false);
    const enabled = control?.enabled ?? ownEnabled;
    const setEnabled = control?.setEnabled ?? setOwnEnabled;
    const [cloudEvalEnabled] = useLocalStorage(CLOUD_EVAL_ENABLED.Key, CLOUD_EVAL_ENABLED.Default);
    const evaluation = useEval(enabled, engineInfo.name);

    const { chess } = useChess();
    const isGameOver = chess?.isGameOver();

    const { pv: chessDbPv, pvLoading: chessDbLoading } = useChessDB({
        enableMoves: false,
        enablePv: enabled && cloudEvalEnabled,
    });
    const chessDbDepth = chessDbPv?.depth ?? 0;

    const engineLines = evaluation?.lines?.length
        ? evaluation.lines
        : (Array.from({ length: Math.max(1, linesNumber) }).map((_, i) => ({
              fen: '',
              pv: [],
              depth: 0,
              multiPv: i + 1,
          })) as LineEval[]);
    const isMate = engineLines.some((line) => line.mate);

    const showCloudEval =
        chessDbDepth > engineLines[0].depth && chessDbPv && cloudEvalEnabled && !isMate;
    const showCloudDepth = cloudEvalEnabled && chessDbDepth && !isMate;

    const resultPercentages = engineLines[0]?.resultPercentages;

    const shouldShowEvaluationSection = persistEngineLines
        ? engineLines.length > 0 && engineLines[0].pv.length > 0 && !isGameOver
        : enabled && !isGameOver;

    if (control && !enabled) {
        return null;
    }

    return (
        <Paper
            elevation={6}
            sx={{
                borderBottomLeftRadius: 0,
                borderBottomRightRadius: 0,
                borderBottom: '1px solid',
                borderBottomColor: 'divider',
            }}
        >
            <Stack sx={{ p: 1, containerType: 'inline-size' }}>
                <Stack
                    direction='row'
                    sx={{
                        alignItems: 'center',
                    }}
                >
                    <Tooltip title={t('toggleEngineTooltip')} disableInteractive>
                        <Switch
                            checked={enabled}
                            onChange={(e) => {
                                onToggle?.(!enabled);
                                setEnabled(!enabled);
                                e.currentTarget.blur();
                            }}
                            sx={{ mr: 1 }}
                        />
                    </Tooltip>

                    {enabled && !isGameOver && showEval && (
                        <Stack
                            sx={{
                                alignItems: 'center',
                                mr: 2,
                            }}
                        >
                            <Typography variant='h5'>
                                {showCloudEval
                                    ? formatLineEval({
                                          cp: normalizeChessDBScore(
                                              chessDbPv?.score,
                                              chess?.turn() || Color.white,
                                          ),
                                      })
                                    : formatLineEval(engineLines[0])}
                            </Typography>
                            <Tooltip title={t('wdlTooltip')} disableInteractive>
                                <Typography variant='caption' sx={{ whiteSpace: 'nowrap' }}>
                                    {resultPercentages?.win ?? '?'} /{' '}
                                    {resultPercentages?.draw ?? '?'} /{' '}
                                    {resultPercentages?.loss ?? '?'}
                                </Typography>
                            </Tooltip>
                        </Stack>
                    )}
                    <Stack sx={{ flexGrow: 1, lineHeight: '1.2', color: 'text.secondary' }}>
                        <Stack
                            direction='row'
                            sx={{
                                alignItems: 'center',
                            }}
                        >
                            <Typography variant='caption' sx={{ display: { '@288': 'none' } }}>
                                {engineInfo.extraShortName}
                            </Typography>
                            <Typography
                                variant='caption'
                                sx={{ display: { '@': 'none', '@288': 'initial' } }}
                            >
                                {engineInfo.shortName}
                            </Typography>

                            <Tooltip
                                title={t(`engineTechDescription_${engineInfo.name}`)}
                                disableInteractive
                            >
                                <Typography
                                    color='dojoOrange'
                                    variant='caption'
                                    sx={{ display: { '@': 'none', '@351': 'initial' } }}
                                >
                                    <Icon
                                        name={engineInfo.name}
                                        sx={{
                                            verticalAlign: 'middle',
                                            ml: 0.75,
                                            mr: 0.5,
                                            fontSize: 15,
                                        }}
                                    />
                                    {engineInfo.tech}
                                </Typography>
                            </Tooltip>
                        </Stack>

                        {(function engineDescription() {
                            if (!enabled) {
                                return (
                                    <Typography variant='caption'>{t('engineLocation')}</Typography>
                                );
                            }
                            if (isGameOver) {
                                return <Typography variant='caption'>{t('gameOver')}</Typography>;
                            }

                            return (
                                <Stack direction={showCloudEval ? 'column-reverse' : 'column'}>
                                    <Box
                                        sx={{
                                            display: 'flex',
                                            flexDirection: { '@': 'column', '@319': 'row' },
                                        }}
                                    >
                                        <Tooltip
                                            title={
                                                <span translate='no' className='notranslate'>
                                                    {t('localDepthTooltip', {
                                                        depth: engineLines[0].depth,
                                                    })}
                                                </span>
                                            }
                                        >
                                            <Typography variant='caption'>
                                                <span translate='no' className='notranslate'>
                                                    {t('depthDisplay', {
                                                        depth: engineLines[0].depth,
                                                    })}
                                                </span>
                                            </Typography>
                                        </Tooltip>
                                        <Typography
                                            variant='caption'
                                            sx={{
                                                whiteSpace: 'pre',
                                                display: { '@': 'none', '@319': 'initial' },
                                            }}
                                        >
                                            {' • '}
                                        </Typography>
                                        <NodesPerSecond nps={engineLines[0].nps} t={t} />
                                    </Box>

                                    {showCloudDepth && (
                                        <Tooltip
                                            title={
                                                <span translate='no' className='notranslate'>
                                                    {t('cloudDepthTooltip', {
                                                        depth: chessDbDepth,
                                                    })}
                                                </span>
                                            }
                                            disableInteractive
                                        >
                                            <Stack
                                                direction='row'
                                                spacing={1}
                                                sx={{
                                                    alignItems: 'center',
                                                }}
                                            >
                                                <Cloud
                                                    sx={{
                                                        verticalAlign: 'middle',
                                                        ml: 1,
                                                        mr: 0.5,
                                                        fontSize: 15,
                                                    }}
                                                    color='primary'
                                                />
                                                <Typography
                                                    variant='caption'
                                                    sx={{ color: 'text.secondary' }}
                                                >
                                                    <span translate='no' className='notranslate'>
                                                        {t('depthDisplay', { depth: chessDbDepth })}
                                                    </span>
                                                </Typography>
                                            </Stack>
                                        </Tooltip>
                                    )}
                                </Stack>
                            );
                        })()}
                    </Stack>

                    <Settings />
                </Stack>

                {shouldShowEvaluationSection && (
                    <Stack>
                        <EvaluationSection
                            engineInfo={engineInfo}
                            allLines={engineLines}
                            maxLines={linesNumber}
                            chessDbpv={chessDbPv}
                            chessDbLoading={chessDbLoading}
                            enabled={enabled}
                        />
                    </Stack>
                )}
            </Stack>
        </Paper>
    );
}

function NodesPerSecond({
    nps,
    t,
}: {
    nps?: number;
    t: ReturnType<typeof useTranslations<'analysisBoard.engine'>>;
}) {
    if (!nps) return null;

    let text = '';
    if (nps > 1_000_000) {
        text = `${Math.round(nps / 100_000) / 10} Mn/s`;
    } else {
        text = `${Math.round(nps / 100) / 10} Kn/s`;
    }

    return (
        <Tooltip title={t('npsTooltip')} disableInteractive>
            <Typography variant='caption'>{text}</Typography>
        </Tooltip>
    );
}
