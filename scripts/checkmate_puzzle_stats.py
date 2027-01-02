import argparse
import csv
from collections import defaultdict
from decimal import Decimal
from statistics import mean, median

import boto3


COHORTS = [
    '0-300',
    '300-400',
    '400-500',
    '500-600',
    '600-700',
    '700-800',
    '800-900',
    '900-1000',
    '1000-1100',
    '1100-1200',
    '1200-1300',
    '1300-1400',
    '1400-1500',
    '1500-1600',
    '1600-1700',
    '1700-1800',
    '1800-1900',
    '1900-2000',
    '2000-2100',
    '2100-2200',
    '2200-2300',
    '2300-2400',
    '2400+',
]


def to_float(val, default=0.0):
    if val is None:
        return default
    if isinstance(val, Decimal):
        return float(val)
    return float(val)


def trimmed_mean(sorted_vals, trim_frac=0.10):
    n = len(sorted_vals)
    if n == 0:
        return 0.0
    k = int(n * trim_frac)
    if 2 * k >= n:
        return mean(sorted_vals)
    return mean(sorted_vals[k : n - k])


def percentile(sorted_vals, p):
    if not sorted_vals:
        return 0.0
    idx = (len(sorted_vals) - 1) * p
    lo = int(idx)
    hi = min(lo + 1, len(sorted_vals) - 1)
    frac = idx - lo
    return sorted_vals[lo] * (1.0 - frac) + sorted_vals[hi] * frac


def scan_users(table_name):
    db = boto3.resource('dynamodb')
    table = db.Table(table_name)
    items = []
    scan_kwargs = {
        'ProjectionExpression': 'username, displayName, dojoCohort, puzzles',
        'FilterExpression': 'attribute_exists(puzzles)',
    }
    resp = table.scan(**scan_kwargs)
    items.extend(resp.get('Items', []))
    while 'LastEvaluatedKey' in resp:
        resp = table.scan(ExclusiveStartKey=resp['LastEvaluatedKey'], **scan_kwargs)
        items.extend(resp.get('Items', []))
    return items


def main():
    parser = argparse.ArgumentParser(
        description='Read-only cohort calibration stats for Checkmate Puzzles from DynamoDB users table.'
    )
    parser.add_argument('--stage', default='dev', choices=['dev', 'prod'])
    parser.add_argument('--theme', default='mate', help="Puzzle theme key in user.puzzles (default: 'mate')")
    parser.add_argument('--min-plays', type=int, default=20, help='Minimum plays to include a user (default: 20)')
    parser.add_argument(
        '--max-rd',
        type=float,
        default=100.0,
        help='Maximum ratingDeviation to include a user (default: 100.0; set high e.g. 999 to include provisional)',
    )
    parser.add_argument('--trim', type=float, default=0.10, help='Trim fraction for trimmed mean (default: 0.10)')
    parser.add_argument('--csv', help='Optional path to export cohort summary CSV')
    args = parser.parse_args()

    table_name = f'{args.stage}-users'
    users = scan_users(table_name)

    by_cohort = defaultdict(list)
    total_with_theme = 0
    total_qualified = 0

    for u in users:
        cohort = u.get('dojoCohort')
        puzzles = u.get('puzzles') or {}
        overview = puzzles.get(args.theme)
        if not overview:
            continue
        total_with_theme += 1

        plays = int(to_float(overview.get('plays'), 0))
        rd = to_float(overview.get('ratingDeviation'), 350.0)
        rating = to_float(overview.get('rating'), 0.0)

        if plays < args.min_plays or rd > args.max_rd or rating <= 0:
            continue
        if cohort not in COHORTS:
            continue

        total_qualified += 1
        by_cohort[cohort].append(
            {
                'username': u.get('username', ''),
                'displayName': u.get('displayName', ''),
                'rating': rating,
                'rd': rd,
                'plays': plays,
            }
        )

    print(f'Table: {table_name} | Theme: {args.theme}')
    print(f'Users with puzzles: {len(users)} | With theme "{args.theme}": {total_with_theme}')
    print(f'Qualified (plays >= {args.min_plays}, RD <= {args.max_rd}): {total_qualified}\n')

    header = '| Cohort | N | Mean | Trimmed Mean | Median | P25 | P75 | Min-Max | Avg Plays |'
    sep = '| --- | ---: | ---: | ---: | ---: | ---: | ---: | :---: | ---: |'
    print(header)
    print(sep)

    csv_rows = []
    for cohort in COHORTS:
        rows = by_cohort[cohort]
        if not rows:
            print(f'| {cohort} | 0 | - | - | - | - | - | - | - |')
            csv_rows.append(
                {
                    'cohort': cohort,
                    'n': 0,
                    'mean': '',
                    'trimmed_mean': '',
                    'median': '',
                    'p25': '',
                    'p75': '',
                    'min': '',
                    'max': '',
                    'avg_plays': '',
                }
            )
            continue

        ratings = sorted(r['rating'] for r in rows)
        avg_plays = mean(r['plays'] for r in rows)
        m = mean(ratings)
        tm = trimmed_mean(ratings, args.trim)
        med = median(ratings)
        p25 = percentile(ratings, 0.25)
        p75 = percentile(ratings, 0.75)

        print(
            f'| {cohort} | {len(rows)} | {m:.1f} | {tm:.1f} | {med:.1f} | '
            f'{p25:.1f} | {p75:.1f} | {ratings[0]:.0f}-{ratings[-1]:.0f} | {avg_plays:.1f} |'
        )
        csv_rows.append(
            {
                'cohort': cohort,
                'n': len(rows),
                'mean': round(m, 2),
                'trimmed_mean': round(tm, 2),
                'median': round(med, 2),
                'p25': round(p25, 2),
                'p75': round(p75, 2),
                'min': round(ratings[0], 1),
                'max': round(ratings[-1], 1),
                'avg_plays': round(avg_plays, 1),
            }
        )

    if args.csv:
        with open(args.csv, 'w', newline='', encoding='utf-8') as f:
            writer = csv.DictWriter(f, fieldnames=list(csv_rows[0].keys()))
            writer.writeheader()
            writer.writerows(csv_rows)
        print(f'\nWrote cohort summary CSV to {args.csv}')


if __name__ == '__main__':
    main()
