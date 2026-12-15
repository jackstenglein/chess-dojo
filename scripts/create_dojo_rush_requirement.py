import argparse
import datetime
from decimal import Decimal
import json

import boto3


DOJO_RUSH_REQUIREMENT_ID = 'c37efdff-1b0c-415d-a311-6ff6aaedfebe'

DOJO_RUSH_COHORT_TARGETS = {
    '0-300': 7,
    '300-400': 8,
    '400-500': 9,
    '500-600': 10,
    '600-700': 11,
    '700-800': 12,
    '800-900': 13,
    '900-1000': 14,
    '1000-1100': 15,
    '1100-1200': 16,
    '1200-1300': 17,
    '1300-1400': 18,
    '1400-1500': 19,
    '1500-1600': 20,
    '1600-1700': 21,
    '1700-1800': 22,
    '1800-1900': 23,
    '1900-2000': 24,
    '2000-2100': 25,
    '2100-2200': 26,
    '2200-2300': 28,
    '2300-2400': 29,
    '2400+': 30,
}

DESCRIPTION = (
    "Reach your cohort's target score on Dojo Rush (10 minutes, 3 strikes). "
    'Progress updates automatically when you finish a Dojo Rush run and carries over across cohorts.'
)


def build_requirement(sort_priority: str) -> dict:
    updated_at = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    return {
        'id': DOJO_RUSH_REQUIREMENT_ID,
        'status': 'ACTIVE',
        'category': 'Tactics',
        'name': 'Dojo Rush',
        'shortName': 'Dojo Rush',
        'dailyName': 'Dojo Rush',
        'description': DESCRIPTION,
        'freeDescription': DESCRIPTION,
        'counts': DOJO_RUSH_COHORT_TARGETS,
        'startCount': 0,
        'numberOfCohorts': 1,
        'unitScore': Decimal('0'),
        'unitScoreOverride': {},
        'totalScore': Decimal('1'),
        'videoUrls': [],
        'scoreboardDisplay': 'PROGRESS_BAR',
        'progressBarSuffix': 'Puzzles',
        'updatedAt': updated_at,
        'sortPriority': sort_priority,
        'expirationDays': -1,
        'isFree': True,
        'atomic': False,
        'expectedMinutes': 10,
    }


def main():
    parser = argparse.ArgumentParser(
        description='Create or update the Dojo Rush Training Plan requirement in DynamoDB.'
    )
    parser.add_argument(
        '--table',
        default='dev-requirements',
        help='DynamoDB requirements table name (default: dev-requirements)',
    )
    parser.add_argument(
        '--sort-priority',
        default='2.5',
        help='Sort priority within the Tactics category (default: 2.5)',
    )
    parser.add_argument(
        '--dry-run',
        action='store_true',
        help='Print the requirement item without writing to DynamoDB',
    )
    args = parser.parse_args()

    item = build_requirement(args.sort_priority)
    if args.dry_run:
        print(json.dumps(item, indent=2, default=str))
        return

    db = boto3.resource('dynamodb')
    table = db.Table(args.table)
    table.put_item(Item=item)
    print(f"Put Dojo Rush requirement ({item['id']}) into table '{args.table}'.")


if __name__ == '__main__':
    main()
