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

    def evaluation_report(self, **changes):
        report = {
            "exercise_id": 130,
            "exercise_prompt": "আমি প্রতিদিন স্কুলে যাই।",
            "recognized_translation": "I go to school every day.",
            "is_valid_response": True,
            "accuracy_score": 95,
            "grammar_score": 90,
            "naturalness_score": 85,
            "fluency_score": 80,
            "overall_score": 88.5,
            "feedback": ["Use a more natural expression.", "Avoid repeating the opening."],
        }
        return report | changes

    def test_evaluation_report_requires_login(self):
        response = self.client.post(
            "/api/v1/feedback/evaluation-reports", json=self.evaluation_report(),
        )
        self.assertEqual(response.status_code, 401)
        self.session.add.assert_not_called()

    def test_evaluation_reports_keep_valid_and_invalid_snapshots(self):
        self.authenticate()

        async def commit():
            self.session.add.call_args.args[0].feedback_id = self.feedback_id

        self.session.commit.side_effect = commit
        for valid in (True, False):
            with self.subTest(valid=valid):
                report = self.evaluation_report(
                    is_valid_response=valid,
                    recognized_translation="I go to school every day." if valid else "",
                    accuracy_score=95 if valid else 0,
                    grammar_score=90 if valid else 0,
                    naturalness_score=85 if valid else 0,
                    fluency_score=80 if valid else 0,
                    overall_score=88.5 if valid else 0,
                    message="  Please review this result.  ",
                    user_id=str(uuid4()), category="bug", anonymous=True,
                )
                response = self.client.post("/api/v1/feedback/evaluation-reports", json=report)
                self.assertEqual(response.status_code, 201)
                self.assertEqual(response.json(), {"feedback_id": str(self.feedback_id)})
                saved = self.session.add.call_args.args[0]
                self.assertEqual(saved.user_id, self.user_id)
                self.assertEqual(saved.category, "evaluation")
                sections = saved.message.split("\n\n")
                self.assertEqual(sections[0], "Exercise #130")
                self.assertEqual(sections[1], f"Exercise prompt\n{report['exercise_prompt']}")
                self.assertEqual(sections[2], f"Detected speech\n{report['recognized_translation'] or 'No transcript available'}")
                self.assertIn("Valid response" if valid else "Invalid response", sections[3])
                self.assertIn(f"Accuracy — {report['accuracy_score']}/100", sections[3])
                self.assertIn(f"Grammar — {report['grammar_score']}/100", sections[3])
                self.assertIn(f"Naturalness — {report['naturalness_score']}/100", sections[3])
                self.assertIn(f"Fluency — {report['fluency_score']}/100", sections[3])
                self.assertIn(f"Overall score — {report['overall_score']}/100", sections[3])
                self.assertEqual(sections[4], "Feedback\n1. Use a more natural expression.\n2. Avoid repeating the opening.")
                self.assertEqual(sections[5], "User message\nPlease review this result.")

    def test_report_accepts_empty_comment_and_more_than_3000_characters(self):
        self.authenticate()

        async def commit():
            self.session.add.call_args.args[0].feedback_id = self.feedback_id

        self.session.commit.side_effect = commit
        response = self.client.post(
            "/api/v1/feedback/evaluation-reports",
            json=self.evaluation_report(feedback=["x" * 4000], message=""),
        )
        self.assertEqual(response.status_code, 201)
        saved = self.session.add.call_args.args[0]
        self.assertGreater(len(saved.message), 3000)
        self.assertIn("x" * 4000, saved.message)
        self.assertTrue(saved.message.endswith("User message\nNone provided"))

    def test_invalid_report_lengths_and_scores_are_rejected(self):
        self.authenticate()
        for changes in (
            {"message": "x" * 1001},
            {"accuracy_score": 101},
            {"exercise_prompt": ""},
            {"exercise_id": 0},
            {"exercise_prompt": "x" * 10000, "recognized_translation": "x" * 10000,
             "feedback": ["x" * 10000]},
        ):
            with self.subTest(changes=list(changes)):
                response = self.client.post(
                    "/api/v1/feedback/evaluation-reports", json=self.evaluation_report(**changes),
                )
                self.assertEqual(response.status_code, 422)
        self.session.add.assert_not_called()

    def test_failed_report_commit_returns_no_receipt(self):
        self.authenticate()
        self.session.commit.side_effect = RuntimeError("Database unavailable")
        response = self.client.post(
            "/api/v1/feedback/evaluation-reports", json=self.evaluation_report(),
        )
        self.assertEqual(response.status_code, 500)


if __name__ == "__main__":
    unittest.main()
