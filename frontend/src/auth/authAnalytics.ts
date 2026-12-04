const PENDING_PROVIDER_KEY = 'auth.pendingProvider';

/** A social account created during the redirect home is still this new. */
const NEW_ACCOUNT_MS = 2 * 60 * 1000;

export type SocialProvider = 'Google' | 'Apple';
export type SignupMethod = 'email' | 'google' | 'apple';

export function rememberSocialProvider(provider: SocialProvider) {
    try {
        sessionStorage.setItem(PENDING_PROVIDER_KEY, provider);
    } catch {
        // Private windows can block storage. The redirect still works.
    }
}

/** Reads and clears the provider saved before the OAuth redirect. */
export function takeSocialProvider(): SocialProvider | undefined {
    try {
        const value = sessionStorage.getItem(PENDING_PROVIDER_KEY);
        sessionStorage.removeItem(PENDING_PROVIDER_KEY);
        if (value === 'Google' || value === 'Apple') {
            return value;
        }
    } catch {
        // Treat a blocked store as no pending social sign-in.
    }
    return undefined;
}

export function signupMethodFor(provider: SocialProvider): SignupMethod {
    return provider === 'Apple' ? 'apple' : 'google';
}

/** True when the Dojo profile was created during this sign-in, not on an earlier visit. */
export function isNewAccount(createdAt: string | undefined, now = Date.now()): boolean {
    if (!createdAt) {
        return false;
    }
    const created = Date.parse(createdAt);
    if (Number.isNaN(created)) {
        return false;
    }
    const age = now - created;
    return age < NEW_ACCOUNT_MS && age > -60_000;
}
