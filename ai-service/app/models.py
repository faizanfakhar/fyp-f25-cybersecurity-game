"""Request and response models for the Sentinel AI service."""

from typing import Literal

from pydantic import BaseModel, Field, field_validator, model_validator

ModuleName = Literal["banking", "corporate", "healthcare", "general"]
AttackType = Literal["phishing", "ransomware", "socialEngineering", "insider", "scam"]


class ScenarioChoice(BaseModel):
    id: str = Field(min_length=1, max_length=40, pattern=r"^[a-zA-Z0-9_-]+$")
    text: str = Field(min_length=1, max_length=300)

    @field_validator("id", "text")
    @classmethod
    def strip_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("must not be blank")
        return cleaned


class ScenarioPayload(BaseModel):
    """One reviewable cybersecurity scenario.

    ``correctOptionId`` and ``explanation`` are answer-key material. The
    Express API strips them before sending published content to players.
    """

    title: str = Field(min_length=5, max_length=150)
    description: str = Field(min_length=20, max_length=2000)
    module: ModuleName
    attackType: AttackType
    difficulty: int = Field(ge=1, le=5)
    choices: list[ScenarioChoice] = Field(min_length=2, max_length=6)
    correctOptionId: str = Field(min_length=1, max_length=40)
    explanation: str = Field(min_length=10, max_length=1200)
    clues: list[str] = Field(default_factory=list, max_length=8)

    @field_validator("title", "description", "explanation", "correctOptionId")
    @classmethod
    def strip_required_text(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("must not be blank")
        return cleaned

    @field_validator("clues")
    @classmethod
    def clean_clues(cls, clues: list[str]) -> list[str]:
        cleaned = [clue.strip() for clue in clues if clue.strip()]
        if any(len(clue) > 300 for clue in cleaned):
            raise ValueError("each clue must be 300 characters or fewer")
        return cleaned

    @model_validator(mode="after")
    def validate_choices(self) -> "ScenarioPayload":
        choice_ids = [choice.id for choice in self.choices]
        if len(choice_ids) != len(set(choice_ids)):
            raise ValueError("choice ids must be unique")
        if self.correctOptionId not in choice_ids:
            raise ValueError("correctOptionId must reference one of the choices")
        return self


class PerformanceContext(BaseModel):
    missionsCompleted: int = Field(default=0, ge=0)
    averageScore: int = Field(default=0, ge=0)
    recentAccuracy: float | None = Field(default=None, ge=0, le=100)


class ScenarioGenerateRequest(BaseModel):
    module: ModuleName
    difficulty: int = Field(default=2, ge=1, le=5)
    attackType: AttackType | None = None
    count: int = Field(default=1, ge=1, le=3)
    notes: str | None = Field(default=None, max_length=500)
    performance: PerformanceContext = Field(default_factory=PerformanceContext)
    avoidTitles: list[str] = Field(default_factory=list, max_length=20)


class ScenarioGenerateResponse(BaseModel):
    scenarios: list[ScenarioPayload]
    model: str
    fallback: bool
    latencyMs: int


class ScenarioValidateResponse(BaseModel):
    valid: bool
    scenario: ScenarioPayload


class ChatMessage(BaseModel):
    role: Literal["user", "assistant"]
    content: str = Field(min_length=1, max_length=2000)

    @field_validator("content")
    @classmethod
    def strip_content(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("must not be blank")
        return cleaned


class ChatContext(BaseModel):
    module: ModuleName | None = None
    missionTitle: str | None = Field(default=None, max_length=200)
    stage: str | None = Field(default=None, max_length=80)
    scenarioText: str | None = Field(default=None, max_length=3000)
    answerLabels: list[str] = Field(default_factory=list, max_length=10)


class ChatRequest(BaseModel):
    message: str = Field(min_length=1, max_length=1000)
    history: list[ChatMessage] = Field(default_factory=list, max_length=20)
    context: ChatContext = Field(default_factory=ChatContext)

    @field_validator("message")
    @classmethod
    def strip_message(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("must not be blank")
        return cleaned

    @field_validator("context")
    @classmethod
    def clean_answer_labels(cls, context: ChatContext) -> ChatContext:
        context.answerLabels = [
            label.strip().lower()
            for label in context.answerLabels
            if label.strip() and len(label.strip()) <= 50
        ]
        return context


class ChatResponse(BaseModel):
    reply: str
    model: str
    fallback: bool
    filtered: bool = False
    tokensUsed: int = 0
