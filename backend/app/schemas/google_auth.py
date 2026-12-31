from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator

from app.schemas.auth import AccessTokenResponse
from app.schemas.user import UserRegister


class GoogleAccountDetails(BaseModel):
    name: str = Field(min_length=2, max_length=100)
    username: str = Field(min_length=3, max_length=30)

    @field_validator("name")
    @classmethod
    def normalize_name(cls, value: str) -> str:
        return UserRegister.normalize_name(value)

    @field_validator("username", mode="before")
    @classmethod
    def normalize_username(cls, value: object) -> str:
        return UserRegister.normalize_username(value)


class GoogleLoginRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    credential: str = Field(min_length=1, max_length=20000)
    registration: GoogleAccountDetails | None = None


class GoogleConfigResponse(BaseModel):
    client_id: str | None
    nonce: str | None


class GoogleSetupResponse(BaseModel):
    status: Literal["signup_required"]
    name: str
    email: EmailStr


class GoogleSessionResponse(AccessTokenResponse):
    status: Literal["authenticated"] = "authenticated"
