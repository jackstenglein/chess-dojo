import axios from 'axios';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { TICKET_COMMAND } from './tickets';

const DISCORD_API = 'https://discord.com/api/v10';

/**
 * Adds or replaces the `/ticket` command without removing other commands in the same scope.
 * PUT replaces the full command list, so the current commands are loaded first.
 * @param token Bot token.
 * @param applicationId Discord application id.
 * @param guildId Guild to register in. Omit to register the global command.
 */
export async function upsertTicketCommand(
    token: string,
    applicationId: string,
    guildId?: string,
): Promise<void> {
    const route = guildId
        ? `${DISCORD_API}/applications/${applicationId}/guilds/${guildId}/commands`
        : `${DISCORD_API}/applications/${applicationId}/commands`;
    const headers = {
        Authorization: `Bot ${token}`,
        'Content-Type': 'application/json',
    };
    const existing = await axios.get<{ name: string }[]>(route, { headers });
    const commands = existing.data.filter((command) => command.name !== 'ticket');
    commands.push(TICKET_COMMAND);
    await axios.put(route, commands, { headers });
}

function readFlatYaml(path: string): Record<string, string> {
    const values: Record<string, string> = {};
    for (const line of readFileSync(path, 'utf8').split('\n')) {
        const match = /^([A-Za-z0-9_]+):\s*(.*)$/.exec(line);
        if (!match) continue;
        let value = match[2].trim();
        if (
            (value.startsWith("'") && value.endsWith("'")) ||
            (value.startsWith('"') && value.endsWith('"'))
        ) {
            value = value.slice(1, -1);
        }
        values[match[1]] = value;
    }
    return values;
}

async function main(): Promise<void> {
    const backendDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');
    const stage = process.env.stage || 'dev';
    const discord = readFlatYaml(resolve(backendDir, 'discord.yml'));
    const config = readFlatYaml(resolve(backendDir, `config-${stage}.yml`));
    const token = discord.discordAuth;
    const applicationId = discord.clientId;
    if (!token || !applicationId) {
        throw new Error('discord.yml is missing discordAuth or clientId');
    }
    const guildIds = [config.discordPrivateGuildId].filter(
        (guildId) => guildId && guildId.length > 0,
    );
    if (guildIds.length === 0) {
        await upsertTicketCommand(token, applicationId);
        console.log('Registered global /ticket command');
        return;
    }
    for (const guildId of guildIds) {
        await upsertTicketCommand(token, applicationId, guildId);
        console.log(`Registered /ticket in guild ${guildId}`);
    }
}

const entry = process.argv[1] ?? '';
if (entry.endsWith('registerCommands.ts') || entry.endsWith('registerCommands.js')) {
    main().catch((error) => {
        console.error(error);
        process.exitCode = 1;
    });
}
