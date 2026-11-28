"""Private history pagination and ordering checks without a live database."""
from datetime import datetime, timezone
from decimal import Decimal
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.dialects import postgresql

from app.api.dependencies.auth import get_current_user
from app.api.routes.users import get_my_exercise_history, router
from app.db.session import get_database_session


class ExerciseHistoryTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.user = SimpleNamespace(user_id=uuid4())
        self.session = SimpleNamespace(scalar=AsyncMock(return_value=21), execute=AsyncMock())
        self.record = {
            "exercise_id": 10, "title": "স্কুলের দিন", "level": "A1",
            "source_language_code": "bn", "source_language_name": "Bengali",
            "target_language_code": "en", "target_language_name": "English",
            "overall_score": Decimal("87.25"),
            "completed_at": datetime(2026, 11, 28, 12, 0, tzinfo=timezone.utc),
        }
        self.session.execute.return_value = SimpleNamespace(
            all=lambda: [SimpleNamespace(_mapping=self.record)],
        )

    async def test_history_is_private_and_paginates_before_serializing(self):
        response = await get_my_exercise_history(self.user, self.session, 10, 10)
        self.assertEqual((response.total, response.limit, response.offset), (21, 10, 10))
        self.assertEqual(response.items[0].overall_score, 87.25)
        self.assertEqual(response.items[0].completed_at, self.record["completed_at"])
        self.assertEqual(response.items[0].source_language_code, "bn")
        statement = self.session.execute.await_args.args[0]
        compiled = statement.compile(dialect=postgresql.dialect())
        sql = str(compiled)
        self.assertIn("user_exercises.user_id =", sql)
        self.assertIn(self.user.user_id, compiled.params.values())
        self.assertIn("ORDER BY user_exercises.completed_at DESC NULLS LAST, user_exercises.exercise_id DESC", sql)
        self.assertIn("LIMIT", sql)
        self.assertIn("OFFSET", sql)
        self.assertEqual(statement._limit_clause.value, 10)
        self.assertEqual(statement._offset_clause.value, 10)
        count = self.session.scalar.await_args.args[0].compile(dialect=postgresql.dialect())
        self.assertIn(self.user.user_id, count.params.values())
        # History lists metadata only, leaving detailed feedback to result review.
        self.assertNotIn("recognized_translation", sql)
        self.assertNotIn("feedback", sql)

    async def test_older_results_have_no_invented_date(self):
        self.record["completed_at"] = None
        response = await get_my_exercise_history(self.user, self.session, 10, 0)
        self.assertIsNone(response.items[0].completed_at)

    async def test_out_of_range_page_keeps_the_total(self):
        self.session.execute.return_value = SimpleNamespace(all=lambda: [])
        response = await get_my_exercise_history(self.user, self.session, 10, 30)
        self.assertEqual(response.items, [])
        self.assertEqual(response.total, 21)

    async def test_new_account_has_empty_history(self):
        self.session.scalar.return_value = 0
        self.session.execute.return_value = SimpleNamespace(all=lambda: [])
        response = await get_my_exercise_history(self.user, self.session, 10, 0)
        self.assertEqual(response.total, 0)
        self.assertEqual(response.items, [])

    def test_guest_history_access_is_denied(self):
        app = FastAPI()
        app.include_router(router)
        app.dependency_overrides[get_database_session] = lambda: self.session
        with TestClient(app) as client:
            response = client.get("/users/me/exercise-history")
        self.assertEqual(response.status_code, 401)
        self.session.scalar.assert_not_awaited()
        self.session.execute.assert_not_awaited()

    def test_invalid_pagination_is_rejected(self):
        app = FastAPI()
        app.include_router(router)
        app.dependency_overrides[get_database_session] = lambda: self.session
        app.dependency_overrides[get_current_user] = lambda: self.user
        with TestClient(app) as client:
            for query in ("limit=0", "limit=51", "offset=-1"):
                with self.subTest(query=query):
                    response = client.get(f"/users/me/exercise-history?{query}")
                    self.assertEqual(response.status_code, 422)
        self.session.execute.assert_not_awaited()


if __name__ == "__main__":
    unittest.main()
