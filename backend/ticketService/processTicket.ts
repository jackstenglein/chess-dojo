import { findRoleId, sendDiscordMessage } from './discordApi';
import { createGithubIssue } from './github';
import { adminReplyComponents, type TicketJob } from './tickets';

export interface TicketWorkerDeps {
    token: string;
    githubToken: string;
    githubOwner: string;
    githubRepo: string;
    sendMessage: typeof sendDiscordMessage;
    findRole: typeof findRoleId;
    createIssue: typeof createGithubIssue;
}

/**
 * Posts the ticket embed, role ping, and GitHub issue after Discord has been acknowledged.
 * @param job Work queued by the interactions endpoint.
 * @param deps Discord and GitHub clients.
 */
export async function processTicket(job: TicketJob, deps: TicketWorkerDeps): Promise<void> {
    if (job.kind === 'reply') {
        await deps.sendMessage(deps.token, job.channelId, { content: job.content });
        return;
    }

    const roleId = await deps.findRole(deps.token, job.guildId, job.roleName);
    if (roleId) {
        await deps.sendMessage(deps.token, job.channelId, { content: `<@&${roleId}>` });
    } else {
        console.error(`Role ${job.roleName} was not found in guild ${job.guildId}`);
    }

    const messageId = await deps.sendMessage(deps.token, job.channelId, {
        embeds: [job.embed],
        components: adminReplyComponents(),
    });
    if (!job.github) {
        return;
    }

    const discordUrl = `https://discord.com/channels/${job.guildId}/${job.channelId}/${messageId}`;
    const link = await deps.createIssue({
        owner: deps.githubOwner,
        repo: deps.githubRepo,
        token: deps.githubToken,
        title: job.github.title,
        body: `${job.github.bodyPrefix}\n[Discord URL](${discordUrl})`,
        labels: job.github.labels,
    });
    await deps.sendMessage(deps.token, job.channelId, { content: link });
}

/**
 * Lambda entry point for asynchronously invoked ticket jobs.
 * @param event Ticket job queued by the interactions function.
 */
export const handler = async (event: TicketJob): Promise<void> => {
    if (event?.kind !== 'create' && event?.kind !== 'reply') {
        console.error('Ignoring unexpected ticket worker event');
        return;
    }
    try {
        await processTicket(event, {
            token: process.env.discordBotToken ?? '',
            githubToken: process.env.githubToken ?? '',
            githubOwner: process.env.githubOwner ?? '',
            githubRepo: process.env.githubRepo ?? '',
            sendMessage: sendDiscordMessage,
            findRole: findRoleId,
            createIssue: createGithubIssue,
        });
    } catch (error) {
        console.error('Failed to process ticket', error);
    }
};
