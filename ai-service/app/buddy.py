"""Cyber Buddy (the phone chatbot) and the one-line debrief tip.

These are the only live AI features (CLAUDE.md rule 5). Both are cached and
rate-limited by the Express API; here every reply is filtered so it never
names the right choice, and checked for real names and attack content.
When the provider is unavailable a fixed tip for the attack type is used.
"""

from __future__ import annotations

from pydantic import BaseModel, Field, field_validator

from . import llm
from .prompts import load_prompt
from .providers import sanitize_chat_reply
from .safety import safety_issues

# One habit per CyberCity attack type (server CITY_ATTACK_TYPES).
FIXED_TIPS: dict[str, str] = {
    "phishing": "Before you click, read the sender's real address and hover over the link: a look-alike domain is the giveaway.",
    "smishing": "Delivery firms and banks don't ask for fees or codes by SMS. Check in the official app instead of tapping the link.",
    "vishing": "Hang up and call back on the number printed on your card. A real bank never asks you to read out a code.",
    "skimming": "Wiggle the card slot, cover your PIN and prefer ATMs inside a branch.",
    "qr": "Check where a QR code leads before paying, and pay through the official app or the machine itself.",
    "wifi": "Ask staff for the real network name, and use mobile data or a VPN for anything sensitive on public Wi-Fi.",
    "malware": "Install updates only from your device's own settings, and never open double-extension files like .pdf.exe.",
    "password": "Use a long passphrase per account and let a password manager remember them.",
    "mfa-fatigue": "Deny sign-in requests you didn't start, then change that password straight away.",
    "social-engineering": "Staff who are really new can be checked: ask for the manager before sharing anything.",
    "bec": "Payment details that change by email get a phone call to a number you already have.",
    "deepfake": "Verify urgent money requests through a second channel, even when the face and voice look right.",
    "brute-force": "Long unique passwords, MFA and lock-outs stop password guessing.",
    "physical": "Let secure doors close behind you; visitors and deliveries go through reception.",
    "insider": "Give each person only the access their job needs, and report colleagues who ask for more.",
    "privacy": "Only open the records your job needs, and report anyone asking for more.",
    "ransomware": "Isolate infected machines fast, protect critical systems first and keep offline backups.",
    "iot": "Change default passwords, update firmware and keep devices on their own network.",
    "ics": "Trust independent gauges and hard-wired safety systems when screens and reality disagree.",
    "coordinated": "When everything happens at once, protect people first, then money, then the rest.",
}
GENERAL_TIP = (
    "Slow down when a message is urgent, check who really sent it, and verify through a channel you already trust."
)


def fixed_tip(attack_type: str | None) -> str:
    return FIXED_TIPS.get((attack_type or "").lower(), GENERAL_TIP)


# ── Cyber Buddy ──────────────────────────────────────────────


class BuddyMessage(BaseModel):
    role: str = Field(pattern=r"^(user|assistant)$")
    content: str = Field(min_length=1, max_length=1000)


class BuddyContext(BaseModel):
    location: str | None = Field(default=None, max_length=40)
    attackType: str | None = Field(default=None, max_length=40)
    encounterOpen: bool = False
    # Words that would give the answer away while an attempt is open
    # (for example "scam", "safe"); replies using them are replaced.
    answerLabels: list[str] = Field(default_factory=list, max_length=10)


class BuddyRequest(BaseModel):
    message: str = Field(min_length=1, max_length=500)
    history: list[BuddyMessage] = Field(default_factory=list, max_length=10)
    context: BuddyContext = Field(default_factory=BuddyContext)

    @field_validator("message")
    @classmethod
    def strip(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("must not be blank")
        return cleaned


class BuddyResponse(BaseModel):
    reply: str
    model: str
    provider: str
    promptVersion: str
    fallback: bool
    filtered: bool = False
    tokensUsed: int = 0


def _context_line(context: BuddyContext) -> str:
    parts = []
    if context.location:
        parts.append(f"The player is at: {context.location}.")
    if context.attackType:
        parts.append(f"Attack type nearby: {context.attackType}.")
    parts.append(
        "An attack is in progress right now: do not reveal the answer."
        if context.encounterOpen
        else "No attack is in progress."
    )
    return " ".join(parts)


async def buddy_reply(request: BuddyRequest) -> BuddyResponse:
    version, system = load_prompt("chat")
    labels = [label.lower() for label in request.context.answerLabels]
    try:
        result = await llm.complete(
            [
                {"role": "system", "content": f"{system}\n\n{_context_line(request.context)}"},
                *({"role": m.role, "content": m.content} for m in request.history[-10:]),
                {"role": "user", "content": request.message},
            ],
            temperature=0.4,
            max_tokens=220,
        )
        reply, filtered = sanitize_chat_reply(result.text, labels if request.context.encounterOpen else [])
        if safety_issues(reply):
            reply, filtered = fixed_tip(request.context.attackType), True
        return BuddyResponse(
            reply=reply,
            model=result.model,
            provider=llm.provider_name(),
            promptVersion=version,
            fallback=False,
            filtered=filtered,
            tokensUsed=result.tokens,
        )
    except llm.ProviderUnavailable:
        return BuddyResponse(
            reply=fixed_tip(request.context.attackType),
            model="fixed-tips",
            provider=llm.provider_name(),
            promptVersion=version,
            fallback=True,
        )


# ── Debrief tip ──────────────────────────────────────────────


class TipRequest(BaseModel):
    attackType: str = Field(min_length=1, max_length=40)
    outcome: str = Field(pattern=r"^(blocked|breach)$")
    # How often the player blocks this attack type (0-1), when known.
    successBand: str = Field(default="unknown", pattern=r"^(low|mid|high|unknown)$")
    lesson: str = Field(default="", max_length=400)


class TipResponse(BaseModel):
    tip: str
    model: str
    provider: str
    promptVersion: str
    fallback: bool


MAX_TIP = 220


async def debrief_tip(request: TipRequest) -> TipResponse:
    version, system = load_prompt("tip")
    brief = (
        f"Attack type: {request.attackType}. Outcome: {request.outcome}. "
        f"How often this player blocks this attack type: {request.successBand}. "
        f"Lesson shown to them: {request.lesson or 'none'}"
    )
    try:
        result = await llm.complete(
            [{"role": "system", "content": system}, {"role": "user", "content": brief}],
            temperature=0.6,
            max_tokens=90,
        )
        tip = " ".join(result.text.strip().strip('"').split())
        if not tip or len(tip) > MAX_TIP or safety_issues(tip):
            raise llm.ProviderUnavailable("tip failed the checks")
        return TipResponse(
            tip=tip,
            model=result.model,
            provider=llm.provider_name(),
            promptVersion=version,
            fallback=False,
        )
    except llm.ProviderUnavailable:
        return TipResponse(
            tip=fixed_tip(request.attackType),
            model="fixed-tips",
            provider=llm.provider_name(),
            promptVersion=version,
            fallback=True,
        )
