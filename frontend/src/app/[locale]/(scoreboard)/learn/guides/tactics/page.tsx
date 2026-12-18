import { TacticsGuide } from '@/components/guides/TacticsGuide';
import { Link } from '@/components/navigation/Link';
import { Box, Container, Typography } from '@mui/material';
import { Metadata } from 'next';
import { useTranslations } from 'next-intl';

export const metadata: Metadata = {
    title: 'Guide to Tactics | ChessDojo',
    description:
        'How the ChessDojo trains tactics: what to solve at your level, and how to solve so the patterns stick.',
};

/** The Guide to Tactics on its own, for the link in the /tactics guide email. */
export default function Page() {
    const t = useTranslations('learn.guides');
    return (
        <Container maxWidth='md' sx={{ py: 4 }}>
            <Typography variant='h4'>{t('tactics.title')}</Typography>
            <Box sx={{ mt: 3 }}>
                <TacticsGuide />
            </Box>
            <Typography sx={{ mt: 4 }}>
                Want to know where you stand? <Link href='/tactics'>Get your tactics rating</Link>.
            </Typography>
        </Container>
    );
}
