import { Link } from '@/components/navigation/Link';
import { User } from '@/database/user';
import AppleIcon from '@mui/icons-material/Apple';
import EmailIcon from '@mui/icons-material/Email';
import GoogleIcon from '@mui/icons-material/Google';
import { Box, Chip, Stack, Typography } from '@mui/material';
import { useTranslations } from 'next-intl';

export type SignInProvider = 'google' | 'apple' | 'email';

export interface SignInDetails {
    provider: SignInProvider;
    email?: string;
}

interface CognitoIdentity {
    providerName?: string;
}

/**
 * Derives the account's primary sign-in provider and email from the Cognito ID token
 * payload already attached to `user.cognitoUser`.
 */
export function getSignInDetails(user: User): SignInDetails {
    const payload = user.cognitoUser?.tokens?.idToken?.payload;
    const email = typeof payload?.email === 'string' && payload.email ? payload.email : undefined;

    const rawIdentities = payload?.identities;
    const identities = Array.isArray(rawIdentities) ? (rawIdentities as CognitoIdentity[]) : [];
    const providerNames = identities
        .map((id) => id.providerName?.toLowerCase() ?? '')
        .filter(Boolean);

    if (
        providerNames.some((name) => name.includes('google')) ||
        user.username.toLowerCase().startsWith('google_')
    ) {
        return { provider: 'google', email };
    }

    if (
        providerNames.some((name) => name.includes('apple')) ||
        user.username.toLowerCase().startsWith('signinwithapple_')
    ) {
        return { provider: 'apple', email };
    }

    return { provider: 'email', email };
}

interface AccountSignInInfoProps {
    /** The signed-in user whose sign-in method is displayed. */
    user: User;
}

export function AccountSignInInfo({ user }: AccountSignInInfoProps) {
    const t = useTranslations('profile.personalInfo');
    const { provider, email } = getSignInDetails(user);

    const providerMeta = {
        google: {
            label: t('signedInWithGoogle'),
            displayName: 'Google',
            icon: <GoogleIcon fontSize='small' />,
        },
        apple: {
            label: t('signedInWithApple'),
            displayName: 'Apple',
            icon: <AppleIcon fontSize='small' />,
        },
        email: {
            label: t('signedInWithEmail'),
            displayName: 'Email & Password',
            icon: <EmailIcon fontSize='small' />,
        },
    }[provider];

    return (
        <Box
            data-testid='account-sign-in-info'
            sx={{
                p: 2,
                border: 1,
                borderColor: 'divider',
                borderRadius: 1,
            }}
        >
            <Stack spacing={0.75}>
                <Typography variant='subtitle2' color='text.secondary'>
                    {t('signInTitle')}
                </Typography>
                <Stack
                    direction='row'
                    spacing={1.5}
                    sx={{
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        rowGap: 1,
                    }}
                >
                    <Chip
                        icon={providerMeta.icon}
                        label={providerMeta.label}
                        variant='outlined'
                        size='small'
                    />
                    {email && (
                        <Typography variant='body2' sx={{ wordBreak: 'break-word' }}>
                            {email}
                        </Typography>
                    )}
                </Stack>
                {provider === 'email' ? (
                    <Typography variant='caption' color='text.secondary'>
                        <Link href='/forgot-password'>{t('resetPassword')}</Link>
                    </Typography>
                ) : (
                    <Typography variant='caption' color='text.secondary'>
                        {t('managedByProvider', { provider: providerMeta.displayName })}
                    </Typography>
                )}
            </Stack>
        </Box>
    );
}
