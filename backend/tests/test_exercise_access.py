"""Public-sample and member access checks without database or Gemini requests."""
from collections import namedtuple
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, patch
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy.dialects import postgresql

from app.api.routes import evaluations, exercises
from app.models.exercise import Exercise
from app.schemas.evaluation import GeminiEvaluation


ExerciseRow = namedtuple("ExerciseRow", "exercise overall_score total_count")


class ExerciseAccessTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.source = SimpleNamespace(language_id=1, code="bn")
        self.target = SimpleNamespace(language_id=2, code="en")
        self.user = SimpleNamespace(user_id=uuid4(), native_language_id=1)
        self.session = SimpleNamespace(scalar=AsyncMock(), execute=AsyncMock())
        self.upload = SimpleNamespace(
            content_type="audio/webm", read=AsyncMock(return_value=b"recorded audio"),
            close=AsyncMock(),
        )
        self.evaluation = GeminiEvaluation(
            recognized_translation="I go to school.", is_valid_response=True,
            accuracy_score=100, grammar_score=100, naturalness_score=100,
            fluency_score=90, feedback=[], recommended_translations=["I go to school."],
        )

    def exercise(self, is_public):
        return Exercise(
            exercise_id=10, source_language_id=1, target_language_id=2,
            level="A1", title="স্কুলের দিন", source_text="PRIVATE_PROMPT_SENTINEL",
            solutions=[{"text": "PRIVATE_SOLUTION_SENTINEL"}],
            time_limit_seconds=10, is_public=is_public, is_active=True,
        )

    async def detail(self, current_user=None):
        with patch.object(exercises, "resolve_language_pair", return_value=(self.source, self.target)):
            return await exercises.get_exercise("bn", "en", 10, self.session, current_user)

    async def study(self, current_user=None):
        with patch.object(exercises, "resolve_language_pair", return_value=(self.source, self.target)):
            return await exercises.study_exercise("bn", "en", 10, self.session, current_user)

    async def test_study_does_not_require_a_previous_attempt(self):
        for current_user, is_public in ((None, True), (self.user, False)):
            with self.subTest(authenticated=current_user is not None):
                self.session.scalar.reset_mock()
                self.session.scalar.return_value = self.exercise(is_public)
                response = await self.study(current_user)
                self.assertEqual(response.source_text, "PRIVATE_PROMPT_SENTINEL")
                self.assertEqual(response.preferred_solutions, ["PRIVATE_SOLUTION_SENTINEL"])
                # No query for completion or stored scores is required.
                self.session.scalar.assert_awaited_once()
                self.session.execute.assert_not_awaited()

    async def test_guest_cannot_study_locked_exercise(self):
        self.session.scalar.return_value = self.exercise(False)
        with self.assertRaises(HTTPException) as failure:
            await self.study()
        self.assertEqual(failure.exception.status_code, 401)
        self.assertNotIn("PRIVATE_SOLUTION_SENTINEL", failure.exception.detail)

    async def test_study_returns_curated_cefr_labels_alongside_existing_solutions(self):
        exercise = self.exercise(True)
        exercise.level = "A2"
        exercise.solutions = [
            {"text": "I go to school.", "level": "A1"},
            {"text": "I attend school.", "level": "A2"},
            {"text": "I walk to school."},
        ]
        self.session.scalar.return_value = exercise

        response = await self.study()
        self.assertEqual(response.preferred_solutions, ["I go to school.", "I attend school.", "I walk to school."])
        self.assertEqual(response.preferred_solution_levels, {"I go to school.": "A1", "I attend school.": "A2"})

    async def test_study_rejects_missing_exercises_and_wrong_native_language(self):
        self.session.scalar.return_value = None
        with self.assertRaises(HTTPException) as missing:
            await self.study()
        self.assertEqual(missing.exception.status_code, 404)
        wrong_source_user = SimpleNamespace(user_id=uuid4(), native_language_id=2)
        with self.assertRaises(HTTPException) as forbidden:
            await self.study(wrong_source_user)
        self.assertEqual(forbidden.exception.status_code, 403)

    async def submit(self, current_user=None):
        with patch.object(evaluations, "resolve_language_pair", return_value=(self.source, self.target)):
            return await evaluations.evaluate_exercise(
                "bn", "en", 10, self.upload, "en", self.session, current_user,
            )

    async def test_guest_catalog_shows_locks_without_exposing_prompts_or_answers(self):
        for current_user in (None, self.user):
            with self.subTest(authenticated=current_user is not None):
                rows = [
                    ExerciseRow(self.exercise(True), None, 2),
                    ExerciseRow(self.exercise(False), None, 2),
                ]
                self.session.execute.return_value = SimpleNamespace(all=lambda: rows)
                with patch.object(exercises, "resolve_language_pair", return_value=(self.source, self.target)):
                    response = await exercises.list_exercises(
                        "bn", "en", self.session, current_user, None, 20, 0,
                    )
                self.assertEqual(response.total, 2)
                self.assertFalse(response.items[0].is_locked)
                self.assertEqual(response.items[0].title, "স্কুলের দিন")
                self.assertEqual(response.items[1].title, "স্কুলের দিন")
                self.assertEqual(response.items[1].is_locked, current_user is None)
                payload = response.model_dump_json()
                self.assertNotIn("PRIVATE_PROMPT_SENTINEL", payload)
                self.assertNotIn("PRIVATE_SOLUTION_SENTINEL", payload)
                self.assertNotIn("source_text", payload)
                self.assertNotIn("preferred_solutions", payload)

    async def test_topic_and_level_filters_apply_to_results_and_pagination_count(self):
        self.session.execute.return_value = SimpleNamespace(all=lambda: [])
        self.session.scalar.return_value = 3
        topics = ["travel", "restaurants-cafes"]
        with patch.object(exercises, "resolve_language_pair", return_value=(self.source, self.target)):
            response = await exercises.list_exercises(
                "bn", "en", self.session, None, "A2", 20, 20, topic=topics,
            )

        self.assertEqual(response.total, 3)
        self.assertEqual(response.items, [])
        for call in (self.session.execute.await_args, self.session.scalar.await_args):
            query = call.args[0].compile(dialect=postgresql.dialect())
            self.assertIn("exercises.topic_id IN (SELECT topics.topic_id", str(query))
            self.assertIn("exercises.level =", str(query))
            self.assertIn(topics, query.params.values())
            self.assertIn("A2", query.params.values())

    async def test_completion_filter_applies_before_pagination_and_to_the_total(self):
        self.session.execute.return_value = SimpleNamespace(all=lambda: [])
        self.session.scalar.return_value = 3
        topics = ["travel"]
        for completed in (True, False):
            with self.subTest(completed=completed):
                with patch.object(exercises, "resolve_language_pair", return_value=(self.source, self.target)):
                    response = await exercises.list_exercises(
                        "bn", "en", self.session, self.user, "A2", 50, 50,
                        topic=topics, completed=completed,
                    )

                self.assertEqual(response.total, 3)
                for call in (self.session.execute.await_args, self.session.scalar.await_args):
                    query = call.args[0].compile(dialect=postgresql.dialect())
                    sql = str(query)
                    predicate = "exercises.exercise_id IN (SELECT" if completed else "exercises.exercise_id NOT IN (SELECT"
                    self.assertIn(predicate, sql)
                    self.assertIn("user_exercises.user_id =", sql)
                    self.assertIn(self.user.user_id, query.params.values())
                    self.assertIn("A2", query.params.values())
                    self.assertIn(topics, query.params.values())
                self.assertNotIn("LIMIT", str(query))
                self.assertNotIn("OFFSET", str(query))
                paginated = self.session.execute.await_args.args[0].compile(dialect=postgresql.dialect())
                self.assertIn("LIMIT", str(paginated))
                self.assertIn("OFFSET", str(paginated))

    async def test_guests_ignore_account_completion_filters(self):
        self.session.execute.return_value = SimpleNamespace(all=lambda: [])
        for completed in (True, False):
            with self.subTest(completed=completed):
                with patch.object(exercises, "resolve_language_pair", return_value=(self.source, self.target)):
                    await exercises.list_exercises(
                        "bn", "en", self.session, None, completed=completed,
                    )
                sql = str(self.session.execute.await_args.args[0].compile(dialect=postgresql.dialect()))
                self.assertNotIn("user_exercises", sql)

    async def test_next_exercise_respects_the_selected_completion_filter(self):
        self.session.scalar.return_value = 12
        for completed in (True, False):
            for include_completed in (True, False):
                with self.subTest(completed=completed, study=include_completed):
                    with patch.object(exercises, "resolve_language_pair", return_value=(self.source, self.target)):
                        next_id = await exercises.get_next_exercise(
                            "bn", "en", 10, self.session, self.user,
                            completed=completed, include_completed=include_completed,
                        )
                    self.assertEqual(next_id, 12)
                    query = self.session.scalar.await_args.args[0].compile(dialect=postgresql.dialect())
                    sql = str(query)
                    predicate = "exercises.exercise_id IN (SELECT" if completed else "exercises.exercise_id NOT IN (SELECT"
                    self.assertIn(predicate, sql)
                    self.assertIn(self.user.user_id, query.params.values())
                    self.assertNotIn("EXISTS", sql)

    async def test_guest_next_exercise_is_public_and_later_in_the_same_pair(self):
        self.session.scalar.return_value = 12
        with patch.object(exercises, "resolve_language_pair", return_value=(self.source, self.target)):
            next_id = await exercises.get_next_exercise("bn", "en", 10, self.session, None)

        self.assertEqual(next_id, 12)
        self.session.scalar.assert_awaited_once()
        sql = str(self.session.scalar.await_args.args[0].compile(dialect=postgresql.dialect()))
        self.assertIn("exercises.is_public IS true", sql)
        self.assertIn("exercises.is_active IS true", sql)
        self.assertIn("exercises.source_language_id =", sql)
        self.assertIn("exercises.target_language_id =", sql)
        self.assertIn("exercises.exercise_id >", sql)
        self.assertNotIn("user_exercises", sql)

    async def test_member_next_exercise_skips_saved_results_and_wraps(self):
        self.session.scalar.return_value = None
        topics = ["travel", "restaurants-cafes"]
        with patch.object(exercises, "resolve_language_pair", return_value=(self.source, self.target)):
            next_id = await exercises.get_next_exercise(
                "bn", "en", 10, self.session, self.user, level="A2", topic=topics,
            )

        self.assertIsNone(next_id)
        self.session.scalar.assert_awaited_once()
        query = self.session.scalar.await_args.args[0].compile(dialect=postgresql.dialect())
        sql = str(query)
        self.assertIn("coalesce(", sql)
        self.assertIn("exercises.exercise_id >", sql)
        self.assertIn("exercises.exercise_id <", sql)
        self.assertRegex(sql, r"NOT\s+\(?EXISTS")
        self.assertIn("user_exercises.user_id =", sql)
        self.assertIn(self.user.user_id, query.params.values())
        self.assertNotIn("exercises.is_public", sql)
        self.assertEqual(sql.count("exercises.level ="), 2)
        self.assertEqual(sql.count("exercises.topic_id IN (SELECT topics.topic_id"), 2)
        self.assertIn("A2", query.params.values())
        self.assertIn(topics, query.params.values())

    async def test_next_study_exercise_includes_completed_and_preserves_filters(self):
        self.session.scalar.return_value = 12
        topics = ["travel", "restaurants-cafes"]
        for user in (self.user, None):
            with self.subTest(signed_in=user is not None):
                self.session.scalar.reset_mock()
                with patch.object(exercises, "resolve_language_pair", return_value=(self.source, self.target)):
                    next_id = await exercises.get_next_exercise(
                        "bn", "en", 10, self.session, user,
                        level="A2", topic=topics, include_completed=True,
                    )

                self.assertEqual(next_id, 12)
                self.session.scalar.assert_awaited_once()
                query = self.session.scalar.await_args.args[0].compile(dialect=postgresql.dialect())
                sql = str(query)
                self.assertNotIn("user_exercises", sql)
                self.assertIn("exercises.exercise_id >", sql)
                self.assertNotIn("exercises.exercise_id <", sql)
                self.assertIn("exercises.is_active IS true", sql)
                self.assertIn("exercises.source_language_id =", sql)
                self.assertIn("exercises.target_language_id =", sql)
                self.assertIn("A2", query.params.values())
                self.assertIn(topics, query.params.values())
                if user is None:
                    self.assertIn("exercises.is_public IS true", sql)

    async def test_guest_can_open_public_exercise(self):
        self.session.scalar.return_value = self.exercise(True)
        response = await self.detail()
        self.assertTrue(response.is_public)
        self.assertEqual(response.title, "স্কুলের দিন")
        self.assertFalse(response.is_locked)
        self.assertEqual(response.source_text, "PRIVATE_PROMPT_SENTINEL")

    async def test_guest_cannot_open_locked_exercise_by_direct_url(self):
        self.session.scalar.return_value = self.exercise(False)
        with self.assertRaises(HTTPException) as failure:
            await self.detail()
        self.assertEqual(failure.exception.status_code, 401)
        self.assertEqual(failure.exception.headers["WWW-Authenticate"], "Bearer")
        self.assertNotIn("PRIVATE_PROMPT_SENTINEL", failure.exception.detail)

    async def test_signed_in_user_can_open_locked_exercise(self):
        self.session.scalar.side_effect = [self.exercise(False), None]
        response = await self.detail(self.user)
        self.assertFalse(response.is_public)
        self.assertFalse(response.is_locked)
        self.assertEqual(response.source_text, "PRIVATE_PROMPT_SENTINEL")

    async def test_guest_cannot_evaluate_locked_exercise_by_direct_api_call(self):
        self.session.scalar.return_value = self.exercise(False)
        with (
            patch.object(evaluations, "evaluate_audio", new_callable=AsyncMock) as provider,
            patch.object(evaluations, "save_authenticated_result", new_callable=AsyncMock) as save,
            self.assertRaises(HTTPException) as failure,
        ):
            await self.submit()
        self.assertEqual(failure.exception.status_code, 401)
        provider.assert_not_awaited()
        save.assert_not_awaited()
        self.upload.read.assert_not_awaited()

    async def test_guest_can_evaluate_public_sample_without_saving_a_score(self):
        exercise = self.exercise(True)
        exercise.solutions = [{"text": "I attend school.", "level": "A2"}]
        self.session.scalar.return_value = exercise
        with (
            patch.object(evaluations, "evaluate_audio", new_callable=AsyncMock, return_value=self.evaluation) as provider,
            patch.object(evaluations, "save_authenticated_result", new_callable=AsyncMock) as save,
        ):
            response = await self.submit()
        provider.assert_awaited_once()
        save.assert_not_awaited()
        self.assertFalse(response.saved)
        self.assertEqual(response.preferred_solutions, ["I attend school."])
        self.assertEqual(response.preferred_solution_levels, {"I attend school.": "A2"})
        self.upload.close.assert_awaited_once()

    async def test_signed_in_user_can_evaluate_locked_exercise_and_save_score(self):
        self.session.scalar.return_value = self.exercise(False)
        with (
            patch.object(evaluations, "evaluate_audio", new_callable=AsyncMock, return_value=self.evaluation) as provider,
            patch.object(evaluations, "save_authenticated_result", new_callable=AsyncMock) as save,
        ):
            response = await self.submit(self.user)
        provider.assert_awaited_once()
        save.assert_awaited_once()
        self.assertTrue(response.saved)

    async def test_invalid_speech_does_not_replace_a_saved_result(self):
        self.session.scalar.return_value = self.exercise(False)
        invalid = self.evaluation.model_copy(update={"is_valid_response": False})
        with (
            patch.object(evaluations, "evaluate_audio", new_callable=AsyncMock, return_value=invalid),
            patch.object(evaluations, "save_authenticated_result", new_callable=AsyncMock) as save,
        ):
            response = await self.submit(self.user)
        save.assert_not_awaited()
        self.assertFalse(response.saved)

    async def test_provider_failure_does_not_replace_a_saved_result(self):
        self.session.scalar.return_value = self.exercise(False)
        with (
            patch.object(evaluations, "evaluate_audio", new_callable=AsyncMock, side_effect=evaluations.EvaluationServiceError("Busy", status_code=503)),
            patch.object(evaluations, "save_authenticated_result", new_callable=AsyncMock) as save,
            self.assertRaises(HTTPException) as failure,
        ):
            await self.submit(self.user)
        self.assertEqual(failure.exception.status_code, 503)
        save.assert_not_awaited()

    async def test_inactive_or_missing_exercises_still_return_not_found(self):
        self.session.scalar.return_value = None
        with self.assertRaises(HTTPException) as detail_failure:
            await self.detail()
        self.assertEqual(detail_failure.exception.status_code, 404)
        with (
            patch.object(evaluations, "evaluate_audio", new_callable=AsyncMock) as provider,
            self.assertRaises(HTTPException) as evaluation_failure,
        ):
            await self.submit()
        self.assertEqual(evaluation_failure.exception.status_code, 404)
        provider.assert_not_awaited()

    async def test_signing_in_does_not_bypass_native_language_rules(self):
        wrong_source_user = SimpleNamespace(user_id=uuid4(), native_language_id=2)
        with self.assertRaises(HTTPException) as detail_failure:
            await self.detail(wrong_source_user)
        self.assertEqual(detail_failure.exception.status_code, 403)
        with (
            patch.object(evaluations, "evaluate_audio", new_callable=AsyncMock) as provider,
            self.assertRaises(HTTPException) as evaluation_failure,
        ):
            await self.submit(wrong_source_user)
        self.assertEqual(evaluation_failure.exception.status_code, 403)
        provider.assert_not_awaited()


if __name__ == "__main__":
    unittest.main()
