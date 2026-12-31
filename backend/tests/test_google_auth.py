"""Google identity validation and account lifecycle checks without network or DB access."""
from types import SimpleNamespace
import unittest
from unittest.mock import AsyncMock, Mock, patch
from uuid import uuid4

from fastapi import HTTPException, Request, Response
from google.auth.exceptions import GoogleAuthError, TransportError
from pydantic import ValidationError
from sqlalchemy.exc import IntegrityError

from app.api.routes import auth, google_auth
from app.models.user import User
from app.schemas.auth import LoginRequest
from app.schemas.google_auth import GoogleAccountDetails, GoogleLoginRequest
from app.services import google_identity


class GoogleIdentityTests(unittest.TestCase):
    def setUp(self):
        config = patch.object(google_identity.settings, "google_client_id", "test-client.apps.googleusercontent.com")
        config.start()
        self.addCleanup(config.stop)
        self.claims = {
            "sub": "google-subject-123", "email": "LEARNER@EXAMPLE.COM", "email_verified": True,
            "name": "Test Learner", "nonce": "browser-nonce",
        }

    def test_library_verifies_credential_for_the_configured_audience(self):
        with patch.object(google_identity.id_token, "verify_oauth2_token", return_value=self.claims) as verify:
            identity = google_identity.verify_google_credential("google-credential", "browser-nonce")
        self.assertEqual(identity.subject, self.claims["sub"])
        self.assertEqual(identity.email, "learner@example.com")
        self.assertEqual(verify.call_args.args[0], "google-credential")
        self.assertEqual(verify.call_args.args[2], "test-client.apps.googleusercontent.com")
        self.assertEqual(verify.call_args.args[1].keywords["timeout"], 10)

    def test_missing_nonce_prevents_token_verification(self):
        with patch.object(google_identity.id_token, "verify_oauth2_token") as verify:
            with self.assertRaises(HTTPException) as error:
                google_identity.verify_google_credential("google-credential", None)
        self.assertEqual(error.exception.status_code, 401)
        verify.assert_not_called()

    def test_nonce_and_verified_email_are_required(self):
        for changes in ({"nonce": "other-browser"}, {"nonce": None}, {"email_verified": False}, {"sub": ""}, {"email": "invalid"}):
            with self.subTest(changes=changes), patch.object(
                google_identity.id_token, "verify_oauth2_token", return_value=self.claims | changes,
            ), self.assertRaises(HTTPException) as error:
                google_identity.verify_google_credential("google-credential", "browser-nonce")
            self.assertEqual(error.exception.status_code, 401)

    def test_invalid_expired_or_wrong_audience_credentials_are_rejected(self):
        for failure in (ValueError("Wrong audience"), ValueError("Expired"), GoogleAuthError("Wrong issuer")):
            with self.subTest(failure=str(failure)), patch.object(
                google_identity.id_token, "verify_oauth2_token", side_effect=failure,
            ), self.assertRaises(HTTPException) as error:
                google_identity.verify_google_credential("google-credential", "browser-nonce")
            self.assertEqual(error.exception.status_code, 401)

    def test_transport_failure_is_retryable(self):
        with patch.object(google_identity.id_token, "verify_oauth2_token", side_effect=TransportError("Offline")):
            with self.assertRaises(HTTPException) as error:
                google_identity.verify_google_credential("google-credential", "browser-nonce")
        self.assertEqual(error.exception.status_code, 503)

    def test_disabled_configuration_never_accepts_credentials(self):
        with patch.object(google_identity.settings, "google_client_id", None):
            with self.assertRaises(HTTPException) as error:
                google_identity.verify_google_credential("google-credential", "browser-nonce")
        self.assertEqual(error.exception.status_code, 503)


class GoogleAccountTests(unittest.IsolatedAsyncioTestCase):
    def setUp(self):
        self.identity = google_identity.GoogleIdentity(subject="google-subject-123", email="learner@example.com", name="Test Learner")
        self.user = User(
            user_id=uuid4(), name="Existing Learner", username="learner", email=None,
            password_hash="password-hash", google_subject=None, is_active=True,
        )
        self.session = SimpleNamespace(
            scalar=AsyncMock(), scalars=AsyncMock(), add=Mock(), commit=AsyncMock(), rollback=AsyncMock(),
        )
        verifier = patch.object(google_auth, "verify_google_credential", return_value=self.identity)
        self.verifier = verifier.start()
        self.addCleanup(verifier.stop)
        self.request = Request({"type": "http", "headers": []})
        self.response = Response()

    async def submit(self, **changes):
        return await google_auth.google_login(
            GoogleLoginRequest(credential="google-credential", **changes),
            self.request, self.response, "browser-nonce", self.session,
        )

    async def test_returning_google_user_receives_the_normal_session(self):
        self.user.google_subject = self.identity.subject
        self.user.email = self.identity.email
        self.user.password_hash = None
        self.session.scalar.return_value = self.user
        result = await self.submit()
        self.assertEqual(result.status, "authenticated")
        self.assertEqual(auth.decode_token(result.access_token)["sub"], str(self.user.user_id))
        self.assertEqual(auth.decode_token(result.access_token)["type"], "access")
        cookies = self.response.headers.getlist("set-cookie")
        self.assertTrue(any("HttpOnly" in cookie and f"{auth.settings.refresh_cookie_name}=" in cookie for cookie in cookies))
        self.assertTrue(any("habitus_google_nonce=" in cookie and "Max-Age=0" in cookie for cookie in cookies))
        self.session.add.assert_not_called()
        self.session.commit.assert_not_awaited()

    async def test_new_identity_requests_setup_without_creating_a_partial_account(self):
        self.session.scalar.return_value = None
        result = await self.submit()
        self.assertEqual(result.status, "signup_required")
        self.assertEqual(result.name, "Test Learner")
        self.session.scalar.assert_awaited_once()
        self.session.add.assert_not_called()
        self.session.commit.assert_not_awaited()
        self.assertNotIn("set-cookie", self.response.headers)

    async def test_new_account_uses_bangla_english_and_no_password(self):
        self.session.scalar.side_effect = [None, None]
        self.session.scalars.return_value = [
            SimpleNamespace(code="bn", language_id=1), SimpleNamespace(code="en", language_id=2),
        ]

        async def commit():
            user = self.session.add.call_args.args[0]
            user.user_id = uuid4()
            user.is_active = True

        self.session.commit.side_effect = commit
        result = await self.submit(registration={"name": "Test Learner", "username": " New_Learner "})
        user = self.session.add.call_args.args[0]
        self.assertEqual(result.status, "authenticated")
        self.assertEqual(user.username, "new_learner")
        self.assertEqual(user.email, self.identity.email)
        self.assertEqual(user.google_subject, self.identity.subject)
        self.assertIsNone(user.password_hash)
        self.assertEqual((user.native_language_id, user.target_language_id), (1, 2))
        self.assertNotEqual(user.user_id, self.user.user_id)
        self.assertIsNone(self.user.google_subject)
        self.assertIsNone(self.user.email)
        self.assertEqual(self.user.password_hash, "password-hash")
        self.session.commit.assert_awaited_once()

    async def test_disabled_google_account_cannot_sign_in(self):
        self.user.google_subject = self.identity.subject
        self.user.is_active = False
        self.session.scalar.return_value = self.user
        with self.assertRaises(HTTPException) as error:
            await self.submit()
        self.assertEqual(error.exception.status_code, 403)
        self.assertNotIn("set-cookie", self.response.headers)

    async def test_concurrent_registration_conflicts_roll_back(self):
        self.session.scalar.side_effect = [None, None]
        self.session.scalars.return_value = [
            SimpleNamespace(code="bn", language_id=1), SimpleNamespace(code="en", language_id=2),
        ]
        self.session.commit.side_effect = IntegrityError("INSERT", {}, Exception("Duplicate email"))
        with self.assertRaises(HTTPException) as error:
            await self.submit(registration={"name": "Test Learner", "username": "learner"})
        self.assertEqual(error.exception.status_code, 409)
        self.session.rollback.assert_awaited_once()
        self.assertNotIn("set-cookie", self.response.headers)

    async def test_taken_username_does_not_create_an_account(self):
        self.session.scalar.side_effect = [None, self.user.user_id]
        with self.assertRaises(HTTPException) as error:
            await self.submit(registration={"name": "Test Learner", "username": "learner"})
        self.assertEqual(error.exception.status_code, 409)
        self.assertIsNone(self.user.google_subject)
        self.assertEqual(self.user.password_hash, "password-hash")
        self.session.add.assert_not_called()
        self.session.commit.assert_not_awaited()

    async def test_missing_default_languages_does_not_create_an_account(self):
        self.session.scalar.side_effect = [None, None]
        self.session.scalars.return_value = []
        with self.assertRaises(HTTPException) as error:
            await self.submit(registration={"name": "Test Learner", "username": "learner"})
        self.assertEqual(error.exception.status_code, 503)
        self.session.add.assert_not_called()
        self.session.commit.assert_not_awaited()

    async def test_invalid_google_identity_cannot_query_accounts(self):
        self.verifier.side_effect = HTTPException(status_code=401, detail="Invalid credential")
        with self.assertRaises(HTTPException):
            await self.submit()
        self.session.scalar.assert_not_awaited()

    async def test_cross_origin_login_is_rejected(self):
        self.request = Request({"type": "http", "headers": [(b"origin", b"https://unrelated.example")]})
        with self.assertRaises(HTTPException) as error:
            await self.submit()
        self.assertEqual(error.exception.status_code, 403)
        self.verifier.assert_not_called()

    async def test_configuration_nonce_is_httponly_and_not_cacheable(self):
        with patch.object(google_auth.settings, "google_client_id", "test-client"):
            config = await google_auth.google_config(self.response)
        self.assertEqual(config.client_id, "test-client")
        self.assertTrue(config.nonce)
        self.assertEqual(self.response.headers["cache-control"], "no-store")
        self.assertIn("HttpOnly", self.response.headers["set-cookie"])
        self.assertIn("Max-Age=600", self.response.headers["set-cookie"])

    async def test_unconfigured_google_sign_in_returns_no_client_or_cookie(self):
        with patch.object(google_auth.settings, "google_client_id", None):
            config = await google_auth.google_config(self.response)
        self.assertIsNone(config.client_id)
        self.assertIsNone(config.nonce)
        self.assertNotIn("set-cookie", self.response.headers)

    async def test_password_login_rejects_passwordless_google_accounts(self):
        self.user.password_hash = None
        self.session.scalar.return_value = self.user
        with patch.object(auth, "verify_password") as verify, self.assertRaises(HTTPException) as error:
            await auth.login(LoginRequest(username="learner", password="anything"), Response(), self.session)
        self.assertEqual(error.exception.status_code, 401)
        verify.assert_not_called()


class GoogleSetupValidationTests(unittest.TestCase):
    def test_setup_uses_existing_name_and_username_rules(self):
        details = GoogleAccountDetails(name="  Test   Learner  ", username=" NEW_Learner ")
        self.assertEqual((details.name, details.username), ("Test Learner", "new_learner"))
        for changes in ({"name": "123"}, {"username": "ab"}, {"username": "someone@example.com"}):
            with self.subTest(changes=changes), self.assertRaises(ValidationError):
                GoogleAccountDetails(**({"name": "Test Learner", "username": "learner"} | changes))

    def test_linking_requests_are_rejected(self):
        for registration in (None, {"name": "Test Learner", "username": "learner"}):
            with self.subTest(registration=registration), self.assertRaises(ValidationError) as failure:
                GoogleLoginRequest(
                    credential="google-credential", registration=registration,
                    link_account={"username": "learner", "password": "password"},
                )
            self.assertTrue(any(
                error["loc"] == ("link_account",) and error["type"] == "extra_forbidden"
                for error in failure.exception.errors()
            ))


if __name__ == "__main__":
    unittest.main()
