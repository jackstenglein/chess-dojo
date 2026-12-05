import { InvokeCommand, LambdaClient } from '@aws-sdk/client-lambda';
import {
    APIGatewayProxyEventV2,
    APIGatewayProxyHandlerV2,
    APIGatewayProxyResultV2,
} from 'aws-lambda';
import {
    DiscordInteraction,
    parseAdminIds,
    respondToInteraction,
    TicketChannels,
    TicketJob,
    TicketRuntime,
} from './tickets';
import { verifyDiscordRequest } from './verify';

const lambda = new LambdaClient({});

/**
 * Receives Discord interaction webhooks. Discord must be acknowledged within 3 seconds,
 * so channel posts and GitHub issue creation are handed to the ticket worker.
 * @param event API Gateway HTTP API event.
 * @returns The Discord interaction callback.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    const body = rawBody(event);
    const valid = verifyDiscordRequest(
        body,
        header(event, 'x-signature-ed25519'),
        header(event, 'x-signature-timestamp'),
        process.env.discordPublicKey,
    );
    if (!valid) {
        return { statusCode: 401, body: 'invalid request signature' };
    }

    let interaction: DiscordInteraction;
    try {
        interaction = JSON.parse(body) as DiscordInteraction;
    } catch {
        return { statusCode: 400, body: 'invalid request body' };
    }

    const result = respondToInteraction(interaction, runtimeFromEnv());
    if (result.job) {
        try {
            await enqueue(result.job);
        } catch (error) {
            console.error('Failed to queue ticket work', error);
            return json({
                type: 4,
                data: {
                    content: 'Failed to submit the ticket. Please try again.',
                    flags: 64,
                },
            });
        }
    }
    return json(result.callback);
};

function runtimeFromEnv(): TicketRuntime {
    const channels: TicketChannels = {
        sensei: process.env.ticketSenseiChannelId ?? '',
        trainingProgram: process.env.ticketTrainingProgramChannelId ?? '',
        tech: process.env.ticketTechChannelId ?? '',
        techBug: process.env.ticketTechBugChannelId ?? '',
        mod: process.env.ticketModChannelId ?? '',
        publicTech: process.env.ticketPublicTechChannelId ?? '',
    };
    return {
        adminIds: parseAdminIds(process.env.ticketAdminIds),
        channels,
        randomInt: (exclusiveMax) => Math.floor(Math.random() * exclusiveMax),
    };
}

async function enqueue(job: TicketJob): Promise<void> {
    const functionName = process.env.ticketWorkerName;
    if (!functionName) {
        throw new Error('ticketWorkerName environment variable is not set');
    }
    await lambda.send(
        new InvokeCommand({
            FunctionName: functionName,
            InvocationType: 'Event',
            Payload: Buffer.from(JSON.stringify(job)),
        }),
    );
}

function rawBody(event: APIGatewayProxyEventV2): string {
    if (!event.body) return '';
    if (event.isBase64Encoded) return Buffer.from(event.body, 'base64').toString('utf8');
    return event.body;
}

function header(event: APIGatewayProxyEventV2, name: string): string | undefined {
    const match = Object.entries(event.headers ?? {}).find(([key]) => key.toLowerCase() === name);
    return match?.[1];
}

function json(body: unknown): APIGatewayProxyResultV2 {
    return {
        statusCode: 200,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
    };
}
