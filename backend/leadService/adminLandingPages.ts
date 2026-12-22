import { QueryCommand, QueryCommandInput } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { isSiteContentAdmin } from '@jackstenglein/chess-dojo-common/src/database/user';
import {
    LANDING_PAGES,
    LandingPageKey,
    LandingPageResultsResponse,
    LandingSignup,
    SavedTacticsRun,
} from '@jackstenglein/chess-dojo-common/src/lead/admin';
import { APIGatewayProxyHandlerV2 } from 'aws-lambda';
import {
    ApiError,
    errToApiGatewayProxyResultV2,
    requireUserInfo,
    success,
} from '../directoryService/api';
import { dynamo, getUser } from '../directoryService/database';
import { emailKey, listAccountsByEmail } from './accounts';
import { TACTICS_RUN_HASH } from './tacticsRun';

const leadTable = `${process.env.stage}-leads`;

/** Where each landing page's sign-ups live: the live class page uses its own key. */
const HASH_KEYS: Record<LandingPageKey, string> = {
    TACTICS_ASSESSMENT: 'TACTICS_ASSESSMENT',
    RUSH_DEMO: 'RUSH_DEMO',
    LIVE_CLASS: 'SUBMITTED_LEAD',
    WC_PREDICTION: 'WC_PREDICTION',
    WC_RESULTS: 'WC_RESULTS',
};

/** Fields every record has, which the page shows in their own columns or not at all. */
const KEY_FIELDS = new Set(['hash', 'range', 'leadType', 'createdAt', 'email', 'attribution']);

async function queryAll(hash: string): Promise<Record<string, unknown>[]> {
    const items: Record<string, unknown>[] = [];
    let startKey: QueryCommandInput['ExclusiveStartKey'];
    do {
        const page = await dynamo.send(
            new QueryCommand({
                TableName: leadTable,
                KeyConditionExpression: '#hash = :hash',
                ExpressionAttributeNames: { '#hash': 'hash' },
                ExpressionAttributeValues: { ':hash': { S: hash } },
                ExclusiveStartKey: startKey,
            }),
        );
        items.push(...(page.Items ?? []).map((item) => unmarshall(item)));
        startKey = page.LastEvaluatedKey;
    } while (startKey);
    return items;
}

/** A stored lead as a sign-up row, newest first once sorted. */
export function toSignup(item: Record<string, unknown>): LandingSignup {
    const attribution = item.attribution as Record<string, string> | undefined;
    const details = Object.fromEntries(
        Object.entries(item).filter(([key]) => !KEY_FIELDS.has(key)),
    );
    return {
        email: typeof item.email === 'string' ? item.email : String(item.range),
        createdAt: typeof item.createdAt === 'string' ? item.createdAt : undefined,
        source: attribution?.utm_source,
        details,
    };
}

const newestFirst = (a: { createdAt?: string }, b: { createdAt?: string }) =>
    (b.createdAt ?? '').localeCompare(a.createdAt ?? '');

/**
 * The results of every landing page: sign-ups per page, newest first, and every
 * saved run of the tactics test, with the email of visitors who gave one.
 */
export async function landingPageResults(): Promise<LandingPageResultsResponse> {
    const [accounts, runs, ...pages] = await Promise.all([
        listAccountsByEmail(),
        queryAll(TACTICS_RUN_HASH),
        ...LANDING_PAGES.map(({ key }) => queryAll(HASH_KEYS[key])),
    ]);
    const withAccount = (signup: LandingSignup): LandingSignup => {
        const account = accounts.get(emailKey(signup.email));
        return account ? { ...signup, account } : signup;
    };
    const signups = Object.fromEntries(
        LANDING_PAGES.map(({ key }, index) => [
            key,
            pages[index].map(toSignup).map(withAccount).sort(newestFirst),
        ]),
    ) as LandingPageResultsResponse['signups'];

    const emails = new Map<string, string>();
    for (const lead of pages[0]) {
        if (typeof lead.visitorId === 'string' && typeof lead.email === 'string') {
            emails.set(lead.visitorId, lead.email);
        }
    }
    const tacticsRuns = (runs as unknown as SavedTacticsRun[])
        .map(({ ...run }) => {
            delete (run as Record<string, unknown>).hash;
            delete (run as Record<string, unknown>).range;
            return { ...run, email: emails.get(run.visitorId) };
        })
        .sort(newestFirst);

    return { generatedAt: new Date().toISOString(), signups, tacticsRuns };
}

/** Handles GET /admin/landing-pages. Admins and junior admins only. */
export const handler: APIGatewayProxyHandlerV2 = async (event) => {
    try {
        const { username } = requireUserInfo(event);
        const caller = await getUser(username);
        if (!isSiteContentAdmin(caller)) {
            throw new ApiError({
                statusCode: 403,
                publicMessage: 'You must be an admin to perform this action',
            });
        }
        return success(await landingPageResults());
    } catch (err) {
        return errToApiGatewayProxyResultV2(err);
    }
};
