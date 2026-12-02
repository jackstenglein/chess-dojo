import axios from 'axios';

const DISCORD_API = 'https://discord.com/api/v10';

export interface DiscordMessageBody {
    content?: string;
    embeds?: unknown[];
    components?: unknown[];
}

/**
 * Sends a message in a channel and returns the new message id.
 * @param token Bot token.
 * @param channelId Destination channel.
 * @param body Message payload.
 * @returns The created message id.
 */
export async function sendDiscordMessage(
    token: string,
    channelId: string,
    body: DiscordMessageBody,
): Promise<string> {
    const response = await axios.post(`${DISCORD_API}/channels/${channelId}/messages`, body, {
        headers: {
            Authorization: `Bot ${token}`,
            'Content-Type': 'application/json',
        },
    });
    return response.data.id as string;
}

/**
 * Finds a guild role id by name, ignoring case.
 * @param token Bot token.
 * @param guildId Guild to search.
 * @param roleName Role name.
 * @returns The role id, or undefined when the guild has no matching role.
 */
export async function findRoleId(
    token: string,
    guildId: string,
    roleName: string,
): Promise<string | undefined> {
    const response = await axios.get<{ id: string; name: string }[]>(
        `${DISCORD_API}/guilds/${guildId}/roles`,
        { headers: { Authorization: `Bot ${token}` } },
    );
    return response.data.find((role) => role.name.toLowerCase() === roleName.toLowerCase())?.id;
}
