'use client';

import { Typography } from '@mui/material';
import { useTranslations } from 'next-intl';

/**
 * The Dojo's Guide to Tactics. Shown on /learn/guides, and unlocked by email on the
 * /tactics landing page.
 */
export function TacticsGuide() {
    const t = useTranslations('learn.guides');
    return (
        <>
            <Typography>{t('tactics.intro')}</Typography>
            <Typography sx={{ mt: 2 }}>{t('tactics.websitesIntro')}</Typography>
            <ul>
                <li>{t('tactics.website1')}</li>
                <li>{t('tactics.website2')}</li>
                <li>{t('tactics.website3')}</li>
                <li>{t('tactics.website4')}</li>
                <li>{t('tactics.website5')}</li>
                <li>{t('tactics.website6')}</li>
                <li>{t('tactics.website7')}</li>
                <li>{t('tactics.website8')}</li>
                {t('tactics.ctArtSuffix')}
                <li>{t('tactics.website9')}</li>
                <li>{t('tactics.website10')}</li>
            </ul>
            <Typography sx={{ mt: 3 }}>{t('tactics.tipsTitle')}</Typography>
            <ol>
                <li>{t('tactics.tip1')}</li>
                <li>{t('tactics.tip2')}</li>
                <li>{t('tactics.tip3')}</li>
                <li>{t('tactics.tip4')}</li>
            </ol>

            <Typography sx={{ mt: 3 }}>{t('tactics.rushIntro')}</Typography>
            <ul>
                <li>{t('tactics.rush1')}</li>
                <li>{t('tactics.rush2')}</li>
                <li>{t('tactics.rush3')}</li>
                <li>{t('tactics.rush4')}</li>
                <li>{t('tactics.rush5')}</li>
                <li>{t('tactics.rush6')}</li>
            </ul>
            <Typography sx={{ mt: 3 }}>{t('tactics.faqTitle')}</Typography>
            <ul>
                <li>{t('tactics.faq1')}</li>
                <li>{t('tactics.faq2')}</li>
                <li>{t('tactics.faq3')}</li>
                <li>{t('tactics.faq4')}</li>
                <li>{t('tactics.faq5')}</li>
            </ul>
        </>
    );
}
