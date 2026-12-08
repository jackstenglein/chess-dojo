import { ANCHORS, JOIN_CTA, PAGE_PATH } from './content/shared';

/**
 * The shared unauthenticated menu's sign-up button. On /sensei-review it sells the page's plan
 * and points at the page's pricing; everywhere else it stays the normal sign-up.
 */
export function signupCta(pathname: string, signUpLabel: string) {
    return pathname === PAGE_PATH
        ? { label: JOIN_CTA, href: `#${ANCHORS.pricing}` }
        : { label: signUpLabel, href: '/signup' };
}
