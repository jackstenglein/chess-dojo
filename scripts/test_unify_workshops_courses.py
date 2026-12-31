import unittest

from unify_workshops_courses import (
    ALL_PAID_TIERS,
    MERGE_PAIRS,
    backfill_recordings,
    included_tiers_from_legacy,
    lecture_to_course,
    migrate_included_tiers,
)


class UnifyWorkshopsCoursesTests(unittest.TestCase):
    def test_legacy_true_becomes_all_paid_tiers(self):
        self.assertEqual(included_tiers_from_legacy({'includedWithSubscription': True}), ALL_PAID_TIERS)

    def test_legacy_false_becomes_empty(self):
        self.assertEqual(included_tiers_from_legacy({'includedWithSubscription': False}), [])

    def test_migrate_keeps_boolean_during_transition(self):
        course = migrate_included_tiers({'includedWithSubscription': True, 'id': 'c1'})
        self.assertEqual(course['includedTiers'], ALL_PAID_TIERS)
        self.assertTrue(course['includedWithSubscription'])

    def test_opening_courses_stay_available_to_core(self):
        course = migrate_included_tiers({'type': 'OPENING', 'includedWithSubscription': True})
        self.assertIn('BASIC', course['includedTiers'])

    def test_merge_pairs_cover_the_seven_shop_workshops(self):
        self.assertEqual(len(MERGE_PAIRS), 7)
        self.assertIn(('Strategy for Beginners', 'Evaluation for Beginners'), MERGE_PAIRS)

    def test_new_live_only_courses_start_as_drafts(self):
        course = lecture_to_course({'id': 'class-1', 'name': 'New Workshop', 'recordings': []})
        self.assertEqual(course['status'], 'DRAFT')
        self.assertEqual(course['liveClassId'], 'class-1')

    def test_backfill_skips_existing_youtube_urls(self):
        course = {
            'chapters': [{'name': 'Week 1', 'modules': [{'videoUrls': ['https://youtu.be/a']}]}],
        }
        live_class = {
            'id': 'class-1',
            'recordings': [
                {'date': '2026-01-01', 'url': 'https://youtu.be/a'},
                {'date': '2026-01-08', 'url': 'https://youtu.be/b', 'title': 'Week 2'},
            ],
        }
        self.assertEqual(backfill_recordings(course, live_class), 1)
        self.assertEqual(course['chapters'][-1]['name'], 'Latest recordings')
        self.assertEqual(course['chapters'][-1]['modules'][0]['id'], 'class-1/2026-01-08')


if __name__ == '__main__':
    unittest.main()
