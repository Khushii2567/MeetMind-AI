from typing import Literal

from pydantic import BaseModel, EmailStr, Field


class Register(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)


class Login(BaseModel):
    email: EmailStr
    password: str = Field(max_length=72)


class StartRecording(BaseModel):
    title: str = Field(default="", max_length=200)
    recording_type: Literal["meeting", "video"] = "meeting"
    source_platform: str = Field(default="browser", max_length=40)
    language: Literal["auto", "en", "hi"] = "auto"
    source_url: str = Field(default="", max_length=500)
    consent: bool = False


class StopRecording(BaseModel):
    recording_id: str


class SegmentEdit(BaseModel):
    text: str = Field(min_length=1, max_length=5000)


class SpeakerNames(BaseModel):
    names: dict[str, str]


class TaskIn(BaseModel):
    recording_id: str
    description: str = Field(min_length=1, max_length=1000)
    assigned_to: str = "Not specified"
    deadline: str = "Not specified"
    priority: Literal["Low", "Medium", "High"] = "Medium"


class TaskPatch(BaseModel):
    description: str | None = Field(default=None, min_length=1, max_length=1000)
    assigned_to: str | None = None
    deadline: str | None = None
    priority: Literal["Low", "Medium", "High"] | None = None
    status: Literal["Pending", "Completed"] | None = None


class ChatIn(BaseModel):
    question: str = Field(min_length=1, max_length=2000)


class YouTubeIn(BaseModel):
    url: str = Field(max_length=500)
    use_captions: bool = True
    language: Literal["auto", "en", "hi"] = "auto"
