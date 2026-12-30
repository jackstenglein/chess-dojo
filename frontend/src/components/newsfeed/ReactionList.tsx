import { useApi } from '@/api/Api';
import { RequestSnackbar, useRequest } from '@/api/Request';
import { useAuth } from '@/auth/Auth';
import { Reaction, TimelineEntry } from '@/database/timeline';
import { User } from '@/database/user';
import { REACTION_TYPES } from '@jackstenglein/chess-dojo-common/src/reactions/reactions';
import AddReactionIcon from '@mui/icons-material/AddReaction';
import { Button, IconButton, Menu, Stack, Tooltip, Typography, useTheme } from '@mui/material';
import { useTranslations } from 'next-intl';
import { CSSProperties, useMemo, useState } from 'react';

const ReactionTypesToImage = {
    ':LetsGo:':
        'https://cdn.discordapp.com/emojis/1024465432763191447.webp?size=96&quality=lossless',
    ':JessePOG1:':
        'https://cdn.discordapp.com/emojis/998387680826097735.webp?size=96&quality=lossless',
    ':DojoHeart:':
        'https://cdn.discordapp.com/emojis/998387887966007326.webp?size=96&quality=lossless',
    ':WhiteLogoText:':
        'https://cdn.discordapp.com/emojis/1113470918006689863.webp?size=64&quality=lossless',
    ':DoubleExclam:':
        'https://cdn.discordapp.com/emojis/1010005248540168243.webp?size=240&quality=lossless',
    ':Exclam:':
        'https://cdn.discordapp.com/emojis/1010005249450328065.webp?size=240&quality=lossless',
    ':SlowDown:':
        'https://cdn.discordapp.com/emojis/998387885667524689.webp?size=240&quality=lossless',
    ':LevelUp:':
        'https://cdn.discordapp.com/emojis/986602661535170610.webp?size=240&quality=lossless',
    ':YodaKraai:':
        'https://cdn.discordapp.com/emojis/1105292629329055845.webp?size=96&quality=lossless',
    ':Mate:': 'https://cdn.discordapp.com/emojis/1014865134054809651.webp?size=96&quality=lossless',
};

function isReactor(
    user: User | undefined,
    reactions: Record<string, Reaction> | null,
    type: string,
): boolean {
    if (!user || !reactions) {
        return false;
    }
    if (!reactions[user.username]) {
        return false;
    }
    return reactions[user.username].types?.includes(type) || false;
}

function getNewTypes(
    user: User,
    reactions: Record<string, Reaction> | null,
    type: string,
): string[] {
    if (!reactions) {
        return [type];
    }
    if (!reactions[user.username]) {
        return [type];
    }

    const types = reactions[user.username].types?.filter((t) => t !== type) || [];
    if (types.length === (reactions[user.username].types?.length || 0)) {
        return types.concat(type);
    }
    return types;
}

const ReactionEmoji: React.FC<{ type: string; icon?: boolean; small?: boolean }> = ({
    type,
    icon,
    small,
}) => {
    const theme = useTheme();

    switch (type) {
        case ':LetsGo:':
        case ':JessePOG1:':
        case ':DojoHeart:':
        case ':WhiteLogoText:':
        case ':DoubleExclam:':
        case ':Exclam:':
        case ':SlowDown:':
        case ':LevelUp:':
        case ':YodaKraai:':
        case ':Mate:': {
            const styles: CSSProperties = {
                objectFit: 'contain',
            };

            if (theme.palette.mode === 'light' && type === ':WhiteLogoText:') {
                styles.filter = 'invert(1)';
            }

            return (
                <img
                    alt={type}
                    width={icon ? '100%' : small ? '18px' : '20.1833px'}
                    height={icon ? '100%' : small ? '18px' : '30px'}
                    style={styles}
                    src={ReactionTypesToImage[type]}
                    crossOrigin='anonymous'
                />
            );
        }
    }

    if (icon) return <>{type}</>;

    return (
        <Typography
            component='span'
            sx={{
                fontSize: small ? '1rem' : '1.25rem',
                lineHeight: 1,
            }}
        >
            {type}
        </Typography>
    );
};

interface ReactionListProps {
    owner: string;
    id: string;
    reactions: Record<string, Reaction> | null;
    onEdit: (entry: TimelineEntry) => void;
}

const ReactionList: React.FC<ReactionListProps> = ({ owner, id, reactions, onEdit }) => {
    const { user } = useAuth();
    const api = useApi();
    const request = useRequest();

    const reactionMap = useMemo(() => {
        const reactionMap: Record<string, string[]> = {};
        for (const reaction of Object.values(reactions || {})) {
            for (const type of reaction.types || []) {
                if (reactionMap[type]) {
                    reactionMap[type].push(reaction.displayName);
                } else {
                    reactionMap[type] = [reaction.displayName];
                }
            }
        }
        return reactionMap;
    }, [reactions]);

    const onReact = (type: string) => {
        if (!user) {
            return;
        }

        const types = getNewTypes(user, reactions, type);
        request.onStart();
        api.setNewsfeedReaction(owner, id, types)
            .then((resp) => {
                onEdit(resp.data);
                request.onSuccess();
            })
            .catch((err) => {
                request.onFailure(err);
            });
    };

    return (
        <>
            <RequestSnackbar request={request} />
            <ReactionButtons
                reactionMap={reactionMap}
                isMine={(type) => isReactor(user, reactions, type)}
                onReact={onReact}
            />
        </>
    );
};

interface ReactionButtonsProps {
    /** The display names of the people who reacted, by type. */
    reactionMap: Record<string, string[]>;
    /** Returns true if the user has reacted with the type. */
    isMine: (type: string) => boolean;
    /** Called to add or remove the user's reaction. If missing, reactions can only be seen. */
    onReact?: (type: string) => void;
}

/** The reactions to something, and a button to add one. */
export function ReactionButtons({ reactionMap, isMine, onReact }: ReactionButtonsProps) {
    const t = useTranslations('newsfeed');
    const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
    const open = Boolean(anchorEl);

    const handleClick = (event: React.MouseEvent<HTMLButtonElement>) => {
        setAnchorEl(event.currentTarget);
    };
    const handleClose = () => {
        setAnchorEl(null);
    };

    return (
        <>
            {onReact && (
                <Tooltip title={t('addReaction')}>
                    <IconButton color='primary' size='small' onClick={handleClick}>
                        <AddReactionIcon fontSize='small' />
                    </IconButton>
                </Tooltip>
            )}

            {Object.entries(reactionMap).map(([type, reactors]) => {
                const mine = isMine(type);
                return (
                    <Tooltip key={type} title={t('reactedBy', { names: reactors.join(', ') })}>
                        <Button
                            variant='outlined'
                            size='small'
                            aria-pressed={mine}
                            onClick={() => onReact?.(type)}
                            sx={(theme) => ({
                                minWidth: 0,
                                height: 28,
                                px: 1,
                                gap: 0.5,
                                borderRadius: 14,
                                color: 'text.primary',
                                borderColor: mine ? 'primary.main' : 'divider',
                                backgroundColor: mine
                                    ? `color-mix(in srgb, ${theme.palette.primary.main} 16%, transparent)`
                                    : 'transparent',
                                '&:hover': {
                                    borderColor: mine ? 'primary.main' : 'text.secondary',
                                },
                            })}
                        >
                            <ReactionEmoji type={type} small />
                            <Typography
                                component='span'
                                sx={{
                                    fontSize: '0.8rem',
                                    fontWeight: 600,
                                    fontVariantNumeric: 'tabular-nums',
                                    color: mine ? 'primary.main' : 'text.secondary',
                                }}
                            >
                                {reactors.length}
                            </Typography>
                        </Button>
                    </Tooltip>
                );
            })}

            <Menu anchorEl={anchorEl} open={open} onClose={handleClose}>
                <Stack
                    direction='row'
                    sx={{
                        px: 1,
                        columnGap: 0.5,
                        flexWrap: 'wrap',
                        maxWidth: 'calc(6 * 2.96875rem)',
                    }}
                >
                    {REACTION_TYPES.map((type) => (
                        <IconButton
                            key={type}
                            sx={{ width: '2.96875rem' }}
                            onClick={() => {
                                onReact?.(type);
                                handleClose();
                            }}
                        >
                            <ReactionEmoji type={type} icon />
                        </IconButton>
                    ))}
                </Stack>
            </Menu>
        </>
    );
}

export default ReactionList;
