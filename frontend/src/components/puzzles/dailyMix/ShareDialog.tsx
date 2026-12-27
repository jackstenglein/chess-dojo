import {
    DailyMixScorecard,
    DailyMixSet,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/dailyMix';
import { ContentCopy, Download, IosShare } from '@mui/icons-material';
import {
    Box,
    Button,
    CircularProgress,
    Dialog,
    DialogActions,
    DialogContent,
    DialogTitle,
    useTheme,
} from '@mui/material';
import { useEffect, useState } from 'react';
import { shareText } from './dailyMixText';
import { drawShareCard } from './shareCard';

/** Shows a member's result as a picture to share, save or copy as text. */
export function ShareDialog({
    set: { date, level },
    result,
    onClose,
}: {
    set: Pick<DailyMixSet, 'date' | 'level'>;
    result: DailyMixScorecard;
    onClose: () => void;
}) {
    const font = useTheme().typography.fontFamily ?? 'sans-serif';
    const [card, setCard] = useState<{ file: File; src: string }>();
    const [copied, setCopied] = useState(false);
    const url = `${window.location.host}/daily-mix`;
    const text = shareText(result, date, level, `https://${url}`);

    useEffect(() => {
        let src: string | undefined;
        let closed = false;
        drawShareCard(result, date, level, url, font)
            .then((blob) => {
                if (closed) return;
                src = URL.createObjectURL(blob);
                const name = `dojo-daily-mix-${date}-${level}.png`;
                setCard({ file: new File([blob], name, { type: 'image/png' }), src });
            })
            .catch(() => undefined); // The text can still be copied.
        return () => {
            closed = true;
            if (src) URL.revokeObjectURL(src);
        };
    }, [result, date, level, url, font]);

    // The share sheet is on phones and some computers, and not every one takes pictures.
    const canShare = card && navigator.canShare?.({ files: [card.file] });
    const share = () => {
        // Closing the share sheet without sharing also ends up here.
        void navigator.share({ files: card ? [card.file] : [], text }).catch(() => undefined);
    };
    const copy = async () => {
        await navigator.clipboard.writeText(text);
        setCopied(true);
    };

    return (
        <Dialog open onClose={onClose} maxWidth='xs' fullWidth>
            <DialogTitle>Share</DialogTitle>
            <DialogContent>
                <Box
                    sx={{
                        width: 1,
                        aspectRatio: 1,
                        display: 'grid',
                        placeItems: 'center',
                        borderRadius: 2,
                        overflow: 'hidden',
                    }}
                >
                    {card ? (
                        <Box
                            component='img'
                            src={card.src}
                            alt={text}
                            sx={{ width: 1, display: 'block' }}
                        />
                    ) : (
                        <CircularProgress />
                    )}
                </Box>
            </DialogContent>
            <DialogActions sx={{ flexWrap: 'wrap', px: 3, pb: 2 }}>
                <Button startIcon={<ContentCopy />} onClick={() => void copy()}>
                    {copied ? 'Copied' : 'Copy text'}
                </Button>
                <Button
                    startIcon={<Download />}
                    component='a'
                    href={card?.src}
                    download={card?.file.name}
                    disabled={!card}
                >
                    Save image
                </Button>
                {canShare && (
                    <Button variant='contained' startIcon={<IosShare />} onClick={share}>
                        Share
                    </Button>
                )}
            </DialogActions>
        </Dialog>
    );
}
