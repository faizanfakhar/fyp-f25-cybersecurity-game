// ============================================================
// Street scenarios (GAME_PLAN §8, #5–9). Phase 3 ships one of
// each runtime path: #5 Decision on an object, #8 3D
// investigation and #9 a Talk tree that starts with a call.
// Phase 4 adds #6 and #7.
// ============================================================

module.exports = [
  {
    id: "street-usb-drop",
    number: 5,
    location: "street",
    title: "Lost and found",
    attackType: "malware",
    difficulty: 1,
    story: "A USB stick lies on the café table. The label reads \"{{label}}\".",
    hint: "Free data from a stranger is never free. Who benefits if you plug it in?",
    parTimeSec: 40,
    staging: { trigger: "interact", target: "street:usb" },
    variants: [
      { id: "salaries", vars: { label: "Salaries 2026 - CONFIDENTIAL", company: "Nexus Corp" } },
      { id: "photos", vars: { label: "Wedding photos - Ayesha & Bilal", company: "a wedding studio" } },
      { id: "bonus", vars: { label: "Bonus list Q4", company: "SecureBank" } },
    ],
    defence: {
      type: "D",
      prompt: "The stick looks like it belongs to {{company}}. What do you do?",
      select: "one",
      options: [
        { id: "hand-in", text: "Hand it to the café staff without plugging it in", safe: true, feedback: "Right: the owner can collect it, and no computer is put at risk." },
        { id: "own-laptop", text: "Plug it into your laptop to find the owner's name", safe: false, feedback: "A dropped stick can run malware the moment it is plugged in." },
        { id: "work-pc", text: "Take it to work and check it on an office PC", safe: false, feedback: "That carries the risk straight into a company network." },
        { id: "keep", text: "Keep it: a free USB stick", safe: false, feedback: "Reusing a found stick still means plugging an unknown device in." },
      ],
    },
    consequences: {
      success: { xp: 50 },
      failure: { meters: { security: -25, privacy: -10 }, flags: ["malware-infected"] },
      upgrades: { antivirus: { failureScale: 0.5, note: "Your antivirus caught part of the payload, so the damage was halved." } },
    },
    debrief: {
      lesson: "Attackers drop infected USB sticks with tempting labels and wait for curiosity to do the rest.",
      redFlags: [
        "An unknown device left in a public place",
        "A label designed to make you curious",
        "No way to know what it runs when plugged in",
      ],
      action: "Never plug in a device you found. Hand it to staff or security, and report found devices at work.",
    },
  },
  {
    id: "street-atm-skimmer",
    number: 8,
    location: "street",
    title: "Cash before coffee",
    attackType: "skimming",
    difficulty: 2,
    story: "You need Rs {{amount}} in cash. The SecureBank ATM looks a little different today.",
    hint: "Machines can be tampered with. Check the parts you touch before you use them.",
    parTimeSec: 70,
    staging: { trigger: "interact", target: "street:atm" },
    variants: [
      { id: "morning", vars: { amount: "5,000", stranger: "a man in a grey cap" } },
      { id: "lunch", vars: { amount: "10,000", stranger: "a woman on her phone" } },
      { id: "evening", vars: { amount: "3,000", stranger: "a teenager with a backpack" } },
    ],
    defence: {
      type: "I",
      target: "street:atm",
      prompt: "Inspect the ATM. Flag everything that looks tampered with, then decide.",
      hotspots: [
        { id: "card-slot", label: "Card slot", offset: [0, 1.2, 0.42], evidence: true, note: "The card slot sticks out and wobbles: a skimmer is fitted over the real reader." },
        { id: "keypad", label: "Keypad", offset: [0, 1.05, 0.45], evidence: true, note: "The keypad sits higher than usual: an overlay records every PIN." },
        { id: "camera", label: "Panel above the screen", offset: [0, 1.75, 0.38], evidence: true, note: "A tiny pinhole in a stuck-on strip: a hidden camera aimed at the keypad." },
        { id: "screen", label: "Screen", offset: [0, 1.45, 0.4], evidence: false, note: "The screen is normal: skimmers rarely change it." },
        { id: "stranger", label: "{{stranger}} nearby", offset: [1.2, 1.6, 0.9], prop: "person", evidence: true, note: "Standing close enough to watch your PIN: shoulder surfing." },
      ],
      minEvidence: 2,
      decision: {
        prompt: "What do you do now?",
        options: [
          { id: "report", text: "Don't use it. Report it to the bank and use an ATM inside a branch", safe: true, feedback: "Right: the bank can disable it and warn other customers." },
          { id: "cover", text: "Use it but cover the keypad with your hand", safe: false, feedback: "Covering helps against cameras, but the card slot skimmer still copies your card." },
          { id: "use", text: "Use it quickly, you are in a hurry", safe: false, feedback: "The skimmer copies your card and the overlay records your PIN." },
        ],
      },
    },
    consequences: {
      success: { xp: 80 },
      failure: { meters: { security: -15, money: -20000, privacy: -10 }, flags: ["card-cloned"] },
    },
    debrief: {
      lesson: "Skimmers copy your card at the slot; overlays or hidden cameras capture your PIN. Together they let criminals clone your card.",
      redFlags: [
        "Loose, bulky or mismatched card slot",
        "A keypad that feels thick or raised",
        "Someone standing close while you type",
      ],
      action: "Wiggle the card slot, cover your PIN every time, prefer ATMs inside branches, and report anything odd to the bank.",
    },
  },
  {
    id: "street-bank-vishing",
    number: 9,
    location: "street",
    title: "The fraud team calls",
    attackType: "vishing",
    difficulty: 2,
    story: "Your phone rings. The caller ID says {{bank}}.",
    hint: "Banks never ask for codes they sent you. Who really started this call?",
    parTimeSec: 90,
    staging: { trigger: "phone", app: "calls", delaySec: 25, from: "{{bank}} Helpline", preview: "Incoming call" },
    variants: [
      { id: "securebank", vars: { bank: "SecureBank", agent: "Kamran", amount: "85,000" } },
      { id: "crescent", vars: { bank: "Crescent Bank", agent: "Sana", amount: "120,000" } },
      { id: "indus", vars: { bank: "Indus Mutual Bank", agent: "Farhan", amount: "64,500" } },
    ],
    defence: {
      type: "T",
      caller: { name: "{{agent}}", role: "{{bank}} fraud team" },
      start: "open",
      nodes: {
        open: {
          speaker: "caller",
          text: "Assalam-o-Alaikum, this is {{agent}} from {{bank}}'s fraud team. We've blocked a suspicious transfer of Rs {{amount}} from your account. I just need to verify you.",
          choices: [
            { id: "verify-how", text: "How do I know you're really from the bank?", rating: "safe", next: "pressure", feedback: "Good instinct: question the caller instead of the other way round." },
            { id: "go-on", text: "Oh no! What do you need?", rating: "risky", next: "pressure", feedback: "Panic is what the caller wants. Slow down." },
            { id: "hang-up-now", text: "I'll hang up and call the number on my card.", rating: "safe", end: "blocked", feedback: "Perfect: you control the call when you dial the official number yourself." },
          ],
        },
        pressure: {
          speaker: "caller",
          text: "The caller ID shows our name, doesn't it? I'm sending a code to your phone now. Read it to me so I can stop the transfer. Quickly, please, it goes through in two minutes.",
          timerSec: 20,
          timeoutChoice: "read-code",
          choices: [
            { id: "read-code", text: "Read out the code", rating: "unsafe", end: "breach", feedback: "That one-time code approved the transfer. Banks never ask for it." },
            { id: "refuse", text: "The bank never asks for codes. I'm not sharing it.", rating: "safe", next: "last-try", feedback: "Right: a code is for you alone, whoever asks." },
            { id: "hang-up", text: "Hang up and call the number on the back of your card", rating: "safe", end: "blocked", feedback: "Exactly what to do: end the call and dial the official number yourself." },
          ],
        },
        "last-try": {
          speaker: "caller",
          text: "Sir, madam, if you don't cooperate the money will be lost and the bank won't be responsible!",
          timerSec: 15,
          timeoutChoice: "give-in",
          choices: [
            { id: "give-in", text: "Fine, here's the code", rating: "unsafe", end: "breach", feedback: "Threats and urgency are the scam. The code approved the transfer." },
            { id: "hang-up-final", text: "Hang up and report the number to the bank", rating: "safe", end: "blocked", feedback: "Right: hang up, call the bank yourself and report the number." },
          ],
        },
      },
    },
    consequences: {
      success: { xp: 90 },
      failure: { meters: { security: -20, money: -25000, privacy: -5 }, flags: ["otp-shared"] },
    },
    debrief: {
      lesson: "Caller ID can be faked. A real bank never asks you to read out a one-time code: the code is what lets the criminal move your money.",
      redFlags: [
        "The caller starts with a scary problem and a deadline",
        "They ask you to read out a code that was just sent to you",
        "Pressure and threats when you hesitate",
      ],
      action: "Hang up and call the number printed on your card. Never share OTPs or PINs, whoever asks.",
    },
  },
];
