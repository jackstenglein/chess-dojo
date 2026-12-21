import argparse
import datetime

import boto3


DEFAULT_SENSEI_USERNAME = 'google_108763076343237273295'
DEFAULT_GROUPS = ['Morphy', 'Steinitz', 'Capablanca', 'Alekhine']


def main():
    parser = argparse.ArgumentParser(
        description='Add a sensei to Sensei Review cohort scoreboards without adding them to the review queue.'
    )
    parser.add_argument('--stage', default='dev', choices=['dev', 'prod'])
    parser.add_argument('--sensei', default=DEFAULT_SENSEI_USERNAME, help='Dojo username of the sensei')
    parser.add_argument('--groups', nargs='+', default=DEFAULT_GROUPS, help='Cohort names to match (substring, case-insensitive)')
    parser.add_argument('--dry-run', action='store_true', help='Preview matching cohorts without writing to DynamoDB')
    args = parser.parse_args()

    db = boto3.resource('dynamodb')
    live_classes_table = db.Table(f'{args.stage}-live-classes')
    clubs_table = db.Table(f'{args.stage}-clubs')

    resp = live_classes_table.query(
        KeyConditionExpression='#t = :t',
        ExpressionAttributeNames={'#t': 'type'},
        ExpressionAttributeValues={':t': 'GAME_REVIEW_COHORT'},
    )
    cohorts = resp.get('Items', [])

    targets = [g.lower() for g in args.groups]
    matched = [
        c for c in cohorts
        if any(t in str(c.get('name', '')).lower() for t in targets)
    ]

    print(f'Found {len(matched)} matching cohorts in {args.stage}-live-classes:')
    now = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')

    for cohort in matched:
        cid = cohort['id']
        name = cohort.get('name', cid)
        senseis = list(cohort.get('senseis', []))
        if args.sensei not in senseis:
            senseis.append(args.sensei)

        print(f'  - {name} ({cid}): senseis={senseis}')
        if args.dry_run:
            continue

        live_classes_table.update_item(
            Key={'type': 'GAME_REVIEW_COHORT', 'id': cid},
            UpdateExpression='SET senseis = :senseis',
            ExpressionAttributeValues={':senseis': senseis},
        )

        club_resp = clubs_table.get_item(Key={'id': cid})
        club = club_resp.get('Item')
        if club:
            members = club.get('members', {})
            if args.sensei not in members:
                members[args.sensei] = {'username': args.sensei, 'joinedAt': now}
                clubs_table.update_item(
                    Key={'id': cid},
                    UpdateExpression='SET members = :members, memberCount = :count, updatedAt = :now, isGameReviewCohort = :isGrc',
                    ExpressionAttributeValues={
                        ':members': members,
                        ':count': len(members),
                        ':now': now,
                        ':isGrc': True,
                    },
                )
                print(f'    Added {args.sensei} to club {cid} (memberCount={len(members)})')
            elif not club.get('isGameReviewCohort'):
                clubs_table.update_item(
                    Key={'id': cid},
                    UpdateExpression='SET isGameReviewCohort = :isGrc, updatedAt = :now',
                    ExpressionAttributeValues={
                        ':isGrc': True,
                        ':now': now,
                    },
                )
                print(f'    Marked club {cid} with isGameReviewCohort=True')


if __name__ == '__main__':
    main()
