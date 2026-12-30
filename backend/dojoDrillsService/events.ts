import { BatchWriteItemCommand, WriteRequest } from '@aws-sdk/client-dynamodb';
import { marshall } from '@aws-sdk/util-dynamodb';
import {
    DojoDrillsEvent,
    recordDojoDrillsEventsSchema,
} from '@jackstenglein/chess-dojo-common/src/dojoDrills/api';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    parseBody,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { dynamo, getUser } from '../directoryService/database';
import { EventRow } from './statsCore';

/** Every recorded event, by UTC day. */
export const dojoDrillsEventsTable = `${process.env.stage}-dojo-drills-events`;

/** How long after it happened an event is still filed under its own time (e.g. sent on the next visit). */
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

/** How many times rows that DynamoDB did not take are sent again. */
const WRITE_TRIES = 4;

/** What is saved with the player's cohort: everything with a result. */
const RESULTS: DojoDrillsEvent['type'][] = ['puzzle', 'setEnd', 'run'];

/** Returns the member's cohort, or undefined if they have no profile yet. */
async function getCohort(username: string): Promise<string | undefined> {
    try {
        return (await getUser(username)).dojoCohort;
    } catch (err) {
        if (err instanceof ApiError && err.statusCode === 404) return undefined;
        throw err;
    }
}

/** A row of the events table. */
type StoredEvent = EventRow & { sk: string };

/**
 * Turns an event into a row. An event dated in the future or long ago (a wrong clock) is
 * filed under the current time. A result is saved with the player's cohort.
 */
export function toRow(
    { id, ...event }: DojoDrillsEvent,
    username: string,
    now: Date,
    cohort?: string,
): StoredEvent {
    const age = now.getTime() - Date.parse(event.at);
    const at = age < 0 || age > MAX_AGE_MS ? now.toISOString() : new Date(event.at).toISOString();
    // The key uses the id, not the time, so an event sent twice on the same day is saved once.
    return {
        ...event,
        ...(cohort && RESULTS.includes(event.type) ? { cohort } : {}),
        at,
        username,
        day: at.slice(0, 10),
        sk: `${username}#${id}`,
    };
}

/**
 * Handles POST /dojo-drills/events. Saves what the calling member did in Dojo Drills.
 * @param event The API Gateway proxy event.
 * @returns How many events were saved.
 */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const { username } = requireUserInfo(event);
        const request = parseBody(event, recordDojoDrillsEventsSchema);
        const now = new Date();
        const cohort = request.events.some((e) => RESULTS.includes(e.type))
            ? await getCohort(username)
            : undefined;
        const rows = new Map(
            request.events
                .map((e) => toRow(e, username, now, cohort))
                .map((r) => [`${r.day}${r.sk}`, r]),
        );

        let left: WriteRequest[] = [...rows.values()].map((row) => ({
            PutRequest: { Item: marshall(row, { removeUndefinedValues: true }) },
        }));
        for (let i = 0; left.length > 0; i++) {
            if (i === WRITE_TRIES) throw new Error(`${left.length} events were not saved`);
            if (i > 0) await new Promise((resolve) => setTimeout(resolve, 100 * 2 ** i));
            const output = await dynamo.send(
                new BatchWriteItemCommand({ RequestItems: { [dojoDrillsEventsTable]: left } }),
            );
            left = output.UnprocessedItems?.[dojoDrillsEventsTable] ?? [];
        }
        return success({ saved: rows.size });
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
