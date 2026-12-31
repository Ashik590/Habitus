import secrets

from fastapi import APIRouter, Cookie, Depends, HTTPException, Request, Response
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.ext.asyncio import AsyncSession

from app.api.routes.auth import build_access_token, set_refresh_cookie
from app.core.config import settings
from app.db.session import get_database_session
from app.models.language import Language
from app.models.user import User
from app.schemas.google_auth import GoogleConfigResponse, GoogleLoginRequest, GoogleSessionResponse, GoogleSetupResponse
from app.services.google_identity import GOOGLE_NONCE_COOKIE, GOOGLE_NONCE_MAX_AGE, verify_google_credential


router = APIRouter(prefix="/auth/google", tags=["Authentication"])


@router.get("/config", response_model=GoogleConfigResponse)
async def google_config(response: Response) -> GoogleConfigResponse:
    response.headers["Cache-Control"] = "no-store"
    nonce = secrets.token_urlsafe(32) if settings.google_client_id else None
    if nonce:
        response.set_cookie(
            key=GOOGLE_NONCE_COOKIE, value=nonce, max_age=GOOGLE_NONCE_MAX_AGE,
            httponly=True, secure=settings.refresh_cookie_secure,
            samesite=settings.refresh_cookie_samesite, path=f"{settings.api_v1_prefix}/auth",
        )
    return GoogleConfigResponse(client_id=settings.google_client_id or None, nonce=nonce)


@router.post("", response_model=GoogleSessionResponse | GoogleSetupResponse)
async def google_login(
    submission: GoogleLoginRequest,
    request: Request,
    response: Response,
    nonce: str | None = Cookie(default=None, alias=GOOGLE_NONCE_COOKIE),
    session: AsyncSession = Depends(get_database_session),
) -> GoogleSessionResponse | GoogleSetupResponse:
    response.headers["Cache-Control"] = "no-store"
    origin = request.headers.get("origin")
    if origin and origin != settings.frontend_origin.rstrip("/"):
        raise HTTPException(status_code=403, detail="Google sign-in must start from Habitus.")
    identity = await run_in_threadpool(verify_google_credential, submission.credential, nonce)
    user = await session.scalar(select(User).where(User.google_subject == identity.subject))

    if user is None:
        if submission.registration is None:
            return GoogleSetupResponse(status="signup_required", name=identity.name, email=identity.email)
        existing_username = await session.scalar(
            select(User.user_id).where(User.username == submission.registration.username)
        )
        if existing_username is not None:
            raise HTTPException(status_code=409, detail="This username is already taken.")
        languages = list(await session.scalars(
            select(Language).where(Language.code.in_(["bn", "en"]), Language.is_active.is_(True))
        ))
        by_code = {language.code: language for language in languages}
        if "bn" not in by_code or "en" not in by_code:
            raise HTTPException(status_code=503, detail="Default practice languages are unavailable. Please try again later.")
        user = User(
            name=submission.registration.name, username=submission.registration.username,
            email=identity.email, google_subject=identity.subject, password_hash=None,
            native_language_id=by_code["bn"].language_id, target_language_id=by_code["en"].language_id,
        )
        session.add(user)
        try:
            await session.commit()
        except IntegrityError as exc:
            await session.rollback()
            raise HTTPException(status_code=409, detail="This username, email, or Google account is already in use. Please try signing in again.") from exc

    if not user.is_active:
        raise HTTPException(status_code=403, detail="This account is inactive.")
    set_refresh_cookie(response, user.user_id)
    response.delete_cookie(
        GOOGLE_NONCE_COOKIE, path=f"{settings.api_v1_prefix}/auth",
        secure=settings.refresh_cookie_secure, httponly=True, samesite=settings.refresh_cookie_samesite,
    )
    return GoogleSessionResponse(access_token=build_access_token(user.user_id).access_token)
