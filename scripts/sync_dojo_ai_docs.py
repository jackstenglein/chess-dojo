import argparse
import json
from pathlib import Path
import re

import boto3


REPO_ROOT = Path(__file__).resolve().parent.parent
EN_MESSAGES_PATH = REPO_ROOT / 'frontend' / 'messages' / 'en.json'
BOOKS_PATH = REPO_ROOT / 'frontend' / 'src' / 'app' / '[locale]' / '(scoreboard)' / 'learn' / 'books' / 'books.ts'


def extract_help_faqs() -> str:
    data = json.loads(EN_MESSAGES_PATH.read_text(encoding='utf-8'))
    help_section = data.get('help', {})
    lines = ['## ChessDojo Help & FAQs']

    def walk(obj, prefix=''):
        if isinstance(obj, dict):
            if 'title' in obj and 'content' in obj and isinstance(obj['title'], str):
                lines.append(f"\n### {obj['title']}\n{obj['content']}")
                return
            for k, v in obj.items():
                if k == 'chat':
                    continue
                walk(v, f'{prefix}.{k}' if prefix else k)
        elif isinstance(obj, list):
            for item in obj:
                walk(item, prefix)

    walk(help_section)
    return '\n'.join(lines)


def extract_books_summary() -> str:
    if not BOOKS_PATH.exists():
        return ''
    text = BOOKS_PATH.read_text(encoding='utf-8')
    titles = re.findall(r"title:\s*'([^']+)'", text)
    authors = re.findall(r"author:\s*'([^']+)'", text)
    lines = ['## Recommended ChessDojo Books (`/learn/books`)']
    for idx, title in enumerate(titles):
        author = authors[idx] if idx < len(authors) else ''
        lines.append(f'- {title} ({author})' if author else f'- {title}')
    return '\n'.join(lines)


def fetch_requirements_summary(stage: str) -> str:
    db = boto3.resource('dynamodb')
    table = db.Table(f'{stage}-requirements')
    items = []
    resp = table.scan()
    items.extend(resp.get('Items', []))
    while 'LastEvaluatedKey' in resp:
        resp = table.scan(ExclusiveStartKey=resp['LastEvaluatedKey'])
        items.extend(resp.get('Items', []))

    active = [i for i in items if i.get('status') == 'ACTIVE']
    active.sort(key=lambda r: (r.get('category', ''), str(r.get('sortPriority', ''))))

    lines = ['## Active Training Plan Requirements']
    for req in active:
        counts = req.get('counts', {})
        cohorts = ', '.join(f'{k}:{v}' for k, v in list(counts.items())[:6])
        if len(counts) > 6:
            cohorts += f', ... ({len(counts)} cohorts)'
        desc = str(req.get('description', '')).replace('\n', ' ').strip()
        lines.append(
            f"- **{req.get('name')}** [{req.get('category')}]: {desc} (Targets: {cohorts})"
        )
    return '\n'.join(lines)


def build_knowledge_doc(stage: str, skip_dynamo: bool) -> str:
    sections = [
        '# ChessDojo Knowledge Base',
        '',
        '## Key Site Routes',
        '- Training Plan: /profile?view=progress',
        '- Dojo Rush: /puzzles/rush',
        '- Tactics Forger: /tactics-forger',
        '- Checkmate Puzzles & Tactics Tests: /tests',
        '- Analysis Board & Games: /games/analysis, /games',
        '- Calendar & Sparring: /calendar',
        '- Tournaments: /tournaments',
        '- Live Classes: /live-classes',
        '- Books, Guides & Ratings: /learn/books, /learn/guides, /learn/ratings, /learn/sparring',
        '- Courses & Pricing: /courses, /prices',
        '- Help & Support Ticket: /help, /help#support-ticket',
        '- Profile & Billing Settings: /profile/edit',
        '',
        extract_help_faqs(),
        '',
        extract_books_summary(),
    ]
    if not skip_dynamo:
        sections.extend(['', fetch_requirements_summary(stage)])
    return '\n'.join(s for s in sections if s is not None)


def main():
    parser = argparse.ArgumentParser(description='Build and upload DojoAI knowledge docs to S3.')
    parser.add_argument('--stage', default='dev', choices=['dev', 'prod'])
    parser.add_argument('--bucket', help='Override S3 bucket name')
    parser.add_argument('--skip-dynamo', action='store_true', help='Skip DynamoDB requirements scan')
    parser.add_argument('--dry-run', action='store_true', help='Print size/preview without uploading')
    parser.add_argument('--output', help='Optional local path to write dojo-docs.md')
    args = parser.parse_args()

    doc = build_knowledge_doc(args.stage, args.skip_dynamo)
    if args.output:
        Path(args.output).write_text(doc, encoding='utf-8')
        print(f'Wrote {len(doc)} chars to {args.output}')

    if args.dry_run:
        print(f'[dry-run] Built dojo-docs.md ({len(doc)} chars)')
        print(doc[:1000])
        return

    bucket = args.bucket or f'chess-dojo-{args.stage}-dojoai-knowledge'
    s3 = boto3.client('s3')
    s3.put_object(
        Bucket=bucket,
        Key='dojo-docs.md',
        Body=doc.encode('utf-8'),
        ContentType='text/markdown; charset=utf-8',
    )
    print(f'Uploaded dojo-docs.md ({len(doc)} chars) to s3://{bucket}/dojo-docs.md')


if __name__ == '__main__':
    main()
