"""Pydantic request and response schemas."""

from __future__ import annotations

from typing import Literal
from pydantic import BaseModel, Field


class RegisterRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=120)
    password: str = Field(..., min_length=6, max_length=128)
    name: str = Field(default="", max_length=60)


class LoginRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=120)
    password: str = Field(..., min_length=1, max_length=128)


class UserPasswordChange(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=6, max_length=128)


class OtpRequest(BaseModel):
    email: str = Field(..., min_length=5, max_length=120)


class OtpVerify(BaseModel):
    email: str = Field(..., min_length=5, max_length=120)
    code: str = Field(..., min_length=6, max_length=6)


class ProfileUpdate(BaseModel):
    name: str = Field(..., min_length=2, max_length=60)
    age: int = Field(..., ge=18, le=99)
    pronouns: str = Field(default="", max_length=30)
    gender: Literal["woman", "man", "nonbinary", "prefer_not_to_say"] = "prefer_not_to_say"
    looking_for: Literal["everyone", "women", "men", "nonbinary"] = "everyone"
    location: str = Field(..., min_length=2, max_length=80)
    occupation: str = Field(default="", max_length=80)
    neighborhood: str = Field(default="", max_length=60)
    bio: str = Field(default="", max_length=500)
    interests: list[str] = Field(default_factory=list, max_length=8)


class SwipeRequest(BaseModel):
    target_id: int
    direction: Literal["like", "pass", "superlike"]


class ChatRequestCreate(BaseModel):
    receiver_id: int
    intro_message: str = Field(default="", max_length=300)


class ChatRequestRespond(BaseModel):
    action: Literal["accept", "decline"]


class MessageCreate(BaseModel):
    body: str = Field(..., min_length=1, max_length=1000)


class ReportCreate(BaseModel):
    reported_user_id: int
    match_id: int | None = None
    reason: str = Field(..., min_length=2, max_length=80)
    details: str = Field(default="", max_length=500)


class ReportResolve(BaseModel):
    action: Literal["dismiss", "suspend"]
    resolution_note: str = Field(default="", max_length=300)


class OwnerPasswordRequest(BaseModel):
    password: str = Field(..., min_length=6, max_length=128)


class OwnerPasswordChange(BaseModel):
    current_password: str = Field(..., min_length=1, max_length=128)
    new_password: str = Field(..., min_length=6, max_length=128)


class AdminUserCreate(BaseModel):
    email: str = Field(..., min_length=5, max_length=120)
    password: str = Field(default="", max_length=128)
    name: str = Field(..., min_length=2, max_length=60)
    age: int = Field(default=24, ge=18, le=99)
    pronouns: str = Field(default="", max_length=30)
    gender: Literal["woman", "man", "nonbinary", "prefer_not_to_say"] = "prefer_not_to_say"
    looking_for: Literal["everyone", "women", "men", "nonbinary"] = "everyone"
    location: str = Field(..., min_length=2, max_length=80)
    occupation: str = Field(default="", max_length=80)
    neighborhood: str = Field(default="", max_length=60)
    bio: str = Field(default="", max_length=500)
    interests: list[str] = Field(default_factory=list, max_length=8)
    profile_completed: bool = True


class AdminUserUpdate(BaseModel):
    email: str | None = Field(default=None, min_length=5, max_length=120)
    password: str = Field(default="", max_length=128)
    name: str = Field(..., min_length=1, max_length=60)
    age: int = Field(..., ge=18, le=99)
    pronouns: str = Field(default="", max_length=30)
    gender: Literal["woman", "man", "nonbinary", "prefer_not_to_say"] = "prefer_not_to_say"
    looking_for: Literal["everyone", "women", "men", "nonbinary"] = "everyone"
    location: str = Field(default="", max_length=80)
    occupation: str = Field(default="", max_length=80)
    neighborhood: str = Field(default="", max_length=60)
    bio: str = Field(default="", max_length=500)
    interests: list[str] = Field(default_factory=list, max_length=8)
    profile_completed: bool = True
    is_suspended: bool = False


class SiteSettingsUpdate(BaseModel):
    app_name: str = Field(..., min_length=1, max_length=50)
    site_tagline: str = Field(default="", max_length=80)
    require_email_verification: bool = False


class QuestionnaireSubmission(BaseModel):
    answers: dict[str, Literal["A", "B", "C", "D", "E"]]
