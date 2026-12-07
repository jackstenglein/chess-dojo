import { JOIN_CTA, JOIN_ELEMENT_ID, PAGE_PATH } from './content';

/**
 * The shared unauthenticated menu's sign-up button. On /sensei-review it sells the page's plan
 * and points at the page's join button; everywhere else it stays the normal sign-up.
 */
export function signupCta(pathname: string, signUpLabel: string) {
    return pathname === PAGE_PATH
        ? { label: JOIN_CTA, href: `#${JOIN_ELEMENT_ID}` }
        : { label: signUpLabel, href: '/signup' };
}
