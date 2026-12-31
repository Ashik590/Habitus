from functools import partial
import secrets

from fastapi import HTTPException
from google.auth.exceptions import GoogleAuthError, TransportError
from google.auth.transport.requests import Request
from google.oauth2 import id_token
from pydantic import BaseModel, EmailStr, Field, ValidationError
import requests

from app.core.config import settings


GOOGLE_NONCE_COOKIE = "habitus_google_nonce"
GOOGLE_NONCE_MAX_AGE = 600


class GoogleIdentity(BaseModel):
    subject: str = Field(min_length=1, max_length=255)
    email: EmailStr
    name: str


def verify_google_credential(credential: str, nonce: str | None) -> GoogleIdentity:
    if not settings.google_client_id:
        raise HTTPException(status_code=503, detail="Google sign-in is not configured.")
    if not nonce:
        raise HTTPException(status_code=401, detail="Google sign-in expired. Choose your Google account again.")

    try:
        with requests.Session() as session:
            claims = id_token.verify_oauth2_token(
                credential, partial(Request(session=session), timeout=10), settings.google_client_id,
            )
        token_nonce = claims.get("nonce")
        if not isinstance(token_nonce, str) or not secrets.compare_digest(token_nonce, nonce):
            raise ValueError("Nonce mismatch")
        if claims.get("email_verified") is not True:
            raise ValueError("A verified Google email is required")
        return GoogleIdentity(
            subject=claims["sub"], email=str(claims["email"]).strip().lower(),
            name=str(claims.get("name") or "")[:100],
        )
    except TransportError as exc:
        raise HTTPException(status_code=503, detail="Could not reach Google. Please try again.") from exc
    except (GoogleAuthError, ValueError, KeyError, TypeError, ValidationError) as exc:
        raise HTTPException(status_code=401, detail="Could not verify Google sign-in. Choose your Google account again.") from exc
