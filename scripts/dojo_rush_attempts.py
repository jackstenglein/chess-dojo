import csv
import statistics
import time

import boto3
from botocore.exceptions import ClientError

db = boto3.resource('dynamodb')
results_table = db.Table('prod-puzzle-rush-results')

OUTPUT = 'dojo_rush_attempts.csv'
USER_BATCH_SIZE = 100


def scan_scores():
    """Returns solved-puzzle counts for every saved run, grouped by username.

    A run's score is its correctCount. Each saved run is one attempt.
    """
    scores_by_user = {}
    start_key = None
    scanned = 0

    while True:
        kwargs = {'ProjectionExpression': 'username, correctCount'}
        if start_key is not None:
            kwargs['ExclusiveStartKey'] = start_key

        res = call_with_backoff(lambda: results_table.scan(**kwargs))
        for item in res.get('Items', []):
            username = item.get('username')
            score = item.get('correctCount')
            if not username or score is None:
                continue
            scores_by_user.setdefault(username, []).append(int(score))

        scanned += res.get('ScannedCount', 0)
        print(f'Scanned {scanned} runs across {len(scores_by_user)} users')
        start_key = res.get('LastEvaluatedKey')
        if start_key is None:
            break

    return scores_by_user


def load_users(usernames):
    """Returns displayName and dojoCohort for each username that still exists."""
    users = {}
    names = list(usernames)

    for i in range(0, len(names), USER_BATCH_SIZE):
        batch = names[i:i + USER_BATCH_SIZE]
        request = {
            'prod-users': {
                'Keys': [{'username': username} for username in batch],
                'ProjectionExpression': 'username, displayName, dojoCohort',
            }
        }

        while request:
            response = call_with_backoff(lambda: db.batch_get_item(RequestItems=request))
            for item in response.get('Responses', {}).get('prod-users', []):
                users[item['username']] = item
            request = response.get('UnprocessedKeys') or None

    return users


def call_with_backoff(operation):
    for attempt in range(8):
        try:
            return operation()
        except ClientError as err:
            code = err.response.get('Error', {}).get('Code', '')
            if code not in (
                'ProvisionedThroughputExceededException',
                'ThrottlingException',
                'RequestLimitExceeded',
            ):
                raise
            time.sleep(2 ** attempt)
    raise RuntimeError('DynamoDB request was throttled too many times')


def format_median(scores):
    value = statistics.median(scores)
    if value == int(value):
        return int(value)
    return value


def main():
    scores_by_user = scan_scores()
    users = load_users(scores_by_user.keys())

    rows = []
    for username, scores in scores_by_user.items():
        user = users.get(username, {})
        rows.append([
            username,
            user.get('displayName', ''),
            user.get('dojoCohort', ''),
            max(scores),
            format_median(scores),
            len(scores),
        ])

    rows.sort(key=lambda row: (-row[3], -row[4], -row[5], row[0]))

    with open(OUTPUT, 'w', newline='') as f:
        writer = csv.writer(f)
        writer.writerow([
            'username',
            'display name',
            'cohort',
            'high score',
            'median score',
            'number of attempts',
        ])
        writer.writerows(rows)

    print(f'Wrote {len(rows)} users to {OUTPUT}')


if __name__ == '__main__':
    main()
