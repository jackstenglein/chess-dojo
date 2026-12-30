import { usePathname } from '@/i18n/navigation';

/** Pages that show visitors no banners, so that nothing comes before what they came for. */
const NO_VISITOR_BANNERS = ['/daily'];

/** Returns true on the pages that show visitors no banners. */
export function useIsBannerFreePage(): boolean {
    return NO_VISITOR_BANNERS.includes(usePathname());
}
