/** The page URL plus the postmortem card campaign, built the way the picks card builds its link. */
export function postmortemShareUrl(baseUrl: string, username: string, year: string): string {
    const base = baseUrl.replace(/\/$/, '');
    const path = `/profile/${encodeURIComponent(username)}/postmortem/${encodeURIComponent(year)}`;
    return `${base}${path}?utm_source=share&utm_medium=postmortem_card`;
}

/** The story URL plus the Wrapped campaign. */
export function wrappedShareUrl(baseUrl: string, username: string, year: string): string {
    const base = baseUrl.replace(/\/$/, '');
    const path = `/profile/${encodeURIComponent(username)}/wrapped/${encodeURIComponent(year)}`;
    return `${base}${path}?utm_source=share&utm_medium=wrapped`;
}
