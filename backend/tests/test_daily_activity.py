"""Activity ownership, calendar boundaries, streaks, and atomic counter writes."""
from datetime import date, datetime, timezone
from decimal import Decimal
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock
from uuid import uuid4

from fastapi import FastAPI, HTTPException
from fastapi.testclient import TestClient
from sqlalchemy.dialects import postgresql

from app.api.dependencies.auth import get_current_user
from app.api.routes.evaluations import save_authenticated_result
from app.api.routes.users import get_my_activity, router
from app.db.session import get_database_session
from app.models.user_daily_activity import ACTIVITY_TIMEZONE
from app.schemas.evaluation import GeminiEvaluation


class DailyActivityTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.user = SimpleNamespace(user_id=uuid4())
        self.rows = []
        self.session = SimpleNamespace(
            scalar=AsyncMock(return_value=date(2027, 1, 2)),
            execute=AsyncMock(return_value=SimpleNamespace(all=lambda: self.rows)),
            commit=AsyncMock(),
        )

    async def test_empty_activity_and_current_year_default(self):
        result = await get_my_activity(self.user, self.session, None)
        self.assertEqual(result.year, 2027)
        self.assertEqual(result.available_years, [2027])
        self.assertEqual(result.days, [])
        self.assertEqual((result.total_attempts, result.active_days, result.current_streak, result.longest_streak), (0, 0, 0, 0))
        self.assertEqual(result.timezone, ACTIVITY_TIMEZONE)

    async def test_year_filter_keeps_all_time_streaks_across_new_year(self):
        self.rows = [(date(2026, 12, 30), 2), (date(2026, 12, 31), 3), (date(2027, 1, 1), 4)]
        result = await get_my_activity(self.user, self.session, 2026)
        self.assertEqual(result.total_attempts, 5)
        self.assertEqual(result.active_days, 2)
        self.assertEqual((result.current_streak, result.longest_streak), (3, 3))
        self.assertEqual(result.available_years, [2027, 2026])
        self.assertEqual([day.activity_date.year for day in result.days], [2026, 2026])

        statement = self.session.execute.await_args.args[0].compile(dialect=postgresql.dialect())
        self.assertIn("user_daily_activity.user_id =", str(statement))
        self.assertIn(self.user.user_id, statement.params.values())
        self.assertIn(date(2027, 1, 2), statement.params.values())
        self.assertIn("ORDER BY user_daily_activity.activity_date", str(statement))
        today_query = self.session.scalar.await_args.args[0].compile(dialect=postgresql.dialect())
        self.assertIn(ACTIVITY_TIMEZONE, today_query.params.values())

    async def test_streak_expires_after_a_missed_day(self):
        self.rows = [(date(2026, 12, 29), 1), (date(2026, 12, 30), 6), (date(2026, 12, 31), 1)]
        result = await get_my_activity(self.user, self.session, 2027)
        self.assertEqual(result.current_streak, 0)
        self.assertEqual(result.longest_streak, 3)
        self.assertEqual(result.total_attempts, 0)

    async def test_leap_day_and_gaps_are_counted_correctly(self):
        self.rows = [
            (date(2024, 2, 28), 2), (date(2024, 2, 29), 4), (date(2024, 3, 1), 1),
            (date(2024, 3, 3), 10),
        ]
        self.session.scalar.return_value = date(2024, 3, 3)
        result = await get_my_activity(self.user, self.session, 2024)
        self.assertEqual((result.total_attempts, result.active_days), (17, 4))
        self.assertEqual((result.current_streak, result.longest_streak), (1, 3))

    async def test_future_year_is_rejected(self):
        with self.assertRaises(HTTPException) as error:
            await get_my_activity(self.user, self.session, 2028)
        self.assertEqual(error.exception.status_code, 422)
        self.session.execute.assert_not_awaited()

    def test_guest_cannot_read_activity(self):
        app = FastAPI()
        app.include_router(router)
        app.dependency_overrides[get_database_session] = lambda: self.session
        with TestClient(app) as client:
            response = client.get("/users/me/activity")
        self.assertEqual(response.status_code, 401)
        self.session.scalar.assert_not_awaited()
        self.session.execute.assert_not_awaited()

    def test_malformed_year_is_rejected(self):
        app = FastAPI()
        app.include_router(router)
        app.dependency_overrides[get_database_session] = lambda: self.session
        app.dependency_overrides[get_current_user] = lambda: self.user
        with TestClient(app) as client:
            for year in ("invalid", "1999", "10000"):
                with self.subTest(year=year):
                    self.assertEqual(client.get(f"/users/me/activity?year={year}").status_code, 422)
        self.session.scalar.assert_not_awaited()


class ActivityRecordingTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.user = SimpleNamespace(user_id=uuid4())
        self.exercise = SimpleNamespace(exercise_id=10)
        self.completed_at = datetime(2026, 12, 31, 18, 5, tzinfo=timezone.utc)
        self.session = SimpleNamespace(
            execute=AsyncMock(return_value=SimpleNamespace(scalar_one=lambda: self.completed_at)),
            commit=AsyncMock(),
        )
        self.evaluation = GeminiEvaluation(
            recognized_translation="I go to school.", is_valid_response=True,
            accuracy_score=100, grammar_score=100, naturalness_score=100, fluency_score=100,
            feedback=[], recommended_translations=["I go to school."],
        )

    async def test_repeated_completions_atomically_increment_the_counter(self):
        for _ in range(2):
            await save_authenticated_result(self.session, self.user, self.exercise, self.evaluation, Decimal("100"))
        self.assertEqual(self.session.commit.await_count, 2)
        self.assertEqual(self.session.execute.await_count, 4)
        for write in self.session.execute.await_args_list[1::2]:
            statement = write.args[0].compile(dialect=postgresql.dialect())
            sql = str(statement)
            self.assertIn("ON CONFLICT (user_id, activity_date) DO UPDATE SET", sql)
            self.assertIn("user_daily_activity.completed_attempts +", sql)
            self.assertIn("timezone(", sql)
            self.assertIn(ACTIVITY_TIMEZONE, statement.params.values())
            self.assertIn(self.completed_at, statement.params.values())
            self.assertIn(self.user.user_id, statement.params.values())
            self.assertIn("AS DATE", sql)

    async def test_counter_failure_prevents_committing_the_saved_result(self):
        self.session.execute.side_effect = [
            SimpleNamespace(scalar_one=lambda: self.completed_at),
            RuntimeError("Counter write failed"),
        ]
        with self.assertRaises(RuntimeError):
            await save_authenticated_result(self.session, self.user, self.exercise, self.evaluation, Decimal("100"))
        self.session.commit.assert_not_awaited()


if __name__ == "__main__":
    unittest.main()
