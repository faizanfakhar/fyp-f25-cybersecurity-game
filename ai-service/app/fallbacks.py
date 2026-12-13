"""Deterministic fallbacks used when OpenAI is unavailable.

The SRS requires the platform to stay playable when the OpenAI API fails
(NFR-13). These scenarios are deliberately safe, reviewable drafts; an admin
still has to publish them before players can see them.
"""

from .models import (
    AttackType,
    ChatContext,
    ChatRequest,
    ScenarioGenerateRequest,
    ScenarioPayload,
)

MODULE_LABELS = {
    "banking": "banking and finance",
    "corporate": "corporate enterprise",
    "healthcare": "healthcare",
    "general": "general workplace",
}

ATTACK_TEMPLATES: list[dict] = [
    {
        "title": "Unexpected Payment Verification Email",
        "description": (
            "A supplier invoice arrives from a look-alike domain. The message says a "
            "payment will be cancelled unless the recipient opens a link and confirms "
            "banking details today."
        ),
        "attackType": "phishing",
        "choices": [
            {"id": "verify", "text": "Verify the sender and invoice through a known phone number."},
            {"id": "click", "text": "Open the link quickly and confirm the banking details."},
            {"id": "reply", "text": "Reply with the account number so the payment is not delayed."},
        ],
        "correctOptionId": "verify",
        "explanation": (
            "Out-of-band verification through a trusted contact stops invoice fraud. "
            "Urgency and a look-alike domain are common phishing indicators."
        ),
        "clues": [
            "The sender domain does not exactly match the real supplier.",
            "The message creates artificial urgency.",
            "The link asks for banking details instead of using an approved process.",
        ],
    },
    {
        "title": "Suspicious Password Reset Notification",
        "description": (
            "An employee receives a password reset warning with a shortened link. The "
            "page asks for the current password before allowing the reset."
        ),
        "attackType": "phishing",
        "choices": [
            {"id": "portal", "text": "Open the company portal directly and check the alert there."},
            {"id": "link", "text": "Use the shortened link and enter the current password."},
            {"id": "forward", "text": "Forward the link to colleagues to ask whether it is real."},
        ],
        "correctOptionId": "portal",
        "explanation": (
            "Navigate to the trusted service directly instead of following an emailed "
            "link. A password reset should never ask for the existing password."
        ),
        "clues": [
            "The link uses a shortener instead of the official domain.",
            "The page asks for the current password.",
            "The warning pressures the user to act immediately.",
        ],
    },
    {
        "title": "Ransomware Note on a Shared Drive",
        "description": (
            "Files on a shared drive are renamed with a new extension and a ransom note "
            "demands payment. Other machines may still be connected to the same drive."
        ),
        "attackType": "ransomware",
        "choices": [
            {"id": "isolate", "text": "Isolate affected devices, preserve evidence, and notify the response team."},
            {"id": "pay", "text": "Pay the ransom immediately so the files can be restored."},
            {"id": "delete", "text": "Delete every encrypted file and keep working normally."},
        ],
        "correctOptionId": "isolate",
        "explanation": (
            "Containment limits spread and preserves forensic evidence. Payment is not "
            "a reliable recovery method and may fund further attacks."
        ),
        "clues": [
            "Many files were renamed at once.",
            "A ransom note was written to the drive.",
            "Additional devices may still be able to spread the encryption.",
        ],
    },
    {
        "title": "Malicious Invoice Attachment",
        "description": (
            "A finance team receives an invoice archive from a new vendor. The archive "
            "contains an executable file and the email asks staff to enable macros."
        ),
        "attackType": "ransomware",
        "choices": [
            {"id": "report", "text": "Do not open the archive; report it to security and contact the vendor separately."},
            {"id": "macro", "text": "Enable macros so the invoice can display correctly."},
            {"id": "run", "text": "Run the executable on a personal laptop to inspect it."},
        ],
        "correctOptionId": "report",
        "explanation": (
            "Unexpected executables and macro requests are high-risk delivery methods. "
            "Report the message and verify the vendor through a separate channel."
        ),
        "clues": [
            "The vendor is new and the invoice was unexpected.",
            "The archive contains an executable file.",
            "The email asks the recipient to enable macros.",
        ],
    },
    {
        "title": "Caller Claiming to Be IT Support",
        "description": (
            "Someone claiming to be from IT support calls and asks for a one-time code "
            "to fix a problem on the employee's account. The caller refuses to provide a "
            "callback number."
        ),
        "attackType": "socialEngineering",
        "choices": [
            {"id": "callback", "text": "End the call and verify the request through the official IT service desk."},
            {"id": "code", "text": "Read the one-time code to the caller so the issue is fixed."},
            {"id": "remote", "text": "Install remote-access software the caller sends by email."},
        ],
        "correctOptionId": "callback",
        "explanation": (
            "Identity claims on a call are easy to fake. Verify through the official "
            "service desk and never share one-time codes or install unsolicited tools."
        ),
        "clues": [
            "The caller refuses independent verification.",
            "The request involves a one-time authentication code.",
            "The caller pressures the employee to install remote-access software.",
        ],
    },
    {
        "title": "Urgent Request From a Senior Executive",
        "description": (
            "A message appears to come from a senior executive and asks an employee to "
            "buy gift cards for a confidential client meeting, replying only by email."
        ),
        "attackType": "socialEngineering",
        "choices": [
            {"id": "verify", "text": "Verify the request using the executive's known contact details and normal approval process."},
            {"id": "buy", "text": "Buy the gift cards and send the codes immediately."},
            {"id": "reply", "text": "Reply by email asking for the executive's bank password."},
        ],
        "correctOptionId": "verify",
        "explanation": (
            "Executive impersonation relies on authority and secrecy. Confirm unusual "
            "financial requests through an independent, known channel."
        ),
        "clues": [
            "The request asks for secrecy and urgency.",
            "Payment is requested in an unusual form such as gift cards.",
            "The sender wants all communication kept inside email.",
        ],
    },
    {
        "title": "After-Hours Access Request",
        "description": (
            "A colleague asks a staff member to use their credentials to retrieve patient "
            "or customer records after hours, saying the request is too urgent for normal "
            "approval."
        ),
        "attackType": "insider",
        "choices": [
            {"id": "process", "text": "Follow the normal authorization process and refuse to share credentials."},
            {"id": "share", "text": "Share the login details because the colleague is trusted."},
            {"id": "lookup", "text": "Look up the records yourself and send them informally."},
        ],
        "correctOptionId": "process",
        "explanation": (
            "Credentials and access must stay tied to the individual who was authorized. "
            "Urgency is not a reason to bypass access controls or audit trails."
        ),
        "clues": [
            "The request bypasses the normal approval process.",
            "It asks someone to share an account credential.",
            "The work involves sensitive records and unusual timing.",
        ],
    },
    {
        "title": "Unlocked Workstation With Sensitive Data",
        "description": (
            "A staff member finds an unattended workstation logged into a sensitive system "
            "with patient or financial records visible on screen."
        ),
        "attackType": "insider",
        "choices": [
            {"id": "lock", "text": "Lock the screen and report the unattended session to the responsible team."},
            {"id": "read", "text": "Read the visible records to see whether anything looks suspicious."},
            {"id": "ignore", "text": "Leave it alone because it is not your workstation."},
        ],
        "correctOptionId": "lock",
        "explanation": (
            "Locking an unattended session reduces exposure. Report the event so access "
            "controls and awareness training can be improved."
        ),
        "clues": [
            "The session exposes sensitive records.",
            "The workstation is unattended and unlocked.",
            "Ignoring the situation leaves data available to anyone nearby.",
        ],
    },
    {
        "title": "Investment Offer With Guaranteed Returns",
        "description": (
            "A social media contact offers a guaranteed high-return investment and asks "
            "for an upfront deposit plus a copy of an identity document."
        ),
        "attackType": "scam",
        "choices": [
            {"id": "verify", "text": "Verify the company and offer independently before sharing money or identity data."},
            {"id": "deposit", "text": "Pay the deposit before the limited-time offer closes."},
            {"id": "id", "text": "Send identity documents to reserve the investment slot."},
        ],
        "correctOptionId": "verify",
        "explanation": (
            "Guaranteed returns and upfront payments are common investment scam signs. "
            "Check registration and advice through independent official sources."
        ),
        "clues": [
            "The return is described as guaranteed.",
            "A limited-time window creates pressure.",
            "Identity documents and an upfront payment are requested.",
        ],
    },
    {
        "title": "Fake Delivery Fee Message",
        "description": (
            "A message says a parcel is held and asks for a small delivery fee through an "
            "unfamiliar payment page. The tracking number does not match any known order."
        ),
        "attackType": "scam",
        "choices": [
            {"id": "official", "text": "Check the delivery directly with the courier's official app or website."},
            {"id": "payfee", "text": "Pay the small fee because the amount is low."},
            {"id": "card", "text": "Enter card details on the tracking page to release the parcel."},
        ],
        "correctOptionId": "official",
        "explanation": (
            "Small fees are used to harvest card details. Verify delivery status through "
            "the courier's official channel rather than an emailed link."
        ),
        "clues": [
            "The tracking number does not match a real order.",
            "Payment is requested through an unfamiliar page.",
            "The message uses a small fee to lower suspicion.",
        ],
    },
]


def _select_templates(
    attack_type: AttackType | None,
    avoid_titles: list[str],
    count: int,
) -> list[dict]:
    candidates = ATTACK_TEMPLATES
    if attack_type:
        matching = [item for item in ATTACK_TEMPLATES if item["attackType"] == attack_type]
        if matching:
            candidates = matching

    avoided = {title.strip().lower() for title in avoid_titles}
    preferred = [item for item in candidates if item["title"].lower() not in avoided]
    fallback = [item for item in candidates if item["title"].lower() in avoided]
    ordered = preferred + fallback

    selected: list[dict] = []
    while len(selected) < count:
        index = len(selected) % len(ordered)
        template = dict(ordered[index])
        if len(selected) >= len(ordered):
            template["title"] = f"{template['title']} Variant {len(selected) // len(ordered) + 1}"
        selected.append(template)
    return selected


def build_fallback_scenarios(request: ScenarioGenerateRequest) -> list[ScenarioPayload]:
    labels = MODULE_LABELS[request.module]
    templates = _select_templates(request.attackType, request.avoidTitles, request.count)

    scenarios: list[ScenarioPayload] = []
    for template in templates:
        description = f"In a {labels} setting, {template['description'][0].lower()}{template['description'][1:]}"
        scenarios.append(
            ScenarioPayload(
                title=template["title"],
                description=description,
                module=request.module,
                attackType=template["attackType"],
                difficulty=request.difficulty,
                choices=template["choices"],
                correctOptionId=template["correctOptionId"],
                explanation=template["explanation"],
                clues=template["clues"],
            )
        )
    return scenarios


CHAT_TOPICS: list[tuple[tuple[str, ...], str]] = [
    (
        ("phish", "email", "sender", "link"),
        ("Check the sender's exact domain, hover over links before clicking, and look for "
        "urgency or requests for credentials. Verify through a separate trusted channel. "
        "For this mission, compare those clues with the evidence in front of you rather "
        "than guessing from one detail."),
    ),
    (
        ("url", "ssl", "https", "domain", "website", "portal"),
        ("A padlock only means the connection is encrypted; it does not prove the site is "
        "genuine. Read the domain from right to left, watch for look-alike spellings, and "
        "compare the address with the organisation's official domain."),
    ),
    (
        ("password", "mfa", "otp", "2fa", "login"),
        ("Use unique passwords, enable multi-factor authentication, and never share a "
        "one-time code. Legitimate support staff do not need your password or an OTP to "
        "fix an account."),
    ),
    (
        ("ransom", "malware", "encrypt", "attachment"),
        ("Avoid opening unexpected executables or enabling macros. If encryption is "
        "suspected, disconnect the affected device from the network, preserve evidence, "
        "and contact the incident response team."),
    ),
    (
        ("social", "call", "urgency", "pressure", "executive"),
        ("Social engineering uses authority, urgency, and secrecy. Slow the interaction "
        "down, verify the person through a known contact route, and follow the normal "
        "approval process for money or sensitive data."),
    ),
    (
        ("report", "incident", "help"),
        ("Report suspected incidents quickly through the official channel. Include what "
        "you saw, when it happened, and which systems or accounts were involved, but do "
        "not investigate by opening suspicious files yourself."),
    ),
]

GENERIC_CHAT_REPLY = (
    "Look for evidence rather than relying on a single clue: check the sender or domain, "
    "the request being made, the urgency, and whether the channel is the expected one. "
    "Verify unusual requests through a separate trusted contact before acting."
)


def build_fallback_chat(request: ChatRequest) -> str:
    text = f"{request.message} {request.context.missionTitle or ''}".lower()
    for keywords, answer in CHAT_TOPICS:
        if any(keyword in text for keyword in keywords):
            return answer
    return GENERIC_CHAT_REPLY


def context_line(context: ChatContext) -> str:
    parts = []
    if context.module:
        parts.append(f"module={context.module}")
    if context.missionTitle:
        parts.append(f"mission={context.missionTitle}")
    if context.stage:
        parts.append(f"stage={context.stage}")
    return "; ".join(parts)
