import { SubscriptionTier } from '@jackstenglein/chess-dojo-common/src/database/user';

/** Names used by the /class funnel. They match the plan cards. */
export function subscriptionPlanName(tier: string): string {
    switch (tier) {
        case SubscriptionTier.Basic:
            return 'Core';
        case SubscriptionTier.Lecture:
            return 'Workshops';
        case SubscriptionTier.GameReview:
            return 'Game & Profile Review';
        default:
            return tier;
    }
}

export function subscriptionPlanItem(
    tier: string,
    interval: 'month' | 'year',
    price: number,
    itemId?: string,
) {
    return {
        ...(itemId ? { item_id: itemId } : {}),
        item_name: subscriptionPlanName(tier),
        item_variant: interval,
        price,
        quantity: 1,
    };
}
