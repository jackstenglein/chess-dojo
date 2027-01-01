'use strict';

import { SendEmailCommand, SESv2Client } from '@aws-sdk/client-sesv2';
import {
    ProjectUpdate,
    TASK_REPEAT_LABELS,
    TEAM_TASKS_PATH,
    TeamCaller,
    TeamProject,
    TeamTask,
    teamToday,
} from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import axios from 'axios';
import { getUser } from '../directoryService/database';
import { listProjects, listTasks } from './database';

const ses = new SESv2Client({ region: 'us-east-1' });
const SENDER = 'ChessDojo <notifications@chessdojo.club>';

/** The most characters Discord accepts in a message. */
const DISCORD_MAX = 2000;

/** How much of an update is posted on Discord. The rest is on the project page. */
const UPDATE_MAX = 600;

type Caller = TeamCaller & { name: string };

/** How to reach someone. */
interface Contact {
    name: string;
    email?: string;
    discordId?: string;
}

const tasksUrl = () => `${process.env.frontendHost}${TEAM_TASKS_PATH}`;

/** Returns how to reach the person responsible for a task. */
async function getContact(username: string, name: string): Promise<Contact> {
    // The email is stored on the user but left out of the shared type.
    const user = (await getUser(username)) as Awaited<ReturnType<typeof getUser>> & {
        email?: string;
        wixEmail?: string;
    };
    return { name, email: user.email || user.wixEmail, discordId: user.discordId };
}

/** Returns a day like "Mon, Jan 4". */
export function formatDay(day: string): string {
    return new Intl.DateTimeFormat('en-US', {
        timeZone: 'UTC',
        weekday: 'short',
        month: 'short',
        day: 'numeric',
    }).format(new Date(`${day}T00:00:00Z`));
}

/** Escapes text so Discord shows it as typed. */
export function escapeDiscord(text: string): string {
    return text.replace(/([\\*_~`|<>[\]()#])/g, '\\$1').replace(/\s+/g, ' ');
}

/** Escapes text for use in HTML. */
export function escapeHtml(text: string): string {
    return text
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}

/** Tags someone on Discord, or names them if their account is not linked. */
function mention({ discordId, name }: Contact): string {
    return discordId ? `<@${discordId}>` : `**${escapeDiscord(name)}**`;
}

/** Posts in the team's Discord channel. Does nothing where no webhook is set. */
async function postToDiscord(content: string) {
    const url = process.env.discordTasksWebhookUrl;
    if (!url) {
        console.log('No Discord webhook for tasks; skipping: %s', content);
        return;
    }
    await axios.post(url, {
        content: content.length > DISCORD_MAX ? `${content.slice(0, DISCORD_MAX - 1)}…` : content,
        // Only people can be tagged, never roles or @everyone. The flag hides link previews.
        allowed_mentions: { parse: ['users'] },
        flags: 4,
    });
}

/** Emails someone a heading, some lines and a button to the tasks page. */
async function sendEmail(address: string, subject: string, lines: string[]) {
    const html = [
        '<div style="font-family:Arial,sans-serif;font-size:16px;line-height:1.5;color:#222">',
        ...lines.map(
            (l) => `<p style="margin:0 0 12px">${escapeHtml(l).replace(/\n/g, '<br>')}</p>`,
        ),
        `<p><a href="${tasksUrl()}" style="display:inline-block;padding:10px 18px;border-radius:6px;background:#f7941f;color:#111;font-weight:bold;text-decoration:none">Open tasks</a></p>`,
        '</div>',
    ].join('');
    await ses.send(
        new SendEmailCommand({
            FromEmailAddress: SENDER,
            Destination: { ToAddresses: [address] },
            Content: {
                Simple: {
                    Subject: { Data: subject.replace(/\s+/g, ' '), Charset: 'UTF-8' },
                    Body: {
                        Html: { Data: html, Charset: 'UTF-8' },
                        Text: { Data: [...lines, tasksUrl()].join('\n\n'), Charset: 'UTF-8' },
                    },
                },
            },
        }),
    );
}

/** Waits for every message and logs those that failed, so a task is saved regardless. */
async function settle(messages: Promise<unknown>[]) {
    for (const result of await Promise.allSettled(messages)) {
        if (result.status === 'rejected') {
            // Not the whole error, which for Discord contains the secret webhook URL.
            console.error('Failed to send message: %s', result.reason?.message ?? 'unknown');
        }
    }
}

/** Returns where a task belongs, like "January promo › Emails", or nothing. */
export function placeName(task: TeamTask, project?: TeamProject): string {
    const thread = project?.threads.find((t) => t.id === task.threadId);
    return [project?.name, thread?.name].filter(Boolean).join(' › ');
}

/** Tells the team, and the person by email, who is now in charge of a project. */
export async function notifyInCharge(project: TeamProject, by: Caller) {
    await settle([
        (async () => {
            const contact = await getContact(project.owner, project.ownerName);
            await settle([
                postToDiscord(
                    `📁 ${mention(contact)} is in charge of **[${escapeDiscord(project.name)}](${tasksUrl()}?project=${project.id})**`,
                ),
                ...(contact.email && project.owner !== by.username
                    ? [
                          sendEmail(contact.email, `You are in charge of ${project.name}`, [
                              `${by.name} put you in charge of ${project.name}.`,
                              'You can add threads and give out tasks in it.',
                          ]),
                      ]
                    : []),
            ]);
        })(),
    ]);
}

/** Shows the team an update on a project, and emails it to the person in charge. */
export async function notifyUpdate(update: ProjectUpdate, project: TeamProject, by: Caller) {
    const text =
        update.text.length > UPDATE_MAX
            ? `${update.text.slice(0, UPDATE_MAX).trimEnd()}…`
            : update.text;
    // Each line on its own, as escaping joins lines.
    const quote = text.split('\n').map((line) => `> ${escapeDiscord(line)}`);
    await settle([
        postToDiscord(
            [
                `${update.important ? '📣 Important from' : '💬'} ${escapeDiscord(by.name)} on **[${escapeDiscord(project.name)}](${tasksUrl()}?project=${project.id})**`,
                ...quote,
            ].join('\n'),
        ),
        (async () => {
            if (project.owner === by.username) {
                return;
            }
            const { email } = await getContact(project.owner, project.ownerName);
            if (email) {
                await sendEmail(
                    email,
                    `${update.important ? 'Important update' : 'Update'} on ${project.name}`,
                    [`${by.name} posted an update on ${project.name}:`, update.text],
                );
            }
        })(),
    ]);
}

/** Tells the team, and the assignee by email, that a task was assigned. */
export async function notifyAssigned(task: TeamTask, by: Caller, project?: TeamProject) {
    await settle([
        (async () => {
            const contact = await getContact(task.assignee, task.assigneeName);
            const when = [
                task.dueDate && `due ${formatDay(task.dueDate)}`,
                task.repeat !== 'none' && TASK_REPEAT_LABELS[task.repeat].toLowerCase(),
            ].filter(Boolean);
            const suffix = when.length > 0 ? ` (${when.join(', ')})` : '';
            const own = task.assignee === by.username;
            const place = placeName(task, project);

            await settle([
                postToDiscord(
                    `${task.urgent ? '🚨 Urgent for' : '📌'} ${mention(contact)}: [${escapeDiscord(task.title)}](${tasksUrl()})${suffix}` +
                        (place ? ` in ${escapeDiscord(place)}` : '') +
                        (own ? '' : `, from ${escapeDiscord(by.name)}`),
                ),
                // Nobody needs an email about a task they gave themselves.
                ...(contact.email && !own
                    ? [
                          sendEmail(
                              contact.email,
                              `${task.urgent ? 'Urgent' : 'New'} task: ${task.title}`,
                              [
                                  `${by.name} gave you a task:`,
                                  `${task.title}${suffix}`,
                                  ...(place ? [`Project: ${place}`] : []),
                                  ...(task.notes ? [task.notes] : []),
                                  ...(task.subtasks.length > 0
                                      ? [task.subtasks.map((s) => `• ${s.title}`).join('\n')]
                                      : []),
                              ],
                          ),
                      ]
                    : []),
            ]);
        })(),
    ]);
}

/** Tells the team that a task was finished. */
export async function notifyFinished(
    task: TeamTask,
    by: Caller,
    next?: TeamTask,
    project?: TeamProject,
) {
    const place = placeName(task, project);
    await settle([
        postToDiscord(
            `✅ ${escapeDiscord(by.name)} finished **${escapeDiscord(task.title)}**` +
                (task.assignee === by.username ? '' : ` for ${escapeDiscord(task.assigneeName)}`) +
                (place ? ` in ${escapeDiscord(place)}` : '') +
                (next ? ` (next: ${formatDay(next.dueDate)})` : ''),
        ),
    ]);
}

/** Orders tasks with the urgent ones first, then by due date and title. */
const byUrgency = (a: TeamTask, b: TeamTask) =>
    Number(b.urgent) - Number(a.urgent) ||
    a.dueDate.localeCompare(b.dueDate) ||
    a.title.localeCompare(b.title);

/**
 * Returns the messages of the morning digest: as many as it takes to list every task
 * within Discord's limit.
 */
export function digestMessages(
    tasks: TeamTask[],
    contacts: Record<string, Contact>,
    today: string,
    projects: TeamProject[] = [],
): string[] {
    const line = (t: TeamTask) => {
        const place = placeName(
            t,
            projects.find((p) => p.id === t.projectId),
        );
        return (
            `• ${t.urgent ? '🚨 ' : ''}${escapeDiscord(t.title)}: ${mention(contacts[t.assignee] ?? { name: t.assigneeName })}` +
            (t.dueDate < today ? ` (was due ${formatDay(t.dueDate)})` : '') +
            (place ? ` in ${escapeDiscord(place)}` : '')
        );
    };
    const overdue = tasks.filter((t) => t.dueDate < today);
    const due = tasks.filter((t) => t.dueDate === today);
    const lines = [
        `☀️ **[Tasks for ${formatDay(today)}](${tasksUrl()})**`,
        ...(due.length > 0 ? ['**Due today**', ...due.map(line)] : []),
        ...(overdue.length > 0 ? ['**Overdue**', ...overdue.map(line)] : []),
    ];

    const messages = [''];
    for (const l of lines) {
        const last = messages.length - 1;
        if (messages[last].length + l.length + 1 > DISCORD_MAX) {
            messages.push(l);
        } else {
            messages[last] += messages[last] ? `\n${l}` : l;
        }
    }
    return messages;
}

/**
 * Runs every morning. Posts the tasks that are due today or overdue on Discord and emails
 * each person theirs. Sends nothing when there are none.
 */
export const digest = async () => {
    const today = teamToday();
    const [all, projects] = await Promise.all([listTasks(), listProjects()]);
    const tasks = all
        .filter((t) => t.status === 'open' && t.dueDate && t.dueDate <= today)
        .sort(byUrgency);
    if (tasks.length === 0) {
        console.log('Nothing is due');
        return;
    }

    const byAssignee: Record<string, TeamTask[]> = {};
    for (const task of tasks) {
        (byAssignee[task.assignee] ??= []).push(task);
    }

    const contacts: Record<string, Contact> = {};
    await settle(
        Object.entries(byAssignee).map(async ([username, [{ assigneeName }]]) => {
            contacts[username] = await getContact(username, assigneeName);
        }),
    );

    await settle([
        (async () => {
            for (const message of digestMessages(tasks, contacts, today, projects)) {
                await postToDiscord(message);
            }
        })(),
        ...Object.entries(byAssignee).map(async ([username, own]) => {
            const email = contacts[username]?.email;
            if (!email) {
                console.error('No email address for %s', username);
                return;
            }
            const count = `${own.length} ${own.length === 1 ? 'task' : 'tasks'}`;
            await sendEmail(email, `You have ${count} due`, [
                'Here is what is on your list today:',
                own
                    .map(
                        (t) =>
                            `• ${t.urgent ? '🚨 ' : ''}${t.title}${t.dueDate < today ? ` (was due ${formatDay(t.dueDate)})` : ''}`,
                    )
                    .join('\n'),
            ]);
        }),
    ]);
};
