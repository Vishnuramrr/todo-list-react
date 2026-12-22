"""Verify the learning harness without requiring the learner to finish TODOs."""

import io
import unittest

from exercises import practice, solutions
from exercises.check import build_suite


class ExerciseHarnessTests(unittest.TestCase):
    def test_reference_answers_pass_all_checks(self):
        output = io.StringIO()
        result = unittest.TextTestRunner(stream=output).run(build_suite(solutions))
        self.assertTrue(result.wasSuccessful(), output.getvalue())
        self.assertEqual(result.testsRun, 6)

    def test_check_can_select_one_exercise(self):
        suite = build_suite(solutions, 2)
        self.assertEqual(suite.countTestCases(), 1)

    def test_practice_entry_points_remain_importable(self):
        # Importing the practice file must not run reports or require finished answers.
        self.assertTrue(callable(practice.count_completed))
        self.assertTrue(callable(practice.TaskOverview))
