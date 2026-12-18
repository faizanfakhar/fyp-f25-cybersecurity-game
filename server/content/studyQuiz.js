// ============================================================
// content/studyQuiz.js — the 15-question awareness quiz for the
// pre-test / post-test study (Phase 10, GAME_PLAN §1).
//
// The same 15 questions are asked before the first play and after
// a session, in a different random order each time, with the
// options shuffled. Correct answers stay on the server; players see
// them only after the post-test.
//
// Awareness only: recognition and defence, fictional Pakistani
// names, banks and couriers, amounts in rupees (CLAUDE.md rule 4).
// ============================================================

const QUIZ_VERSION = "v1";

/** @type {Array<{ id: string, topic: string, prompt: string, options: Array<{ id: string, text: string }>, correct: string, explanation: string }>} */
const QUESTIONS = [
  {
    id: "q01",
    topic: "phishing",
    prompt:
      "An email from \"Sapphire Bank Security\" says your account will be closed today unless you confirm your details through a link. What is the safest thing to do?",
    options: [
      { id: "a", text: "Click the link quickly so the account is not closed" },
      { id: "b", text: "Reply to the email and ask if it is real" },
      { id: "c", text: "Ignore the link and check by opening the bank's app or calling the number on your card" },
      { id: "d", text: "Forward it to friends to warn them, then click the link" },
    ],
    correct: "c",
    explanation: "Urgency plus a link is a classic phishing pattern. Reach the bank through a channel you already trust, never through the message.",
  },
  {
    id: "q02",
    topic: "phishing",
    prompt: "Which sender address is the strongest warning sign in an email that claims to be from \"Indus Mart\"?",
    options: [
      { id: "a", text: "orders@indusmart.pk" },
      { id: "b", text: "support@indusmart-orders-verify.com" },
      { id: "c", text: "noreply@indusmart.pk" },
      { id: "d", text: "All of them are equally safe" },
    ],
    correct: "b",
    explanation: "Look-alike domains add words to a real name. The part just before the last dot (here \"indusmart-orders-verify\") is the real owner of the address.",
  },
  {
    id: "q03",
    topic: "smishing",
    prompt: "You get an SMS: \"SwiftPak Courier: your parcel is on hold, pay Rs 85 customs at swiftpak-release.info\". You are not expecting a parcel. What should you do?",
    options: [
      { id: "a", text: "Pay the Rs 85, it is a small amount" },
      { id: "b", text: "Delete it or report it; check any real parcel on the courier's official app" },
      { id: "c", text: "Reply STOP to the number" },
      { id: "d", text: "Open the link only to see what it says" },
    ],
    correct: "b",
    explanation: "Small fees are a hook to collect card details. Replying confirms your number is active, and opening the link can expose you to a fake page.",
  },
  {
    id: "q04",
    topic: "vishing",
    prompt: "A caller says they are from your bank's fraud team and asks for the OTP you just received \"to block a suspicious payment\". What do you do?",
    options: [
      { id: "a", text: "Give the OTP, the caller is trying to help" },
      { id: "b", text: "Give only the first three digits" },
      { id: "c", text: "Hang up and call the bank's number from the back of your card" },
      { id: "d", text: "Ask the caller to send the request by SMS instead" },
    ],
    correct: "c",
    explanation: "Banks never ask for an OTP. Anyone asking for it is trying to approve a payment or a login with it.",
  },
  {
    id: "q05",
    topic: "passwords",
    prompt: "Which is the best password habit?",
    options: [
      { id: "a", text: "One strong password used on every site" },
      { id: "b", text: "A long, unique passphrase for each account, stored in a password manager" },
      { id: "c", text: "Your name plus your birth year, changed every month" },
      { id: "d", text: "Writing passwords in a notes app called \"Passwords\"" },
    ],
    correct: "b",
    explanation: "Reused passwords let one leak open every account. Long unique passphrases in a manager are both strong and practical.",
  },
  {
    id: "q06",
    topic: "mfa",
    prompt: "Late at night your phone shows many login approval requests you did not start. What should you do?",
    options: [
      { id: "a", text: "Approve one so they stop" },
      { id: "b", text: "Deny them, change the account password and report it" },
      { id: "c", text: "Turn the phone off until morning" },
      { id: "d", text: "Ignore them, they are a glitch" },
    ],
    correct: "b",
    explanation: "Repeated prompts mean someone already has your password and hopes you approve by mistake (MFA fatigue). Deny, then change the password.",
  },
  {
    id: "q07",
    topic: "qr",
    prompt: "A sticker with a QR code has been pasted over the original one on a parking meter. What is the risk?",
    options: [
      { id: "a", text: "None, QR codes cannot be faked" },
      { id: "b", text: "It may lead to a fake payment page that steals card details" },
      { id: "c", text: "It may damage your phone's camera" },
      { id: "d", text: "It only matters on iPhones" },
    ],
    correct: "b",
    explanation: "A QR code is just a link. Check the address it opens before paying, and be wary of stickers placed over the original.",
  },
  {
    id: "q08",
    topic: "skimmer",
    prompt: "At an ATM the card slot feels loose and sticks out further than usual. What should you do?",
    options: [
      { id: "a", text: "Push the card in harder" },
      { id: "b", text: "Use it but cover the keypad" },
      { id: "c", text: "Do not use it; use another ATM and tell the bank" },
      { id: "d", text: "Pull the slot off yourself" },
    ],
    correct: "c",
    explanation: "A loose or bulky slot can be a skimmer that copies the card. Covering the PIN helps, but the safest choice is another machine.",
  },
  {
    id: "q09",
    topic: "wifi",
    prompt: "You are at a café with free Wi-Fi called \"Cafe_Free_WiFi\". What is the safest way to check your bank balance?",
    options: [
      { id: "a", text: "Use the café Wi-Fi, it has a nice name" },
      { id: "b", text: "Use mobile data, or a trusted VPN if you must use public Wi-Fi" },
      { id: "c", text: "Use the café Wi-Fi in a private browser tab" },
      { id: "d", text: "Ask the person at the next table which network they use" },
    ],
    correct: "b",
    explanation: "Anyone can create a network with a friendly name. Private tabs hide history, not traffic.",
  },
  {
    id: "q10",
    topic: "ransomware",
    prompt: "What protects you best against losing files to ransomware?",
    options: [
      { id: "a", text: "Paying the ransom quickly" },
      { id: "b", text: "Regular backups kept offline or separate from the computer, and updated software" },
      { id: "c", text: "Keeping all files on the desktop" },
      { id: "d", text: "Renaming important files" },
    ],
    correct: "b",
    explanation: "Offline backups let you restore without paying, and updates close the holes ransomware often uses.",
  },
  {
    id: "q11",
    topic: "malware",
    prompt: "You find a USB drive labelled \"Salaries 2026\" in the office car park. What should you do?",
    options: [
      { id: "a", text: "Plug it into your work PC to find the owner" },
      { id: "b", text: "Plug it into a home PC instead" },
      { id: "c", text: "Hand it to IT or security without plugging it in" },
      { id: "d", text: "Keep it, it might be useful" },
    ],
    correct: "c",
    explanation: "Dropped drives are a known way to get malware inside. A tempting label is part of the bait.",
  },
  {
    id: "q12",
    topic: "deepfake",
    prompt: "On a video call your company's director asks you to urgently transfer Rs 4,500,000 to a new supplier and keep it confidential. What should you do?",
    options: [
      { id: "a", text: "Transfer it, the director is on video" },
      { id: "b", text: "Verify through a separate, known channel and follow the normal approval process" },
      { id: "c", text: "Transfer half now and half later" },
      { id: "d", text: "Ask the director to turn the camera off and on again" },
    ],
    correct: "b",
    explanation: "Video and voice can be faked. Urgency, secrecy and a new account together call for a check through a channel you already trust.",
  },
  {
    id: "q13",
    topic: "updates",
    prompt: "A pop-up on a website says \"Your browser is out of date! Download the update now\". What should you do?",
    options: [
      { id: "a", text: "Download it from the pop-up" },
      { id: "b", text: "Close it and update through the browser's own settings or the official app store" },
      { id: "c", text: "Click it only if it looks professional" },
      { id: "d", text: "Disable updates so the pop-ups stop" },
    ],
    correct: "b",
    explanation: "Fake update pop-ups deliver malware. Real updates come from the browser or the system itself.",
  },
  {
    id: "q14",
    topic: "privacy",
    prompt: "Which post is most useful to a scammer?",
    options: [
      { id: "a", text: "A photo of a sunset" },
      { id: "b", text: "A photo of your new debit card with \"finally got it!\"" },
      { id: "c", text: "A review of a restaurant" },
      { id: "d", text: "A cricket score" },
    ],
    correct: "b",
    explanation: "Card numbers, CNICs, boarding passes and similar documents in photos can be read and reused.",
  },
  {
    id: "q15",
    topic: "ics",
    prompt: "In a power plant, why are the control systems (OT) kept on a separate network from office computers (IT)?",
    options: [
      { id: "a", text: "To make the office internet faster" },
      { id: "b", text: "So malware from an infected office PC cannot easily reach the machines that run the plant" },
      { id: "c", text: "Because OT devices cannot use cables" },
      { id: "d", text: "It is only a tradition, it has no security purpose" },
    ],
    correct: "b",
    explanation: "Segmentation limits how far an attack can spread: an office infection should not be able to reach physical equipment.",
  },
];

const QUESTION_BY_ID = Object.fromEntries(QUESTIONS.map((q) => [q.id, q]));

module.exports = { QUIZ_VERSION, QUESTIONS, QUESTION_BY_ID };
