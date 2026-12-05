import { describe, expect, it, vi } from 'vitest';
import { processTicket, TicketWorkerDeps } from './processTicket';
import { CreateTicketJob } from './tickets';

function deps(): TicketWorkerDeps & {
    sendMessage: ReturnType<typeof vi.fn>;
    findRole: ReturnType<typeof vi.fn>;
    createIssue: ReturnType<typeof vi.fn>;
} {
    return {
        token: 'bot-token',
        githubToken: 'github-token',
        githubOwner: 'jackstenglein',
        githubRepo: 'chess-dojo-scheduler',
        sendMessage: vi.fn().mockResolvedValue('message-1'),
        findRole: vi.fn().mockResolvedValue('role-1'),
        createIssue: vi
            .fn()
            .mockResolvedValue('[View ticket on GitHub](https://github.com/example/issues/7)'),
    };
}

const techJob: CreateTicketJob = {
    kind: 'create',
    guildId: 'guild',
    channelId: 'tech-channel',
    roleName: 'developer',
    embed: { title: 'Dark mode', description: 'Please add dark mode', color: 0x00ff00 },
    github: {
        title: 'Dark mode TECHGEN#123',
        bodyPrefix: 'Please add dark mode\n\n👤 Author name:  Member',
        labels: ['enhancement', 'user-submitted'],
    },
};

describe('processTicket', () => {
    it('pings the role, posts the embed, then posts the GitHub link with the message id', async () => {
        const worker = deps();
        await processTicket(techJob, worker);

        expect(worker.findRole).toHaveBeenCalledWith('bot-token', 'guild', 'developer');
        expect(worker.sendMessage).toHaveBeenNthCalledWith(1, 'bot-token', 'tech-channel', {
            content: '<@&role-1>',
        });
        expect(worker.sendMessage).toHaveBeenNthCalledWith(
            2,
            'bot-token',
            'tech-channel',
            expect.objectContaining({ embeds: [techJob.embed] }),
        );
        expect(worker.createIssue).toHaveBeenCalledWith(
            expect.objectContaining({
                title: 'Dark mode TECHGEN#123',
                labels: ['enhancement', 'user-submitted'],
                body: 'Please add dark mode\n\n👤 Author name:  Member\n[Discord URL](https://discord.com/channels/guild/tech-channel/message-1)',
            }),
        );
        expect(worker.sendMessage).toHaveBeenNthCalledWith(3, 'bot-token', 'tech-channel', {
            content: '[View ticket on GitHub](https://github.com/example/issues/7)',
        });
    });

    it('still posts the ticket when the role name is missing', async () => {
        const worker = deps();
        worker.findRole.mockResolvedValue(undefined);
        await processTicket({ ...techJob, github: undefined }, worker);

        expect(worker.sendMessage).toHaveBeenCalledTimes(1);
        expect(worker.sendMessage.mock.calls[0][2]).toEqual(
            expect.objectContaining({ embeds: [techJob.embed] }),
        );
        expect(worker.createIssue).not.toHaveBeenCalled();
    });

    it('sends the author ping for an admin reply', async () => {
        const worker = deps();
        await processTicket(
            {
                kind: 'reply',
                channelId: 'tech-channel',
                content: '<@100> Your Ticket has been answered!',
            },
            worker,
        );
        expect(worker.sendMessage).toHaveBeenCalledWith('bot-token', 'tech-channel', {
            content: '<@100> Your Ticket has been answered!',
        });
    });
});
