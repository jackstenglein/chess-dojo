"""View, add or remove Reader material for one active training plan task.

Run from the repository root with Python 3, boto3 and your AWS profile.

    python3 scripts/assign_task_material.py show TASK_ID
    python3 scripts/assign_task_material.py add TASK_ID COURSE_ID [PART_2 ...] --position 1
    python3 scripts/assign_task_material.py remove TASK_ID COURSE_ID [PART_2 ...]

Use the task ID for the intended cohort edition and the bare course IDs from
the Dojo Reader course list. Positions start at 1 and include folders. Omit
--position to append.

Check the proposed changes, then repeat add or remove with --apply. If the
chapter count will no longer match a cohort's target, pass --allow-count-mismatch
to accept the change. Preview again after a concurrent edit.

Commands use the dev tables by default. To use production tables, put
--env prod before the command.
"""

import argparse
from collections import Counter
from dataclasses import dataclass, field
import json
import sys


ALL_COHORTS = 'ALL_COHORTS'
# Requirement fields in backend/database/requirement.go can be absent on older rows.
TASK_FIELDS = set("""
    status id category name shortName dailyName description freeDescription counts startCount
    numberOfCohorts unitScore unitScoreOverride totalScore videoUrls positions scoreboardDisplay
    progressBarSuffix updatedAt sortPriority expirationDays isFree blockers atomic expectedMinutes
    subscriptionTiers material
""".split())
# String.trim in the Reader uses ECMAScript whitespace, including the BOM.
READER_WHITESPACE = ('\t\n\v\f\r \xa0\u1680\u2000\u2001\u2002\u2003\u2004\u2005\u2006'
                     '\u2007\u2008\u2009\u200a\u2028\u2029\u202f\u205f\u3000\ufeff')


def study_link(course_id):
    return {'kind': 'COURSE', 'courseType': 'STUDY', 'courseId': course_id}


def source_key(entry):
    """Return the table suffix, partition key and sort key, or None for unknown entries."""
    if isinstance(entry, dict):
        if entry.get('kind') == 'COURSE' and entry.get('courseType') and entry.get('courseId'):
            return ('courses', entry['courseType'], entry['courseId'])
        if entry.get('kind') == 'DIRECTORY' and entry.get('owner') and entry.get('directoryId'):
            return ('directories', entry['owner'], entry['directoryId'])
    return None


def member_access(course):
    if not course:
        return 'No such Dojo STUDY course. Check the course ID in the Reader course list first.'
    if course['type'] != 'STUDY':
        return 'Select a Dojo STUDY course in the Reader course list first.'
    if course.get('status') not in (None, '', 'PUBLISHED'):
        return 'Publish the course to the Members audience first.'
    if course.get('includedWithSubscription') is not True:
        return 'Include the course with the training-plan subscription first.'
    return None


def changed_material(before, sources, action, ids, position):
    if action == 'show':
        return before
    if not ids or len(ids) != len(set(ids)):
        raise ValueError('List each course ID once.')
    keys = {source_key(entry) for entry in before}
    requested = [('courses', 'STUDY', course_id) for course_id in ids]
    if action == 'remove':
        for key in requested:
            if key not in keys:
                raise ValueError(f'STUDY/{key[2]} is absent. Run show to check the task and course IDs.')
        return [entry for entry in before if source_key(entry) not in requested]
    if action != 'add':
        raise ValueError(f'Unknown command {action}.')
    position = len(before) + 1 if position is None else position
    if not 1 <= position <= len(before) + 1:
        raise ValueError(f'Choose a position from 1 to {len(before) + 1}.')
    for key in requested:
        if key in keys:
            raise ValueError(f'STUDY/{key[2]} is already in the task. To move it, remove it first.')
        problem = member_access(sources.get(key))
        if problem:
            raise ValueError(f'{key[2]}: {problem}')
    return before[:position - 1] + [study_link(course_id) for course_id in ids] + before[position - 1:]


def workbook_size(task):
    if task.get('numberOfCohorts') != 1:
        return None
    counts = task.get('counts') or {}
    targets = [v for k, v in counts.items() if k != ALL_COHORTS]
    start = task.get('startCount') or 0
    if start <= 0 and len(set(targets)) <= 1:
        return None
    return max(targets, default=counts.get(ALL_COHORTS, 0)) - start


def course_size(course):
    return sum(
        1 for chapter in course.get('chapters') or []
        for module in (chapter or {}).get('modules') or []
        for pgn in (module or {}).get('pgns') or []
        if isinstance(pgn, str) and pgn.strip(READER_WHITESPACE)
    )


@dataclass
class Book:
    chapters: int = 0
    owner_games: Counter = field(default_factory=Counter)
    notes: list = field(default_factory=list)
    unavailable: bool = False
    unknown: bool = False

    def size(self, owner):
        return self.chapters + self.owner_games[owner]


def read_book(material, sources):
    book = Book()
    for entry in material:
        key = source_key(entry)
        if key is None:
            book.unknown = True
            book.notes.append('An unrecognized material entry prevents an exact Reader preview.')
            continue
        table, partition, source_id = key
        source = sources.get(key)
        if not source:
            book.unavailable = True
            book.notes.append(f'Members cannot open the book. {partition}/{source_id} is missing.')
        elif table == 'courses':
            book.chapters += course_size(source)
            if source.get('status') not in (None, '', 'PUBLISHED'):
                if partition != 'MEMBER':
                    book.unavailable = True
                book.notes.append(f'Members cannot open the unpublished {partition}/{source_id}'
                                  + (' unless they own it.' if partition == 'MEMBER' else '.'))
            elif partition != 'MEMBER' and source.get('includedWithSubscription') is not True:
                book.notes.append(f'Only members who purchased {partition}/{source_id} can open this book.')
        else:
            if source.get('visibility') != 'PUBLIC':
                book.notes.append(f'The book opens only for members with access to folder {partition}/{source_id}.')
            for item_id in source['itemIds']:
                item = source['items'].get(item_id)
                if item and item['type'] == 'OWNED_GAME':
                    metadata = item['metadata']
                    owner = metadata['owner']
                    book.owner_games[owner] += 1
                    if metadata.get('unlisted') and owner != partition:
                        book.unknown = True
                        book.notes.append(f'Access to unlisted folder games can change the count for {owner}.')
    return book


def cohort_names(task):
    def order(cohort):
        lower = cohort.split('-')[0].rstrip('+')
        return (int(lower) if lower.isdecimal() else sys.maxsize, cohort)
    return sorted(task.get('counts') or {}, key=order)


def cohort_label(cohort, task):
    if cohort == ALL_COHORTS:
        return 'All other cohorts' if len(task['counts']) > 1 else 'All cohorts'
    return cohort


def describe_book(book, material, task, expected):
    if not material:
        return ['Members see no study material and have no Reader Done action for this task.']
    lines = list(dict.fromkeys(book.notes))
    if book.unavailable or book.unknown:
        return lines
    for owner in [None, *sorted(book.owner_games)]:
        count = book.size(owner)
        audience = 'Subscribed members' if not book.owner_games else 'Other subscribed members'
        if owner is not None:
            audience = f'Game owner {owner}'
        noun = 'chapter' if count == 1 else 'chapters'
        lines.append(f'{audience} with book access: {count} readable {noun}.')
        if count == expected:
            lines.append(f'The chapter count matches the target of {expected}.')
            for cohort in cohort_names(task):
                visible = max(0, min(count, task['counts'][cohort] - (task.get('startCount') or 0)))
                label = cohort_label(cohort, task)
                verb = 'see' if cohort == ALL_COHORTS else 'sees'
                noun = 'chapter' if visible == 1 else 'chapters'
                lines.append(f'  {label} {verb} the first {visible} {noun}.')
        else:
            mismatch = f' The target calls for {expected} chapters.' if expected is not None else ''
            lines.append(f'These members see the whole book.{mismatch}')
        if count == 0:
            lines.append('There are no chapters to mark Done.')
        elif count == expected or not (task.get('progressBarSuffix') or '').strip(READER_WHITESPACE):
            lines.append('Done counts a chapter toward the task until the cohort target is reached.')
        else:
            lines.append('Done marks a chapter but does not increase the task count.')
    return lines


def material_lines(material, sources):
    lines = []
    for i, entry in enumerate(material, 1):
        key = source_key(entry)
        if key:
            table, partition, source_id = key
            label = (sources.get(key) or {}).get('name', '')
            ref = ('Folder ' if table == 'directories' else '') + f'{partition}/{source_id}'
            lines.append(f'  {i}. {ref}' + (f' ({label})' if label else ''))
        else:
            lines.append(f'  {i}. {json.dumps(entry, default=str, ensure_ascii=False)}')
    return lines or ['  (empty)']


@dataclass
class Plan:
    after: list
    text: str
    breaks_match: bool
    unknown_match: bool


def plan_material(task, sources, action, ids=(), position=None):
    """Plan the change from snapshots without reading tables or modifying inputs."""
    before = task.get('material')
    if before is None:
        before = []
    if not isinstance(before, list):
        raise ValueError('Expected an ordered material list. Check the stored task first.')
    after = changed_material(before, sources, action, ids, position)
    expected = workbook_size(task)
    old_book = read_book(before, sources)
    new_book = old_book if action == 'show' else read_book(after, sources)
    owners = {None, *old_book.owner_games, *new_book.owner_games}
    breaks_match = bool(before) and not old_book.unavailable and any(
        old_book.size(owner) == expected and (not after or new_book.size(owner) != expected)
        for owner in owners
    )
    unknown_match = expected is not None and before != after and (old_book.unknown or new_book.unknown)
    cohorts = ', '.join(cohort_label(c, task) for c in cohort_names(task)) or '(none)'
    lines = [f'Task: {task["name"]} ({task["id"]})', f'Cohorts: {cohorts}', 'Before:']
    lines += material_lines(before, sources)
    lines += describe_book(old_book, before, task, expected)
    if action != 'show':
        lines += ['After:'] + material_lines(after, sources)
        lines += describe_book(new_book, after, task, expected)
        if unknown_match:
            lines.append('Cannot verify the chapter-count match. Resolve the material above before applying.')
        elif breaks_match:
            lines.append('This change breaks a cohort chapter-count match. Applying requires --allow-count-mismatch.')
    return Plan(after, '\n'.join(lines), breaks_match, unknown_match)


def snapshot_condition(row, fields):
    """Match stored values exactly. Missing, null and empty values are distinct."""
    names, values, tests = {}, {}, []
    for i, name in enumerate(sorted(fields)):
        alias, token = f'#f{i}', f':v{i}'
        names[alias] = name
        if name in row:
            values[token] = row[name]
            tests.append(f'{alias} = {token}')
        else:
            tests.append(f'attribute_not_exists({alias})')
    result = {'ConditionExpression': ' AND '.join(tests), 'ExpressionAttributeNames': names}
    if values:
        result['ExpressionAttributeValues'] = values
    return result


def item_key(table, partition, source_id):
    return {'type' if table == 'courses' else 'owner': partition, 'id': source_id}


def write_plan(db, env, task, sources, after):
    # Legacy scripts can replace a row without advancing its revision.
    update = snapshot_condition(task, task.keys() | TASK_FIELDS)
    material = next(k for k, v in update['ExpressionAttributeNames'].items() if v == 'material')
    update['ExpressionAttributeValues'][':after'] = after
    update.update(TableName=f'{env}-requirements', Key={'status': 'ACTIVE', 'id': task['id']},
                  UpdateExpression=f'SET {material} = :after')
    items = [{'Update': update}]
    for (table, partition, source_id), source in sources.items():
        fields = {'id', 'status', 'includedWithSubscription', 'chapters', 'name', 'revision'}
        if table == 'directories':
            fields = {'id', 'items', 'itemIds', 'visibility', 'name'}
        check = snapshot_condition(source or {}, fields if source else {'id'})
        check.update(TableName=f'{env}-{table}', Key=item_key(table, partition, source_id))
        items.append({'ConditionCheck': check})
    if len(items) > 100:
        raise ValueError('Too many sources for one DynamoDB transaction (maximum 99 plus the task).')
    db.transact_write_items(TransactItems=items)


def parse_args(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter,
                                     allow_abbrev=False)
    parser.add_argument('--env', choices=('dev', 'prod'), default='dev')
    commands = parser.add_subparsers(dest='action', required=True)
    for verb in ('show', 'add', 'remove'):
        command = commands.add_parser(verb, allow_abbrev=False)
        command.add_argument('task_id')
        if verb == 'show':
            continue
        command.add_argument('ids', nargs='+', metavar='COURSE_ID')
        if verb == 'add':
            command.add_argument('--position', type=int, help='1-based material position (default: append)')
        command.add_argument('--apply', action='store_true', help='Write the displayed change')
        command.add_argument('--allow-count-mismatch', action='store_true', help='Accept losing a chapter-count match')
    return parser.parse_args(argv)


def connect():
    import boto3
    return boto3.resource('dynamodb').meta.client


def run(args, connect_db=connect):
    env = args.env
    print(f'Environment: {env} ({env}-requirements, {env}-courses, {env}-directories)', flush=True)
    db = connect_db()
    task = db.get_item(TableName=f'{env}-requirements', Key={'status': 'ACTIVE', 'id': args.task_id},
                       ConsistentRead=True).get('Item')
    if not task:
        raise ValueError(f'No active task {args.task_id}. Check the task ID and environment.')
    ids = getattr(args, 'ids', [])
    entries = task.get('material') or []
    if not isinstance(entries, list):
        raise ValueError('Expected an ordered material list. Check the stored task first.')
    keys = [source_key(entry) for entry in entries] + [('courses', 'STUDY', i) for i in ids]
    sources = {}
    for key in dict.fromkeys(keys):
        if key:
            sources[key] = db.get_item(TableName=f'{env}-{key[0]}', Key=item_key(*key),
                                       ConsistentRead=True).get('Item')
    plan = plan_material(task, sources, args.action, ids, getattr(args, 'position', None))
    print(plan.text, flush=True)
    if args.action == 'show':
        return
    if not args.apply:
        if plan.unknown_match:
            print('Dry run. This change cannot be applied until the chapter count is known.')
        else:
            flags = '--apply --allow-count-mismatch' if plan.breaks_match else '--apply'
            print(f'Dry run. Pass {flags} to write.')
        return
    if plan.unknown_match:
        raise ValueError('The effect on cohort chapter counts is unknown. Check the material first.')
    if plan.breaks_match and not args.allow_count_mismatch:
        raise ValueError('Review the loss of the chapter-count match and pass --allow-count-mismatch to accept it.')
    write_plan(db, env, task, sources, plan.after)
    print('Applied. Only the task material was updated.')


if __name__ == '__main__':
    args = parse_args()
    try:
        run(args)
    except (ValueError, ImportError) as exc:
        sys.exit(str(exc))
    except Exception as exc:
        from botocore.exceptions import BotoCoreError, ClientError
        if isinstance(exc, ClientError):
            response = exc.response
            reasons = [r.get('Code') for r in response.get('CancellationReasons', [])]
            if ('ConditionalCheckFailed' in reasons or 'TransactionConflict' in reasons
                    or response['Error']['Code'] == 'TransactionConflictException'):
                sys.exit('The task or a source changed. Review a fresh dry run before applying.')
        if isinstance(exc, (BotoCoreError, ClientError)):
            sys.exit(str(exc))
        raise
