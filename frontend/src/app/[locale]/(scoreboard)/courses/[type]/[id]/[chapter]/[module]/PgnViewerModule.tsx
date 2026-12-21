import { DefaultUnderboardTab } from '@/board/pgn/boardTools/underboard/underboardTabs';
import PgnBoard from '@/board/pgn/PgnBoard';
import { Box } from '@mui/material';
import { useState } from 'react';
import { ModuleProps } from './Module';

const PgnViewerModule: React.FC<ModuleProps> = ({ module }) => {
    const [pgnWithMoves, setPgnWithMoves] = useState<string>();
    const pgn = module.pgns?.[0];
    if (pgn === undefined) {
        return null;
    }

    // Don't reveal database moves for a study position without a recorded line.
    const showExplorer = pgnWithMoves === pgn;
    const tabs = [DefaultUnderboardTab.Share, DefaultUnderboardTab.Settings];
    if (showExplorer) {
        tabs.unshift(DefaultUnderboardTab.Explorer);
    }

    return (
        <Box sx={{ py: 4 }}>
            <PgnBoard
                key={pgn}
                pgn={pgn}
                onInitialize={(_, chess) => setPgnWithMoves(chess.firstMove() ? pgn : undefined)}
                showPlayerHeaders={false}
                startOrientation={module.boardOrientation}
                underboardTabs={tabs}
                disableNullMoves={false}
                initialUnderboardTab={
                    showExplorer ? DefaultUnderboardTab.Explorer : DefaultUnderboardTab.Settings
                }
            />
        </Box>
    );
};

export default PgnViewerModule;
