'use strict';

import {
    DeleteItemCommand,
    GetItemCommand,
    PutItemCommand,
    QueryCommand,
    QueryCommandOutput,
} from '@aws-sdk/client-dynamodb';
import { marshall, unmarshall } from '@aws-sdk/util-dynamodb';
import {
    ProjectUpdate,
    TEAM_MEMBER_TYPE,
    TEAM_PROJECT_TYPE,
    TEAM_TASK_TYPE,
    TEAM_UPDATE_TYPE,
    TeamCaller,
    TeamMember,
    TeamProject,
    TeamTask,
} from '@jackstenglein/chess-dojo-common/src/teamTasks/api';
import { ApiError } from '../directoryService/api';
import { dynamo, getUser } from '../directoryService/database';

/** The name of the DynamoDB table containing the team and its tasks. */
export const teamTasksTable = process.env.stage + '-team-tasks';

/** Reads every item of a type, or those whose id starts with the given prefix. */
async function queryPartition(type: string, prefix = ''): Promise<Record<string, any>[]> {
    const items: Record<string, any>[] = [];
    let startKey: Record<string, any> | undefined = undefined;
    do {
        const output: QueryCommandOutput = await dynamo.send(
            new QueryCommand({
                TableName: teamTasksTable,
                KeyConditionExpression: prefix
                    ? '#type = :type AND begins_with(id, :prefix)'
                    : '#type = :type',
                ExpressionAttributeNames: { '#type': 'type' },
                ExpressionAttributeValues: {
                    ':type': { S: type },
                    ...(prefix && { ':prefix': { S: prefix } }),
                },
                ExclusiveStartKey: startKey,
            }),
        );
        items.push(...(output.Items ?? []).map((i) => unmarshall(i)));
        startKey = output.LastEvaluatedKey;
    } while (startKey);
    return items;
}

/** Fetches one item of the team tasks table. */
async function getItem(type: string, id: string): Promise<Record<string, any> | undefined> {
    const output = await dynamo.send(
        new GetItemCommand({ TableName: teamTasksTable, Key: marshall({ type, id }) }),
    );
    return output.Item && unmarshall(output.Item);
}

/** Fetches everyone on the team, by name. */
export async function listMembers(): Promise<TeamMember[]> {
    const members = (await queryPartition(TEAM_MEMBER_TYPE)) as TeamMember[];
    return members.sort((a, b) => a.displayName.localeCompare(b.displayName));
}

/** Fetches every task, open and done. Done tasks expire, so the table stays small. */
export async function listTasks(): Promise<TeamTask[]> {
    return (await queryPartition(TEAM_TASK_TYPE)) as TeamTask[];
}

/** Fetches every project, by name. */
export async function listProjects(): Promise<TeamProject[]> {
    const projects = (await queryPartition(TEAM_PROJECT_TYPE)) as TeamProject[];
    return projects.sort((a, b) => a.name.localeCompare(b.name));
}

/** Returns what the ids of all updates of a project start with. */
export const updatePrefix = (projectId: string) => `${projectId}_`;

/** Fetches the updates of a project, latest first. */
export async function listUpdates(projectId: string): Promise<ProjectUpdate[]> {
    const updates = (await queryPartition(
        TEAM_UPDATE_TYPE,
        updatePrefix(projectId),
    )) as ProjectUpdate[];
    return updates.reverse();
}

/** Fetches the latest updates of each of the projects, latest first. */
export async function listLatestUpdates(
    projectIds: string[],
    limit: number,
): Promise<ProjectUpdate[]> {
    const lists = await Promise.all(
        projectIds.map(async (id) => {
            const output = await dynamo.send(
                new QueryCommand({
                    TableName: teamTasksTable,
                    KeyConditionExpression: '#type = :type AND begins_with(id, :prefix)',
                    ExpressionAttributeNames: { '#type': 'type' },
                    ExpressionAttributeValues: {
                        ':type': { S: TEAM_UPDATE_TYPE },
                        ':prefix': { S: updatePrefix(id) },
                    },
                    ScanIndexForward: false,
                    Limit: limit,
                }),
            );
            return (output.Items ?? []).map((i) => unmarshall(i) as ProjectUpdate);
        }),
    );
    return lists.flat().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Fetches an update, or throws a 404. */
export async function requireUpdate(id: string): Promise<ProjectUpdate> {
    const update = (await getItem(TEAM_UPDATE_TYPE, id)) as ProjectUpdate | undefined;
    if (!update) {
        throw new ApiError({ statusCode: 404, publicMessage: 'That update no longer exists' });
    }
    return update;
}

/** Fetches a project. Returns undefined for a task in no project or a deleted one. */
export async function getProject(id: string): Promise<TeamProject | undefined> {
    return id ? ((await getItem(TEAM_PROJECT_TYPE, id)) as TeamProject | undefined) : undefined;
}

/** Fetches a project, or throws a 404. */
export async function requireProject(id: string): Promise<TeamProject> {
    const project = await getProject(id);
    if (!project) {
        throw new ApiError({ statusCode: 404, publicMessage: 'That project no longer exists' });
    }
    return project;
}

/** Fetches someone on the team. */
export async function getMember(username: string): Promise<TeamMember | undefined> {
    return (await getItem(TEAM_MEMBER_TYPE, username)) as TeamMember | undefined;
}

/** Fetches someone on the team, or throws a 400 if they are not on it. */
export async function requireMember(username: string): Promise<TeamMember> {
    const member = await getMember(username);
    if (!member) {
        throw new ApiError({ statusCode: 400, publicMessage: 'That person is not on the team' });
    }
    return member;
}

/** Fetches a task, or throws a 404. */
export async function requireTask(id: string): Promise<TeamTask> {
    const task = (await getItem(TEAM_TASK_TYPE, id)) as TeamTask | undefined;
    if (!task) {
        throw new ApiError({ statusCode: 404, publicMessage: 'That task no longer exists' });
    }
    return task;
}

/** Saves any item of the team tasks table. */
export async function putItem(item: TeamMember | TeamProject | TeamTask | ProjectUpdate) {
    await dynamo.send(
        new PutItemCommand({
            TableName: teamTasksTable,
            Item: marshall(item, { removeUndefinedValues: true }),
        }),
    );
}

/** Deletes any item of the team tasks table. */
export async function deleteItem(type: string, id: string) {
    await dynamo.send(
        new DeleteItemCommand({ TableName: teamTasksTable, Key: marshall({ type, id }) }),
    );
}

/**
 * Returns the caller's role on the team. Site admins are always managers, so they can set
 * the team up. Throws a 403 for anyone who is neither an admin nor on the team.
 */
export async function requireTeam(username: string): Promise<TeamCaller & { name: string }> {
    const [user, member] = await Promise.all([getUser(username), getMember(username)]);
    if (!user.isAdmin && !member) {
        throw new ApiError({ statusCode: 403, publicMessage: 'You are not on the team' });
    }
    return {
        username,
        role: user.isAdmin || !member ? 'manager' : member.role,
        name: user.displayName || username,
    };
}

/** Like requireTeam, but throws a 403 unless the caller is a manager. */
export async function requireManager(username: string) {
    const me = await requireTeam(username);
    if (me.role !== 'manager') {
        throw new ApiError({ statusCode: 403, publicMessage: 'Only managers can do that' });
    }
    return me;
}
