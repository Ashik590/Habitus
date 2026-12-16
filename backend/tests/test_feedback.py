"""Feedback endpoint checks without connecting to the database."""

from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock
from uuid import uuid4

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.api.dependencies.auth import get_current_user
from app.api.routes.feedback import router
from app.db.session import get_database_session


class FeedbackTests(unittest.TestCase):
    def setUp(self):
        self.app = FastAPI()
        self.app.include_router(router, prefix="/api/v1")
        self.user_id = uuid4()
        self.feedback_id = uuid4()
        self.session = SimpleNamespace(add=Mock(), commit=AsyncMock())
        self.app.dependency_overrides[get_database_session] = lambda: self.session
        self.client = TestClient(self.app, raise_server_exceptions=False)
        self.addCleanup(self.client.close)

    def authenticate(self):
        self.app.dependency_overrides[get_current_user] = lambda: SimpleNamespace(user_id=self.user_id)

    def test_login_is_required(self):
        for anonymous in (False, True):
            with self.subTest(anonymous=anonymous):
                response = self.client.post("/api/v1/feedback", json={
                    "category": "suggestion",
                    "message": "Please add more exercises.",
                    "anonymous": anonymous,
                })
                self.assertEqual(response.status_code, 401)
        self.session.add.assert_not_called()

    def test_receipt_follows_commit_and_uses_authenticated_account(self):
        self.authenticate()

        async def commit():
            self.session.add.call_args.args[0].feedback_id = self.feedback_id

        self.session.commit.side_effect = commit
        response = self.client.post("/api/v1/feedback", json={
            "category": "evaluation",
            "message": "  The feedback missed a grammar error.  ",
            "user_id": str(uuid4()),
        })
        self.assertEqual(response.status_code, 201)
        self.assertEqual(response.json(), {"feedback_id": str(self.feedback_id)})
        saved = self.session.add.call_args.args[0]
        self.assertEqual(saved.user_id, self.user_id)
        self.assertEqual(saved.message, "The feedback missed a grammar error.")
        self.assertEqual(saved.category, "evaluation")
        self.session.commit.assert_awaited_once()

    def test_invalid_messages_and_categories_are_rejected(self):
        self.authenticate()
        for data in (
            {"category": "other", "message": " " * 20},
            {"category": "other", "message": "x" * 3001},
            {"category": "unknown", "message": "Please add more exercises."},
        ):
            with self.subTest(data=data):
                response = self.client.post("/api/v1/feedback", json=data)
                self.assertEqual(response.status_code, 422)
        self.session.add.assert_not_called()

    def test_anonymous_feedback_has_no_account_attached(self):
        self.authenticate()

        async def commit():
            self.session.add.call_args.args[0].feedback_id = self.feedback_id

        self.session.commit.side_effect = commit
        response = self.client.post("/api/v1/feedback", json={
            "category": "suggestion",
            "message": "Please add more exercises.",
            "anonymous": True,
            "user_id": str(self.user_id),
        })
        self.assertEqual(response.status_code, 201)
        self.assertIsNone(self.session.add.call_args.args[0].user_id)
        self.session.commit.assert_awaited_once()

    def test_failed_commit_returns_no_receipt(self):
        self.authenticate()
        self.session.commit.side_effect = RuntimeError("Database unavailable")
        response = self.client.post("/api/v1/feedback", json={
            "category": "bug", "message": "The practice page would not load.",
        })
        self.assertEqual(response.status_code, 500)


if __name__ == "__main__":
    unittest.main()
