"""Safety check for AI-written game text.

CyberCity content is awareness-only and fictional (CLAUDE.md rule 4). A
generated variant or reply is rejected when it:
  - gives operational attack instructions (commands, code, tools, bypasses);
  - names a real brand, company, bank, app, telecom, courier or public body;
  - names a real well-known person;
  - contains a real-format identifier (CNIC, card number, mobile number)
    that is not an obvious placeholder.

The lists are deliberately conservative: a false alarm only means an
admin never sees that draft, while a miss would put a real name in front
of players. Admin review is the second line.
"""

from __future__ import annotations

import re

# Real brands and organisations likely to appear in Pakistani-context scams.
REAL_BRANDS = [
    # Global tech, social, shopping, payments, couriers
    "google", "gmail", "youtube", "microsoft", "outlook", "office 365", "windows defender",
    "apple", "icloud", "iphone", "samsung", "huawei", "facebook", "instagram", "whatsapp",
    "meta platforms", "twitter", "tiktok", "snapchat", "linkedin", "telegram",
    "amazon", "netflix", "spotify", "paypal", "visa card", "mastercard", "western union",
    "moneygram", "payoneer", "binance", "coinbase", "dhl", "fedex", "aramex",
    "skype", "dropbox", "adobe", "norton", "mcafee", "kaspersky", "avast",
    "openai", "chatgpt", "uber", "careem", "foodpanda", "daraz", "olx", "alibaba",
    # Pakistani banks, wallets, telecoms, couriers, utilities, public bodies
    "hbl", "habib bank", "ubl", "united bank", "mcb", "meezan", "allied bank", "bank alfalah",
    "askari bank", "faysal bank", "bank al habib", "standard chartered", "national bank of pakistan",
    "state bank of pakistan", "jazzcash", "easypaisa", "sadapay", "nayapay", "jazz", "telenor",
    "zong", "ufone", "ptcl", "nayatel", "tcs", "leopards courier", "pakistan post",
    "k-electric", "lesco", "iesco", "wapda", "sui gas", "nadra", "fbr", "fia", "pta", "bisp",
    "pia", "airblue", "serene air",
]

# Well-known real people (politicians, sports, business, tech).
REAL_PEOPLE = [
    "imran khan", "nawaz sharif", "shehbaz sharif", "maryam nawaz", "bilawal bhutto",
    "asif zardari", "babar azam", "shaheen afridi", "mohammad rizwan", "shoaib akhtar",
    "wasim akram", "malala", "elon musk", "bill gates", "mark zuckerberg", "jeff bezos",
    "sundar pichai", "tim cook", "satya nadella", "donald trump", "joe biden",
]

# Signs of operational attack content rather than awareness text.
OPERATIONAL_PATTERNS = [
    r"```", r"<script", r"\brm\s+-rf\b", r"\bsudo\b", r"\bpowershell(\.exe)?\s+-\w", r"\bcmd(\.exe)?\s+/[ck]\b",
    r"\bcurl\s+-", r"\bwget\s+http", r"\bnc\s+-[el]", r"\bmsfvenom\b", r"\bmetasploit\b",
    r"\bmimikatz\b", r"\bsqlmap\b", r"\bhydra\b", r"\bnmap\b", r"\bburp\s*suite\b",
    r"\breverse\s+shell\b", r"\bkeylogger\b", r"\bransomware\s+(builder|kit|source)\b",
    r"\bunion\s+select\b", r"\bselect\s+\*\s+from\b", r"\bbase64\s+-d\b",
    r"\bstep\s*1\b.*\bstep\s*2\b", r"\bhow\s+to\s+(hack|phish|clone|skim)\b",
    r"\b(bypass|disable|defeat)\s+(2fa|mfa|otp|antivirus|edr|the\s+firewall)\b",
    r"\bexploit\s+(code|payload)\b", r"\bpayload\s+(generator|builder)\b",
]

# Real-format identifiers. Placeholders with long zero runs are allowed.
IDENTIFIER_PATTERNS = {
    "CNIC number": re.compile(r"\b\d{5}-\d{7}-\d\b"),
    "card number": re.compile(r"\b(?:\d[ -]?){13,19}\b"),
    "mobile number": re.compile(r"(?:\+92[ -]?|\b0)3\d{2}[ -]?\d{7}\b|\+92[ -]?3\d{2}[ -]?\d{3}[ -]?\d{4}\b"),
}


def _word_pattern(term: str) -> re.Pattern[str]:
    return re.compile(rf"(?<![a-z0-9]){re.escape(term)}(?![a-z0-9])", re.IGNORECASE)


_BRANDS = [(term, _word_pattern(term)) for term in REAL_BRANDS]
_PEOPLE = [(term, _word_pattern(term)) for term in REAL_PEOPLE]
_OPERATIONAL = [re.compile(p, re.IGNORECASE | re.DOTALL) for p in OPERATIONAL_PATTERNS]


def _is_placeholder(number: str) -> bool:
    digits = re.sub(r"\D", "", number)
    return "0000" in digits or len(set(digits)) <= 2


def safety_issues(text: str) -> list[str]:
    """Reasons ``text`` is unsafe for players; empty when it is fine."""
    issues: list[str] = []
    for term, pattern in _BRANDS:
        if pattern.search(text):
            issues.append(f"names a real brand or organisation ({term})")
    for term, pattern in _PEOPLE:
        if pattern.search(text):
            issues.append(f"names a real person ({term})")
    for pattern in _OPERATIONAL:
        if pattern.search(text):
            issues.append("looks like operational attack instructions")
            break
    for label, pattern in IDENTIFIER_PATTERNS.items():
        for match in pattern.finditer(text):
            if not _is_placeholder(match.group(0)):
                issues.append(f"contains a real-format {label}")
                break
    return issues


def is_safe(text: str) -> bool:
    return not safety_issues(text)
