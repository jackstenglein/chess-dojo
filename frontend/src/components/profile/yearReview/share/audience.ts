/** The signed-in member whose username is the profile in the route. */
export function isPostmortemOwner(
    viewerUsername: string | undefined,
    routeUsername: string,
): boolean {
    return viewerUsername === routeUsername;
}

export type PostmortemShareAudience = 'owner' | 'visitor' | 'member';

/** Signed out, the profile's owner, or another signed-in member. */
export function postmortemShareAudience(
    user: { username?: string } | null | undefined,
    routeUsername: string,
): PostmortemShareAudience {
    if (!user) {
        return 'visitor';
    }
    if (isPostmortemOwner(user.username, routeUsername)) {
        return 'owner';
    }
    return 'member';
}
