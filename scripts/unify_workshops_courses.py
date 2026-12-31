#!/usr/bin/env python3
"""Unify shop workshops with live classes and replace includedWithSubscription.

Dry-run by default. Pass --apply to write to DynamoDB. AWS writes still need
explicit approval before this script is run with --apply.
"""

from __future__ import annotations

import argparse
import json
import os
import uuid
from copy import deepcopy
from typing import Any

import boto3

ALL_PAID_TIERS = ['BASIC', 'LECTURE', 'GAME_REVIEW']
WORKSHOP_TIERS = ['LECTURE', 'GAME_REVIEW']
DOJO_COHORTS = [
    '0-300', '300-400', '400-500', '500-600', '600-700', '700-800', '800-900',
    '900-1000', '1000-1100', '1100-1200', '1200-1300', '1300-1400', '1400-1500',
    '1500-1600', '1600-1700', '1700-1800', '1800-1900', '1900-2000', '2000-2100',
    '2100-2200', '2200-2300', '2300-2400', '2400+',
]

# Shop course name -> live class name. Existing shop course IDs are kept.
MERGE_PAIRS = [
    ('Learn to Play Blindfolded — Basic Board Visualization', 'Basic Board Visualization'),
    ('Endgame Fundamentals', 'Endgame Fundamentals'),
    ('The Tactical Nimzo', 'The Tactical Nimzo'),
    ('Calculation Training', 'Calculation Training'),
    ('Logical Chess Move by Move', 'Logical Chess Move by Move'),
    ('The Accelerated Dragon', 'The Accelerated Dragon'),
    ('Strategy for Beginners', 'Evaluation for Beginners'),
]


def cohorts_in_range(range_str: str) -> list[str]:
    parts = range_str.replace('+', '').split('-')
    min_cohort = int(parts[0]) if parts and parts[0] else 0
    max_cohort = float('inf')
    if len(parts) > 1:
        try:
            max_cohort = int(parts[1])
        except ValueError:
            max_cohort = float('inf')
    result = []
    for cohort in DOJO_COHORTS:
        compare = int(cohort.split('-')[0].split('+')[0])
        if compare >= min_cohort and compare < max_cohort:
            result.append(cohort)
    return result


def included_tiers_from_legacy(course: dict[str, Any]) -> list[str]:
    if course.get('includedWithSubscription') is True:
        return list(ALL_PAID_TIERS)
    return []


def migrate_included_tiers(course: dict[str, Any]) -> dict[str, Any]:
    updated = deepcopy(course)
    if 'includedTiers' not in updated:
        updated['includedTiers'] = included_tiers_from_legacy(course)
    # updated.pop('includedWithSubscription', None)
    return updated


def course_contains_url(course: dict[str, Any], url: str) -> bool:
    for chapter in course.get('chapters') or []:
        for module in chapter.get('modules') or []:
            if url in (module.get('videoUrls') or []):
                return True
    return False


def backfill_recordings(course: dict[str, Any], live_class: dict[str, Any]) -> int:
    added = 0
    chapters = course.setdefault('chapters', [])
    latest = next((chapter for chapter in chapters if chapter.get('name') == 'Latest recordings'), None)
    for recording in live_class.get('recordings') or []:
        url = recording.get('url')
        if not url or course_contains_url(course, url):
            continue
        if latest is None:
            latest = {'name': 'Latest recordings', 'modules': []}
            chapters.append(latest)
        latest.setdefault('modules', []).append(
            {
                'id': f"{live_class['id']}/{recording.get('date', '')}",
                'name': recording.get('title') or recording.get('date') or 'Recording',
                'type': 'VIDEO',
                'description': recording.get('description') or '',
                'postscript': '',
                'videoUrls': [url],
                'pgns': [],
                'coach': 'JESSE',
                'positions': [],
                'boardOrientation': 'white',
            }
        )
        added += 1
    return added


def lecture_to_course(lecture: dict[str, Any]) -> dict[str, Any]:
    recordings = sorted(lecture.get('recordings') or [], key=lambda item: item.get('date', ''))
    modules = []
    for recording in recordings:
        url = recording.get('url')
        if not url:
            continue
        modules.append(
            {
                'id': f"{lecture['id']}/{recording.get('date', '')}",
                'name': recording.get('title') or recording.get('date') or 'Recording',
                'type': 'VIDEO',
                'description': recording.get('description') or '',
                'videoUrls': [url],
            }
        )
    name = lecture.get('name') or ''
    cohort_range = lecture.get('cohortRange') or '0-2400+'
    return {
        'type': 'WORKSHOP',
        'id': str(uuid.uuid4()),
        'owner': '',
        'ownerDisplayName': lecture.get('teacher') or '',
        'name': name,
        'description': lecture.get('description') or name,
        'whatsIncluded': [f'{len(modules)} recordings of live workshop classes'],
        'color': 'None',
        'cohorts': cohorts_in_range(cohort_range),
        'cohortRange': cohort_range,
        'includedTiers': list(WORKSHOP_TIERS),
        'availableForFreeUsers': True,
        'liveClassId': lecture.get('id') or '',
        'purchaseIncludesLiveMeetings': False,
        'showOnLiveClassesPage': True,
        'teacher': lecture.get('teacher') or '',
        'tags': lecture.get('tags') or [],
        'imageUrl': lecture.get('imageUrl') or '',
        'chapters': [{'name': 'Recordings', 'modules': modules}],
        'purchaseOptions': [
            {
                'name': name,
                'fullPrice': min(max(len(modules), 1) * 1000, 10000),
                'currentPrice': 0,
            }
        ],
        'status': 'DRAFT',
    }


def apply_workshop_flags(course: dict[str, Any], live_class: dict[str, Any], meeting: dict[str, Any] | None) -> None:
    course['liveClassId'] = live_class['id']
    course['includedTiers'] = list(WORKSHOP_TIERS)
    course['purchaseIncludesLiveMeetings'] = False
    course['showOnLiveClassesPage'] = True
    course['teacher'] = live_class.get('teacher') or course.get('teacher') or ''
    course['tags'] = live_class.get('tags') or course.get('tags') or []
    if meeting:
        course['googleMeetNames'] = meeting.get('googleMeetNames') or []
        course['googleMeetIds'] = meeting.get('googleMeetIds') or []
        course['awsS3Folder'] = meeting.get('awsS3Folder') or ''
        course['playlistId'] = meeting.get('playlistId') or ''


def find_by_name(items: list[dict[str, Any]], name: str) -> dict[str, Any] | None:
    for item in items:
        if item.get('name') == name:
            return item
    return None


def scan_table(table) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    response = table.scan()
    items.extend(response.get('Items', []))
    while 'LastEvaluatedKey' in response:
        response = table.scan(ExclusiveStartKey=response['LastEvaluatedKey'])
        items.extend(response.get('Items', []))
    return items


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument('--stage', default=os.environ.get('stage', 'dev'))
    parser.add_argument('--apply', action='store_true')
    parser.add_argument('--lectures-json', default='')
    args = parser.parse_args()

    db = boto3.resource('dynamodb')
    courses_table = db.Table(f'{args.stage}-courses')
    live_table = db.Table(f'{args.stage}-live-classes')
    events_table = db.Table(f'{args.stage}-events')

    courses = scan_table(courses_table)
    live_classes = [item for item in scan_table(live_table) if item.get('type') == 'LECTURE']
    lectures_json = []
    lectures_path = args.lectures_json or f'backend/liveClassService/lectures-{args.stage}.json'
    if os.path.exists(lectures_path):
        with open(lectures_path, encoding='utf-8') as handle:
            lectures_json = json.load(handle)

    print(f'Scanned {len(courses)} courses and {len(live_classes)} LECTURE classes')

    migrated_courses = []
    for course in courses:
        migrated_courses.append(migrate_included_tiers(course))

    workshops = [course for course in migrated_courses if course.get('type') == 'WORKSHOP']
    claimed_live_ids: set[str] = set()

    for shop_name, live_name in MERGE_PAIRS:
        course = find_by_name(workshops, shop_name)
        live_class = find_by_name(live_classes, live_name)
        print(f'Merge {shop_name!r} <- {live_name!r}: course={bool(course)} live={bool(live_class)}')
        if not course or not live_class:
            continue
        meeting = find_by_name(lectures_json, live_name)
        apply_workshop_flags(course, live_class, meeting)
        added = backfill_recordings(course, live_class)
        print(f'  backfill {added} recordings onto {course["id"]}')
        claimed_live_ids.add(live_class['id'])

    for live_class in live_classes:
        if live_class['id'] in claimed_live_ids:
            continue
        existing = next((course for course in workshops if course.get('liveClassId') == live_class['id']), None)
        if existing:
            claimed_live_ids.add(live_class['id'])
            continue
        course = lecture_to_course(live_class)
        meeting = find_by_name(lectures_json, live_class.get('name', ''))
        apply_workshop_flags(course, live_class, meeting)
        migrated_courses.append(course)
        workshops.append(course)
        claimed_live_ids.add(live_class['id'])
        print(f'Create course {course["id"]} for live class {live_class.get("name")}')

    events = [item for item in scan_table(events_table) if item.get('type') == 'LECTURE_TIER']
    tagged_events = []
    for event in events:
        course = find_by_name(workshops, event.get('title', ''))
        live_class = find_by_name(live_classes, event.get('title', ''))
        if not course and live_class:
            course = next((item for item in workshops if item.get('liveClassId') == live_class['id']), None)
        if course:
            event = deepcopy(event)
            event['courseId'] = course['id']
            event['liveClassId'] = course.get('liveClassId', '')
            tagged_events.append(event)

    print(f'Tag {len(tagged_events)} lecture events')
    if not args.apply:
        print('Dry run only. Re-run with --apply after approving the AWS writes.')
        return

    for course in migrated_courses:
        courses_table.put_item(Item=course)

    for live_class in live_classes:
        course = next((item for item in workshops if item.get('liveClassId') == live_class['id']), None)
        meeting = find_by_name(lectures_json, live_class.get('name', ''))
        update = {
            'courseId': course['id'] if course else '',
            'googleMeetNames': (meeting or {}).get('googleMeetNames') or live_class.get('googleMeetNames') or [],
            'googleMeetIds': (meeting or {}).get('googleMeetIds') or live_class.get('googleMeetIds') or [],
            'awsS3Folder': (meeting or {}).get('awsS3Folder') or live_class.get('awsS3Folder') or '',
            'playlistId': (meeting or {}).get('playlistId') or live_class.get('playlistId') or '',
        }
        live_table.update_item(
            Key={'type': 'LECTURE', 'id': live_class['id']},
            UpdateExpression='SET courseId = :courseId, googleMeetNames = :googleMeetNames, googleMeetIds = :googleMeetIds, awsS3Folder = :awsS3Folder, playlistId = :playlistId',
            ExpressionAttributeValues={
                ':courseId': update['courseId'],
                ':googleMeetNames': update['googleMeetNames'],
                ':googleMeetIds': update['googleMeetIds'],
                ':awsS3Folder': update['awsS3Folder'],
                ':playlistId': update['playlistId'],
            },
        )

    for event in tagged_events:
        events_table.update_item(
            Key={'id': event['id']},
            UpdateExpression='SET courseId = :courseId, liveClassId = :liveClassId',
            ExpressionAttributeValues={
                ':courseId': event['courseId'],
                ':liveClassId': event['liveClassId'],
            },
        )
    print('Migration writes complete')


if __name__ == '__main__':
    main()
