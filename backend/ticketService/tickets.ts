/** Discord interaction callback returned directly to the interactions endpoint. */
export interface InteractionCallback {
    type: number;
    data?: Record<string, unknown>;
}

export interface TicketEmbed {
    title: string;
    description: string;
    color: number;
    thumbnail?: { url: string };
    fields?: { name: string; value: string; inline?: boolean }[];
}

export interface GithubIssueDraft {
    title: string;
    /** Issue body before the Discord message link is known. */
    bodyPrefix: string;
    labels: string[];
}

export interface CreateTicketJob {
    kind: 'create';
    guildId: string;
    channelId: string;
    roleName: string;
    embed: TicketEmbed;
    github?: GithubIssueDraft;
}

export interface ReplyTicketJob {
    kind: 'reply';
    channelId: string;
    content: string;
}

export type TicketJob = CreateTicketJob | ReplyTicketJob;

export interface TicketChannels {
    sensei: string;
    trainingProgram: string;
    tech: string;
    techBug: string;
    mod: string;
    publicTech: string;
}

export interface DiscordApiUser {
    id: string;
    username: string;
    global_name?: string | null;
    avatar?: string | null;
}

export interface DiscordInteraction {
    type: number;
    guild_id?: string;
    channel_id?: string;
    user?: DiscordApiUser;
    member?: {
        nick?: string | null;
        user?: DiscordApiUser;
    };
    data?: {
        name?: string;
        custom_id?: string;
        options?: { name: string; value?: string | number }[];
        components?: { components?: { custom_id?: string; value?: string }[] }[];
    };
    message?: {
        embeds?: { fields?: { name?: string; value?: string }[] }[];
    };
}

export interface InteractionResult {
    callback: InteractionCallback;
    job?: TicketJob;
}

export const DOJO_LOGO =
    'https://raw.githubusercontent.com/jalpp/DojoIcons/main/newIcons/logo192.webp';

const TRAINING_PROGRAM_DESCRIPTION = `Please click on the following buttons to open a ticket:

**🥋 Ask Senseis (Jesse, David, Kostya)**
 Ask the Sensei questions about chess

**📓 Training Program Feedback**
 Provide feedback on the Training Program

**🛠️ General Tech Feedback**
 Provide general tech feedback about ChessDojo.club or the Training Program Discord
 like improvements/feature requests for Discord or the website

**🐛 Report Tech Bug**
 Report technical bugs found on Chessdojo.club or Training Program Discord
 like broken features or errors you have encountered

**🌐 FAQ**
 Read Training Program FAQ`;

const PUBLIC_DESCRIPTION = `Please click on the following buttons to create a moderator ticket:

**👮 Mod Ticket**
Create a ticket to let moderator know about someone breaking server rules, spam accounts, etc

**🛠️ General Tech Feedback**
 Provide general tech feedback about ChessDojo.club or Training Program Discord
 like improvements/feature requests for Discord or the website

**🐛 Report Tech Bug**
 Report technical bugs found on Chessdojo.club or Training Program Discord
 like broken features or errors you have encountered`;

/** java.awt.Color values used by the original ticket embeds. */
const COLOR = {
    orange: 0xffc800,
    red: 0xff0000,
    green: 0x00ff00,
    magenta: 0xff00ff,
    white: 0xffffff,
    blue: 0x0000ff,
} as const;

const EPHEMERAL = 64;

const InteractionType = {
    Ping: 1,
    ApplicationCommand: 2,
    MessageComponent: 3,
    ModalSubmit: 5,
} as const;

const CallbackType = {
    Pong: 1,
    ChannelMessage: 4,
    Modal: 9,
} as const;

export const TICKET_COMMAND = {
    name: 'ticket',
    description: 'Post ticket information to discord',
    options: [
        {
            type: 3,
            name: 'ticket-type',
            description: 'the ticket type',
            required: true,
            choices: [{ name: 'Training Program', value: 'tp' }],
        },
    ],
};

export interface TicketRuntime {
    adminIds: ReadonlySet<string>;
    channels: TicketChannels;
    randomInt: (exclusiveMax: number) => number;
}

export function parseAdminIds(value: string | undefined): Set<string> {
    return new Set(
        (value ?? '')
            .split(',')
            .map((id) => id.trim())
            .filter((id) => id.length > 0),
    );
}

export function respondToInteraction(
    interaction: DiscordInteraction,
    runtime: TicketRuntime,
): InteractionResult {
    switch (interaction.type) {
        case InteractionType.Ping:
            return { callback: { type: CallbackType.Pong } };
        case InteractionType.ApplicationCommand:
            return respondToCommand(interaction, runtime);
        case InteractionType.MessageComponent:
            return respondToButton(interaction, runtime);
        case InteractionType.ModalSubmit:
            return respondToModal(interaction, runtime);
        default:
            return { callback: ephemeral('This interaction is not supported.') };
    }
}

function respondToCommand(
    interaction: DiscordInteraction,
    runtime: TicketRuntime,
): InteractionResult {
    if (interaction.data?.name !== 'ticket') {
        return { callback: ephemeral('This interaction is not supported.') };
    }
    const user = interactionUser(interaction);
    if (!user || !runtime.adminIds.has(user.id)) {
        return { callback: message('You must be an admin to perform this action.') };
    }
    const ticketType = interaction.data.options?.find(
        (option) => option.name === 'ticket-type',
    )?.value;
    if (ticketType === 'tp') {
        return { callback: trainingProgramPanel() };
    }
    return { callback: ephemeral('Unknown ticket type.') };
}

function respondToButton(
    interaction: DiscordInteraction,
    runtime: TicketRuntime,
): InteractionResult {
    const customId = interaction.data?.custom_id;
    if (customId === 'reply') {
        const user = interactionUser(interaction);
        if (!user || !runtime.adminIds.has(user.id)) {
            return { callback: ephemeral('You must be an admin to perform this action.') };
        }
    }
    const modal = modalForButton(customId);
    if (!modal) {
        return { callback: ephemeral('This interaction is not supported.') };
    }
    return { callback: modal };
}

function respondToModal(
    interaction: DiscordInteraction,
    runtime: TicketRuntime,
): InteractionResult {
    const modalId = interaction.data?.custom_id ?? '';
    const values = modalValues(interaction);
    const user = interactionUser(interaction);
    if (!user) {
        return { callback: ephemeral('Could not identify the Discord user.') };
    }

    if (modalId === 'reply-modal') {
        return replyResult(interaction, user, values['reply-m']);
    }

    const guildId = interaction.guild_id;
    if (!guildId) {
        return { callback: ephemeral('Tickets can only be created inside a server.') };
    }

    const draft = ticketDraft(modalId, values, runtime.channels);
    if ('error' in draft) {
        return { callback: ephemeral(draft.error) };
    }
    if (!draft.channelId) {
        return { callback: ephemeral('Ticket channel is not configured.') };
    }

    const embed = ticketEmbed(draft, user);
    const job: CreateTicketJob = {
        kind: 'create',
        guildId,
        channelId: draft.channelId,
        roleName: draft.roleName,
        embed,
    };
    if (draft.prefix.toLowerCase().includes('tech')) {
        const authorField = embed.fields?.[embed.fields.length - 1];
        job.github = {
            title: draft.title,
            bodyPrefix: `${embed.description}\n\n${authorField?.name ?? 'Author name:'} ${user.name}`,
            labels: [
                draft.prefix.toLowerCase() === 'techgen' ? 'enhancement' : 'bug',
                'user-submitted',
            ],
        };
    }
    return {
        callback: ephemeral(
            'Feedback Ticket issued! Please wait for our Admins to get back to you!',
        ),
        job,
    };
}

interface TicketDraft {
    channelId: string;
    title: string;
    description: string;
    color: number;
    prefix: string;
    roleName: string;
}

function ticketDraft(
    modalId: string,
    values: Record<string, string>,
    channels: TicketChannels,
): TicketDraft | { error: string } {
    switch (modalId) {
        case 'sensei-modal': {
            const content = required(values, 'asks');
            if (!content) return { error: 'Ticket form was incomplete.' };
            return {
                channelId: channels.sensei,
                title: '🥋 Sensei Questions Ticket',
                description: contentBlock(content),
                color: COLOR.orange,
                prefix: 'SENSEI',
                roleName: 'sensei',
            };
        }
        case 'tp-modal': {
            const content = required(values, 'askt');
            if (!content) return { error: 'Ticket form was incomplete.' };
            const description = contentBlock(content);
            return {
                channelId: channels.trainingProgram,
                title: '📓 Training Program Feedback Ticket',
                description,
                color: COLOR.white,
                prefix: 'TP',
                roleName: 'sensei',
            };
        }
        case 'tech-modal': {
            const title = required(values, 'asktechtl');
            const content = required(values, 'asktech');
            if (!title || !content) return { error: 'Ticket form was incomplete.' };
            return {
                channelId: channels.tech,
                title,
                description: contentBlock(content),
                color: COLOR.green,
                prefix: 'TECHGEN',
                roleName: 'developer',
            };
        }
        case 'bug-modal':
        case 'bug-modal-public': {
            const title = required(values, 'bugtl');
            const platform = required(values, 'bugpl');
            const steps = required(values, 'bugst');
            const device = required(values, 'bugde');
            const browser = required(values, 'bugbr');
            if (!title || !platform || !steps || !device || !browser) {
                return { error: 'Ticket form was incomplete.' };
            }
            return {
                channelId: channels.techBug,
                title,
                description:
                    `**📒 Steps to reproduce:** \n  > ${steps}` +
                    `\n🔨 Platform: ${platform}` +
                    `\n📱 Device Type: ${device}` +
                    `\n🌐 Browser Type: ${browser}`,
                color: COLOR.red,
                prefix: 'Tech_BUG',
                roleName: 'developer',
            };
        }
        case 'mod-modal': {
            const content = required(values, 'askmod');
            if (!content) return { error: 'Ticket form was incomplete.' };
            return {
                channelId: channels.mod,
                title: '👮 Mod ticket ',
                description: contentBlock(content),
                color: COLOR.magenta,
                prefix: 'MOD',
                roleName: 'moderator',
            };
        }
        default:
            return { error: 'This interaction is not supported.' };
    }
}

function replyResult(
    interaction: DiscordInteraction,
    user: TicketUser,
    reply: string | undefined,
): InteractionResult {
    if (!reply) {
        return { callback: ephemeral('Ticket form was incomplete.') };
    }
    const fields = interaction.message?.embeds?.[0]?.fields ?? [];
    const authorMention = fields[0]?.value;
    const authorName = fields[1]?.value;
    if (!authorMention || !interaction.channel_id) {
        return { callback: ephemeral('Could not find the ticket this reply belongs to.') };
    }
    const embed: TicketEmbed = {
        title: `${user.name} has answered the ticket from ${authorName || authorMention}`,
        description: `**Content:** \n  > ${reply}`,
        color: COLOR.blue,
        fields: [],
    };
    if (user.avatarUrl) {
        embed.thumbnail = { url: user.avatarUrl };
    }
    return {
        callback: {
            type: CallbackType.ChannelMessage,
            data: { embeds: [embed] },
        },
        job: {
            kind: 'reply',
            channelId: interaction.channel_id,
            content: `${authorMention} your ticket has been answered!`,
        },
    };
}

function ticketEmbed(draft: TicketDraft, user: TicketUser): TicketEmbed {
    const embed: TicketEmbed = {
        title: draft.title,
        description: draft.description.slice(0, 4096),
        color: draft.color,
        fields: [
            { name: '👤 Author @:', value: user.mention, inline: true },
            { name: '👤 Author name: ', value: `@${user.name}`, inline: true },
        ],
    };
    if (user.avatarUrl) {
        embed.thumbnail = { url: user.avatarUrl };
    }
    return embed;
}

function trainingProgramPanel(): InteractionCallback {
    return {
        type: CallbackType.ChannelMessage,
        data: {
            embeds: [
                {
                    title: '🎫 Training Program Ticket System',
                    description: TRAINING_PROGRAM_DESCRIPTION,
                    color: COLOR.orange,
                    footer: { text: '' },
                    thumbnail: { url: DOJO_LOGO },
                },
            ],
            components: [
                {
                    type: 1,
                    components: [
                        button(1, 'sen', '🥋 Ask Sensei'),
                        button(2, 'tp', '📓 Training Program Feedback'),
                        button(1, 'tech', '🛠️ General Tech Feedback'),
                        button(4, 'bug', '🐛 Report Tech Bug'),
                        linkButton('https://www.chessdojo.club/help', '🌐 Training Program FAQ'),
                    ],
                },
            ],
        },
    };
}

export function adminReplyComponents(): unknown[] {
    return [
        {
            type: 1,
            components: [button(3, 'reply', 'Admin Reply')],
        },
    ];
}

function modalForButton(customId: string | undefined): InteractionCallback | undefined {
    switch (customId) {
        case 'sen':
            return modal('sensei-modal', 'Sensei Questions', [
                paragraph(
                    'asks',
                    'Ask Sensei question',
                    'Please only ask chess questions to Dojo Sensei!',
                ),
            ]);
        case 'tp':
            return modal('tp-modal', 'Training Program Feedback', [
                paragraph(
                    'askt',
                    'Provide Feedback',
                    'Please only provide feedback about Training Program, add spoiler for tactic test answers',
                ),
            ]);
        case 'tech':
            return modal('tech-modal', 'Tech Feedback', [
                shortText('asktechtl', 'Enter Short Title', 'provide short title', 50),
                paragraph(
                    'asktech',
                    'Provide Tech Feedback',
                    'Please only provide tech feedback related to Discord or ChessDojo.club',
                ),
            ]);
        case 'mod':
            return modal('mod-modal', 'Mod Request', [
                paragraph(
                    'askmod',
                    'Provide Info',
                    'Please provide useful information for the mod',
                ),
            ]);
        case 'bug':
            return bugModal('bug-modal');
        case 'reply':
            return modal('reply-modal', 'Reply', [
                paragraph('reply-m', 'Reply to ticket', 'Reply to ticket'),
            ]);
        default:
            return undefined;
    }
}

function bugModal(customId: string): InteractionCallback {
    return modal(customId, 'Bug Report', [
        shortText('bugtl', 'Enter Short Title', 'provide short title', 50),
        shortText('bugpl', 'Enter Platform', 'chessdojo.club/Discord', 200, 5),
        paragraph(
            'bugst',
            'Enter Steps',
            'Please only provide bug reports related to Discord or ChessDojo.club',
        ),
        shortText('bugde', 'Enter Device', 'Mobile/Desktop/Tablet', 200, 5),
        shortText('bugbr', 'Enter Browser', 'Chrome/Edge/etc', 200, 4),
    ]);
}

function modal(
    customId: string,
    title: string,
    inputs: Record<string, unknown>[],
): InteractionCallback {
    return {
        type: CallbackType.Modal,
        data: {
            custom_id: customId,
            title,
            components: inputs.map((input) => ({ type: 1, components: [input] })),
        },
    };
}

function paragraph(customId: string, label: string, placeholder: string): Record<string, unknown> {
    return {
        type: 4,
        custom_id: customId,
        label,
        style: 2,
        placeholder,
        min_length: 5,
        max_length: 3000,
        required: true,
    };
}

function shortText(
    customId: string,
    label: string,
    placeholder: string,
    maxLength: number,
    minLength?: number,
): Record<string, unknown> {
    return {
        type: 4,
        custom_id: customId,
        label,
        style: 1,
        placeholder,
        min_length: minLength,
        max_length: maxLength,
        required: true,
    };
}

function button(style: number, customId: string, label: string): Record<string, unknown> {
    return { type: 2, style, custom_id: customId, label };
}

function linkButton(url: string, label: string): Record<string, unknown> {
    return { type: 2, style: 5, url, label };
}

function message(content: string): InteractionCallback {
    return { type: CallbackType.ChannelMessage, data: { content } };
}

function ephemeral(content: string): InteractionCallback {
    return { type: CallbackType.ChannelMessage, data: { content, flags: EPHEMERAL } };
}

function contentBlock(content: string): string {
    return `**💬 Content:** \n  > ${content}`;
}

function required(values: Record<string, string>, key: string): string | undefined {
    const value = values[key];
    if (!value) return undefined;
    return value;
}

function modalValues(interaction: DiscordInteraction): Record<string, string> {
    const values: Record<string, string> = {};
    for (const row of interaction.data?.components ?? []) {
        for (const component of row.components ?? []) {
            if (component.custom_id && typeof component.value === 'string') {
                values[component.custom_id] = component.value;
            }
        }
    }
    return values;
}

interface TicketUser {
    id: string;
    name: string;
    mention: string;
    avatarUrl?: string;
}

function interactionUser(interaction: DiscordInteraction): TicketUser | undefined {
    const user = interaction.user ?? interaction.member?.user;
    if (!user?.id) return undefined;
    const name = user.global_name || user.username;
    return {
        id: user.id,
        name,
        mention: `<@${user.id}>`,
        avatarUrl: avatarUrl(user),
    };
}

function avatarUrl(user: DiscordApiUser): string | undefined {
    if (!user.avatar) return undefined;
    const extension = user.avatar.startsWith('a_') ? 'gif' : 'png';
    return `https://cdn.discordapp.com/avatars/${user.id}/${user.avatar}.${extension}`;
}
