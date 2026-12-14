import contextlib
import io
import unittest
from copy import deepcopy
from unittest.mock import Mock

from assign_task_material import parse_args, plan_material, run, write_plan


def link(course_id, course_type='STUDY'):
    return {'kind': 'COURSE', 'courseType': course_type, 'courseId': course_id}


def course(course_id, pgns, course_type='STUDY', **fields):
    return {
        'type': course_type, 'id': course_id, 'name': course_id.upper(),
        'status': 'PUBLISHED', 'includedWithSubscription': True,
        'chapters': [None, {'modules': [None, {'pgns': pgns}]}],
        **fields,
    }


def task(material, **fields):
    return {
        'id': 't', 'status': 'ACTIVE', 'name': 'Workbook', 'updatedAt': 'one',
        'sortPriority': '', 'counts': {'900-1000': 3, '1000-1100': 4},
        'numberOfCohorts': 1, 'startCount': 2, 'progressBarSuffix': 'Exercises',
        'material': material, **fields,
    }


class PlanningTests(unittest.TestCase):
    def setUp(self):
        self.sources = {
            ('courses', 'STUDY', 'a'): course('a', [None, 'a', ' \n', 4, 'b']),
            ('courses', 'STUDY', 'b'): course('b', ['b']),
            ('courses', 'STUDY', 'c'): course('c', []),
        }

    def test_multi_part_insert_and_remove_preserve_every_survivor(self):
        opening = {**link('a', 'OPENING'), 'catalogue': {'keep': 1}}
        self.sources['courses', 'OPENING', 'a'] = course('a', ['x'], 'OPENING')
        original = [{**link('a'), 'other': ['v']}, opening, {'kind': 'FUTURE', 'x': 42}]
        row = task(original, numberOfCohorts=2)
        snapshot = deepcopy(row)
        plan = plan_material(row, self.sources, 'add', ['b', 'c'], 2)
        self.assertEqual(plan.after, [original[0], link('b'), link('c'), *original[1:]])
        self.assertEqual(row, snapshot)
        remove = plan_material(task(plan.after, numberOfCohorts=2), self.sources,
                               'remove', ['a', 'c'])
        self.assertEqual(remove.after, [link('b'), *original[1:]])

    def test_each_add_refusal_explains_the_remedy(self):
        row = task([link('a')])
        for ids, match in [(['a'], 'already.*remove'), (['b', 'b'], 'once'),
                           (['absent'], 'STUDY.*[Cc]heck')]:
            with self.subTest(ids=ids), self.assertRaisesRegex(ValueError, match):
                plan_material(row, self.sources, 'add', ids, 1)
        for fields, match in [({'type': 'MEMBER'}, 'Dojo STUDY'), ({'status': 'DRAFT'}, '[Pp]ublish'),
                              ({'includedWithSubscription': False,
                                'availableForFreeUsers': True}, 'subscription')]:
            sources = dict(self.sources)
            sources['courses', 'STUDY', 'b'] = {**sources['courses', 'STUDY', 'b'], **fields}
            with self.subTest(fields=fields), self.assertRaisesRegex(ValueError, match):
                plan_material(row, sources, 'add', ['b'], 1)

    def test_legacy_published_status_and_no_material(self):
        row = task([])
        del row['material']
        del self.sources['courses', 'STUDY', 'a']['status']
        self.assertEqual(plan_material(row, self.sources, 'add', ['a'], 1).after, [link('a')])

    def test_invalid_position_and_removal_do_not_silently_noop(self):
        for pos in [0, 3]:
            with self.subTest(pos=pos), self.assertRaisesRegex(ValueError, 'position'):
                plan_material(task([link('a')]), self.sources, 'add', ['b'], pos)
        with self.assertRaisesRegex(ValueError, 'show'):
            plan_material(task([link('a', 'OPENING')]), self.sources, 'remove', ['a'])

    def test_count_loss_restore_and_preexisting_mismatch(self):
        row = task([link('a')])
        add = plan_material(row, self.sources, 'add', ['b'], 2)
        self.assertTrue(add.breaks_match)
        self.assertIn('2 readable chapters', add.text)
        self.assertIn('3 readable chapters', add.text)
        self.assertIn('whole book', add.text)
        self.assertIn('Done', add.text)
        self.assertIn('does not increase', add.text)
        restore = plan_material(task(add.after), self.sources, 'remove', ['b'])
        self.assertFalse(restore.breaks_match)
        self.assertIn('900-1000 sees the first 1', restore.text)
        self.assertIn('1000-1100 sees the first 2', restore.text)
        mismatch = plan_material(task([link('b')]), self.sources, 'remove', ['b'])
        self.assertFalse(mismatch.breaks_match)
        self.assertIn('no study material', mismatch.text)

    def test_reader_rules_for_unnamed_units_and_per_cohort_sets(self):
        row = task([link('a')], progressBarSuffix=' \ufeff ')
        plan = plan_material(row, self.sources, 'add', ['b'], 2)
        self.assertTrue(plan.breaks_match)
        self.assertNotIn('does not increase', plan.text)
        for kwargs in [{'numberOfCohorts': 2}, {'startCount': 0, 'counts': {'ALL_COHORTS': 2}}]:
            with self.subTest(kwargs=kwargs):
                plan = plan_material(task([link('a')], **kwargs), self.sources, 'add', ['b'], 2)
                self.assertFalse(plan.breaks_match)

    def test_all_cohorts_fallback_and_named_targets(self):
        for counts in [{'ALL_COHORTS': 4}, {'900-1000': 4, 'ALL_COHORTS': 99}]:
            with self.subTest(counts=counts):
                row = task([link('a')], counts=counts)
                self.assertTrue(plan_material(row, self.sources, 'add', ['b'], 2).breaks_match)

    def test_folder_owner_can_lose_mapping_when_other_members_never_had_it(self):
        folder = {'kind': 'DIRECTORY', 'owner': 'alice', 'directoryId': 'd'}
        self.sources['directories', 'alice', 'd'] = {
            'id': 'd', 'owner': 'alice', 'visibility': 'PUBLIC',
            'itemIds': ['x', 'sub', 'other', 'missing'],
            'items': {'x': {'type': 'OWNED_GAME', 'metadata': {'owner': 'alice'}},
                      'other': {'type': 'MASTER_GAME'}, 'sub': {'type': 'DIRECTORY'}},
        }
        plan = plan_material(task([link('b'), folder]), self.sources, 'add', ['a'], 1)
        self.assertTrue(plan.breaks_match)
        self.assertIn('alice', plan.text)

    def test_broken_link_can_be_removed_to_restore_book(self):
        plan = plan_material(task([link('gone'), link('a')]), self.sources, 'remove', ['gone'])
        self.assertFalse(plan.breaks_match)
        self.assertEqual(plan.after, [link('a')])
        self.assertIn('cannot open', plan.text)

    def test_private_folder_access_and_unrecognized_material_are_visible(self):
        folder = {'kind': 'DIRECTORY', 'owner': 'member', 'directoryId': 'd'}
        self.sources['directories', 'member', 'd'] = {
            'id': 'd', 'owner': 'member', 'visibility': 'PRIVATE', 'items': {}, 'itemIds': [],
        }
        plan = plan_material(task([link('a'), folder]), self.sources, 'show')
        self.assertIn('with access to folder member/d', plan.text)
        row = task([link('a'), {'kind': 'FUTURE'}])
        self.assertTrue(plan_material(row, self.sources, 'add', ['b']).unknown_match)

    def test_pgn_count_uses_reader_whitespace_and_all_module_types(self):
        self.sources['courses', 'STUDY', 'a']['chapters'] = [
            {'modules': [{'type': 'EXERCISES', 'pgns': ['x', None, '\ufeff', 8]},
                         {'type': 'PGN_VIEWER', 'pgns': ['\u00a0', 'x', 'y']}]},
            {'modules': [{'positions': ['example']}]},
        ]
        row = task([link('a')], counts={'ALL_COHORTS': 5})
        self.assertIn('All cohorts see the first 3', plan_material(row, self.sources, 'show').text)

    def test_readonly_task_metadata_optional_at_read_is_guarded_at_write(self):
        row = task([link('a')])
        db = Mock()
        write_plan(db, 'dev', row, {}, [])
        update = db.transact_write_items.call_args.kwargs['TransactItems'][0]['Update']
        for field in ['shortName', 'blockers', 'unitScoreOverride', 'subscriptionTiers']:
            token = next((k for k, v in update['ExpressionAttributeNames'].items() if v == field), None)
            self.assertIn(f'attribute_not_exists({token})', update['ConditionExpression'])


class CommandTests(unittest.TestCase):
    def setUp(self):
        self.row = task([link('a')], points=11)
        self.db = Mock()
        self.db.get_item.side_effect = self.get_item
        self.output = io.StringIO()

    def get_item(self, *, TableName, Key, ConsistentRead):
        self.assertTrue(ConsistentRead)
        self.assertTrue(TableName.startswith('dev-') or TableName.startswith('prod-'))
        if TableName.endswith('requirements'):
            return {'Item': self.row} if Key == {'status': 'ACTIVE', 'id': 't'} else {}
        self.assertEqual(Key['type'], 'STUDY')
        return {'Item': course(Key['id'], ['x', 'y'] if Key['id'] == 'a' else ['x'])}

    def execute(self, args):
        with contextlib.redirect_stdout(self.output):
            return run(parse_args(args), lambda: self.db)

    def test_show_and_dry_run_are_read_only_and_environment_is_first(self):
        for args in [['show', 't'], ['add', 't', 'b', '--position', '1']]:
            with self.subTest(args=args):
                self.execute(args)
                self.db.transact_write_items.assert_not_called()
        text = self.output.getvalue()
        self.assertTrue(text.startswith('Environment: dev'))
        for wanted in ['dev-requirements', 'dev-courses', 'Workbook', '900-1000', 'Before', 'After']:
            self.assertIn(wanted, text)

    def test_apply_requires_the_extra_flag_only_for_a_lost_match(self):
        with self.assertRaisesRegex(ValueError, '--allow-count-mismatch'):
            self.execute(['remove', 't', 'a', '--apply'])
        self.db.transact_write_items.assert_not_called()
        self.execute(['--env', 'prod', 'remove', 't', 'a', '--apply', '--allow-count-mismatch'])
        ops = self.db.transact_write_items.call_args.kwargs['TransactItems']
        update, = [op['Update'] for op in ops if 'Update' in op]
        self.assertEqual(update['TableName'], 'prod-requirements')
        names = update['ExpressionAttributeNames']
        values = update['ExpressionAttributeValues']
        expr = update['UpdateExpression'].split()
        self.assertEqual((expr[0], names[expr[1]], expr[2], values[expr[3]]), ('SET', 'material', '=', []))
        for field in ['updatedAt', 'material', 'counts', 'points']:
            token = next(k for k, v in names.items() if v == field)
            self.assertIn(token, update['ConditionExpression'])
            self.assertIn(self.row[field], values.values())

    def test_apply_checks_course_access_and_missing_legacy_task_fields_atomically(self):
        self.row.pop('material')
        self.row.pop('updatedAt')
        self.execute(['add', 't', 'b', '--position', '1', '--apply'])
        ops = self.db.transact_write_items.call_args.kwargs['TransactItems']
        update, check = ops[0]['Update'], ops[1]['ConditionCheck']
        self.assertEqual(check['TableName'], 'dev-courses')
        self.assertEqual(check['Key'], {'type': 'STUDY', 'id': 'b'})
        for field in ['id', 'status', 'includedWithSubscription', 'chapters']:
            token = next(k for k, v in check['ExpressionAttributeNames'].items() if v == field)
            self.assertIn(token, check['ConditionExpression'])
        for field in ['material', 'updatedAt']:
            token = next(k for k, v in update['ExpressionAttributeNames'].items() if v == field)
            self.assertIn(f'attribute_not_exists({token})', update['ConditionExpression'])
