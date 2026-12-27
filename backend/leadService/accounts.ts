import { AttributeValue, QueryCommand } from '@aws-sdk/client-dynamodb';
import { unmarshall } from '@aws-sdk/util-dynamodb';
import { dojoCohorts } from '@jackstenglein/chess-dojo-common/src/database/cohort';
import { SignupAccount } from '@jackstenglein/chess-dojo-common/src/lead/admin';
import { dynamo, USER_TABLE } from '../directoryService/database';

/** Accounts that never picked a cohort are stored under this one. */
const NO_COHORT = 'NO_COHORT';

const ATTRIBUTES = [
    'username',
    'displayName',
    'email',
    'createdAt',
    'subscriptionStatus',
    'subscriptionTier',
];

type AccountItem = SignupAccount & { email?: string };

/** Emails are matched without case or surrounding spaces. */
export const emailKey = (email: string) => email.trim().toLowerCase();

const rank = (account: SignupAccount) =>
    account.subscriptionStatus === 'SUBSCRIBED'
        ? 2
        : account.subscriptionStatus === 'CANCELED'
          ? 1
          : 0;

/**
 * Maps each email to its account. When two accounts share an email, the paying one wins,
 * then the newest.
 */
export function accountsByEmail(items: AccountItem[]): Map<string, SignupAccount> {
    const byEmail = new Map<string, SignupAccount>();
    for (const { email, ...item } of items) {
        if (!email) continue;
        const account: SignupAccount = {
            ...item,
            subscriptionStatus: item.subscriptionStatus || 'NOT_SUBSCRIBED',
        };
        const key = emailKey(email);
        const other = byEmail.get(key);
        if (
            !other ||
            rank(account) > rank(other) ||
            (rank(account) === rank(other) && (account.createdAt ?? '') > (other.createdAt ?? ''))
        ) {
            byEmail.set(key, account);
        }
    }
    return byEmail;
}

async function cohortAccounts(cohort: string): Promise<AccountItem[]> {
    const names = Object.fromEntries(ATTRIBUTES.map((name) => [`#${name}`, name]));
    names['#cohort'] = 'dojoCohort';
    const items: AccountItem[] = [];
    let startKey: Record<string, AttributeValue> | undefined;
    do {
        const output = await dynamo.send(
            new QueryCommand({
                TableName: USER_TABLE,
                IndexName: 'CohortIdx',
                KeyConditionExpression: '#cohort = :cohort',
                ExpressionAttributeNames: names,
                ExpressionAttributeValues: { ':cohort': { S: cohort } },
                ProjectionExpression: ATTRIBUTES.map((name) => `#${name}`).join(', '),
                ExclusiveStartKey: startKey,
            }),
        );
        items.push(...(output.Items ?? []).map((item) => unmarshall(item) as AccountItem));
        startKey = output.LastEvaluatedKey;
    } while (startKey);
    return items;
}

/** Every account's email, subscription and username, read one cohort at a time in parallel. */
export async function listAccountsByEmail(): Promise<Map<string, SignupAccount>> {
    const pages = await Promise.all([...dojoCohorts, NO_COHORT].map(cohortAccounts));
    return accountsByEmail(pages.flat());
}
