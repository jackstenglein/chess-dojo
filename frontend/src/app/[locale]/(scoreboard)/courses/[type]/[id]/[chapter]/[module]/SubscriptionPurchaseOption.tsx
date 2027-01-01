'use client';

import { Request } from '@/api/Request';
import { onSubscribeFunc, priceDataByCurrency } from '@/upsell/PriceMatrix';
import { getCurrency } from '@/upsell/locales';
import { CourseIncludedTier } from '@jackstenglein/chess-dojo-common/src/courses/access';
import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';
import CheckCircleIcon from '@mui/icons-material/CheckCircle';
import { Button, Card, CardContent, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';
import { useSyncExternalStore } from 'react';
import { tierBenefitKeys, tierNameKey } from './subscriptionPurchase';

interface SubscriptionPurchaseOptionProps {
    tier: CourseIncludedTier;
    interval: 'month' | 'year';
    preview?: boolean;
    request?: Request;
    selectedTier?: SubscriptionTier;
    onSubscribe: onSubscribeFunc;
}

const SubscriptionPurchaseOption: React.FC<SubscriptionPurchaseOptionProps> = ({
    tier,
    interval,
    preview,
    request,
    selectedTier,
    onSubscribe,
}) => {
    const t = useTranslations('courses.subscriptionPurchase');
    const tPrice = useTranslations('upsell.priceMatrix');
    const currency = useSyncExternalStore(
        () => () => null,
        () => getCurrency(navigator.languages[0]),
        () => 'USD',
    );
    const priceData = priceDataByCurrency[currency || 'USD'] || priceDataByCurrency.USD;
    const monthlyPrice = priceData[tier][interval];
    const fullMonthlyPrice = interval === 'year' ? priceData[tier].month : undefined;
    const loading = !!request?.isLoading() && selectedTier === tier;
    const disabled = preview || (!!request?.isLoading() && selectedTier !== tier);

    const onClick = () => {
        if (preview) {
            return;
        }
        onSubscribe(tier, interval, {
            currency,
            value: monthlyPrice,
        });
    };

    return (
        <Card
            variant='outlined'
            sx={{
                overflow: 'hidden',
                transition: 'box-shadow 0.2s ease, border-color 0.2s ease',
                '&:hover': { boxShadow: 2 },
            }}
        >
            <CardContent>
                <Stack spacing={2.5} sx={{ alignItems: 'center' }}>
                    <Stack spacing={1} sx={{ alignItems: 'center' }}>
                        <Typography
                            variant='subtitle1'
                            sx={{ fontWeight: 'bold', color: 'text.secondary' }}
                        >
                            {tPrice(tierNameKey(tier))}
                        </Typography>
                        <Stack direction='row' spacing={1} sx={{ alignItems: 'baseline' }}>
                            {fullMonthlyPrice !== undefined && (
                                <Typography
                                    variant='h6'
                                    sx={{
                                        color: 'text.secondary',
                                        textDecoration: 'line-through',
                                    }}
                                >
                                    {priceData.symbol}
                                    {fullMonthlyPrice}
                                </Typography>
                            )}
                            <Typography variant='h6'>
                                {priceData.symbol}
                                {monthlyPrice}
                            </Typography>
                            <Typography sx={{ color: 'text.secondary' }}>
                                /{' '}
                                {interval === 'year'
                                    ? tPrice('intervalMonthWithAsterisk')
                                    : tPrice('intervalMonth')}
                            </Typography>
                        </Stack>
                    </Stack>

                    <Stack spacing={1} sx={{ width: 1 }}>
                        <Benefit text={t('accessThisCourseAndOthers')} />
                        {tierBenefitKeys(tier).map((key) => (
                            <Benefit key={key} text={tPrice(key)} />
                        ))}
                    </Stack>

                    <Typography
                        variant='body2'
                        sx={{ color: 'text.secondary', textAlign: 'center' }}
                    >
                        {t('subscribedAccessOnly')}
                    </Typography>

                    <Button
                        variant='contained'
                        onClick={onClick}
                        loading={loading}
                        disabled={disabled}
                        color='subscribe'
                        fullWidth
                    >
                        {t('subscribe')}
                    </Button>
                </Stack>
            </CardContent>
        </Card>
    );
};

function Benefit({ text }: { text: string }) {
    return (
        <Stack direction='row' spacing={1} sx={{ alignItems: 'flex-start' }}>
            <CheckCircleIcon color='success' fontSize='small' sx={{ mt: 0.35 }} />
            <Typography>{text}</Typography>
        </Stack>
    );
}

export default SubscriptionPurchaseOption;
