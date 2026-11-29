import { describe, expect, it } from 'vitest';
import { DiscordInteraction, respondToInteraction, TicketChannels, TicketRuntime } from './tickets';

const ADMIN_ID = '476559788822626305';
const MEMBER_ID = '100';

const channels: TicketChannels = {
    sensei: 'sensei-channel',
    trainingProgram: 'tp-channel',
    tech: 'tech-channel',
    techBug: 'bug-channel',
    mod: 'mod-channel',
    publicTech: 'public-bug-channel',
};

const runtime: TicketRuntime = {
    adminIds: new Set([ADMIN_ID]),
    channels,
    randomInt: () => 23,
};

const admin = {
    id: ADMIN_ID,
    username: 'jack',
    global_name: 'Jack',
    avatar: 'abc',
};

function command(userId: string, ticketType: string): DiscordInteraction {
    return {
        type: 2,
        guild_id: 'guild',
        user: { ...admin, id: userId },
        data: {
            name: 'ticket',
            options: [{ name: 'ticket-type', value: ticketType }],
        },
    };
}

function modal(
    customId: string,
    values: Record<string, string>,
    userId = MEMBER_ID,
): DiscordInteraction {
    return {
        type: 5,
        guild_id: 'guild',
        channel_id: 'source-channel',
        user: { id: userId, username: 'member', global_name: 'Member' },
        data: {
            custom_id: customId,
            components: Object.entries(values).map(([custom_id, value]) => ({
                components: [{ custom_id, value }],
            })),
        },
    };
}

describe('respondToInteraction', () => {
    it('answers a Discord ping', () => {
        expect(respondToInteraction({ type: 1 }, runtime).callback).toEqual({ type: 1 });
    });

    it('refuses the ticket command for someone who is not an admin', () => {
        const result = respondToInteraction(command(MEMBER_ID, 'tp'), runtime);
        expect(result.job).toBeUndefined();
        expect(result.callback.data?.content).toBe('You must be an admin to perform this action.');
        expect(result.callback.data?.flags).toBeUndefined();
    });

    it('posts the training program panel for admins', () => {
        const result = respondToInteraction(command(ADMIN_ID, 'tp'), runtime);
        const components = (
            result.callback.data?.components as {
                components: { custom_id?: string; url?: string }[];
            }[]
        )[0].components;
        expect(components.map((component) => component.custom_id ?? component.url)).toEqual([
            'sen',
            'tp',
            'tech',
            'bug',
            'https://www.chessdojo.club/help',
        ]);
    });

    it('opens a sensei modal from the sensei button', () => {
        const result = respondToInteraction({ type: 3, data: { custom_id: 'sen' } }, runtime);
        expect(result.callback.type).toBe(9);
        expect(result.callback.data?.custom_id).toBe('sensei-modal');
    });

    it('keeps the admin reply button limited to admins', () => {
        const denied = respondToInteraction(
            { type: 3, user: { id: MEMBER_ID, username: 'member' }, data: { custom_id: 'reply' } },
            runtime,
        );
        expect(denied.callback.data).toMatchObject({
            content: 'You must be an admin to perform this action.',
            flags: 64,
        });

        const allowed = respondToInteraction(
            { type: 3, user: admin, data: { custom_id: 'reply' } },
            runtime,
        );
        expect(allowed.callback.data?.custom_id).toBe('reply-modal');
    });

    it('creates a GitHub issue only for tech tickets and links the Discord message later', () => {
        const result = respondToInteraction(
            modal('tech-modal', { asktechtl: 'Dark mode', asktech: 'Please add dark mode' }),
            runtime,
        );
        expect(result.callback.data).toMatchObject({ flags: 64 });
        expect(result.job).toMatchObject({
            kind: 'create',
            channelId: 'tech-channel',
            roleName: 'developer',
            embed: {
                title: 'Dark mode',
                color: 0x00ff00,
                fields: [
                    expect.objectContaining({ value: `<@${MEMBER_ID}>` }),
                    expect.objectContaining({ value: '@Member' }),
                ],
            },
            github: {
                title: 'Dark mode',
                labels: ['enhancement', 'user-submitted'],
                bodyPrefix: expect.stringContaining('Please add dark mode'),
            },
        });
    });

    it('labels bug tickets as bugs', () => {
        const privateBug = respondToInteraction(
            modal('bug-modal', {
                bugtl: 'Crash',
                bugpl: 'chessdojo.club',
                bugst: 'Open the page',
                bugde: 'Desktop',
                bugbr: 'Chrome',
            }),
            runtime,
        );
        expect(privateBug.job).toMatchObject({
            channelId: 'bug-channel',
            github: { labels: ['bug', 'user-submitted'], title: 'Crash' },
        });
    });

    it('does not create a GitHub issue for moderator tickets', () => {
        const result = respondToInteraction(
            modal('mod-modal', { askmod: 'Spam account' }),
            runtime,
        );
        expect(result.job).toMatchObject({
            channelId: 'mod-channel',
            roleName: 'moderator',
            embed: { title: '👮 Mod ticket ', color: 0xff00ff },
        });
        expect(
            result.job && 'github' in result.job ? result.job.github : undefined,
        ).toBeUndefined();
    });

    it('replies in the ticket channel and pings the author', () => {
        const interaction: DiscordInteraction = {
            type: 5,
            channel_id: 'tech-channel',
            user: admin,
            data: {
                custom_id: 'reply-modal',
                components: [{ components: [{ custom_id: 'reply-m', value: 'Fixed in prod' }] }],
            },
            message: {
                embeds: [
                    {
                        fields: [{ value: '<@100>' }, { value: '@Member' }],
                    },
                ],
            },
        };
        const result = respondToInteraction(interaction, runtime);
        expect(result.callback.data?.embeds).toEqual([
            expect.objectContaining({
                title: 'Jack has answered the ticket from @Member',
                color: 0x0000ff,
            }),
        ]);
        expect(result.job).toEqual({
            kind: 'reply',
            channelId: 'tech-channel',
            content: '<@100> your ticket has been answered!',
        });
    });

    it('refuses to queue a ticket when the destination channel is not configured', () => {
        const result = respondToInteraction(modal('sensei-modal', { asks: 'How do I study?' }), {
            ...runtime,
            channels: { ...channels, sensei: '' },
        });
        expect(result.job).toBeUndefined();
        expect(result.callback.data?.content).toBe('Ticket channel is not configured.');
    });
});
