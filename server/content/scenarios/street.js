// ============================================================
// Street scenarios (GAME_PLAN §8, #5–9): a found USB stick, a QR
// sticker on the parking meter, the café's evil-twin Wi-Fi, an
// ATM skimmer with a shoulder surfer and a "bank" call.
// ============================================================

module.exports = [
  {
    id: "street-usb-drop",
    number: 5,
    location: "street",
    title: "Lost and found",
    attackType: "malware",
    difficulty: 1,
    story: "A USB stick lies on the pavement outside the café. The label reads \"{{label}}\".",
    hint: "Free data from a stranger is never free. Who benefits if you plug it in?",
    parTimeSec: 40,
    staging: { trigger: "interact", target: "street:usb", show: ["usb-stick"] },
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
    staging: { trigger: "interact", target: "street:atm", show: ["atm-skimmer", "atm-loiterer"] },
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
        { id: "stranger", label: "{{stranger}} close behind you", offset: [1.1, 1.6, 1.4], evidence: true, note: "Standing close enough to watch your PIN: shoulder surfing." },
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
  {
    id: "street-qr-sticker",
    number: 6,
    location: "street",
    title: "Scan to pay",
    attackType: "qr",
    difficulty: 2,
    story: "You parked for a coffee. The meter says \"Scan to pay: Rs {{fee}} / hour\".",
    hint: "QR codes hide where they lead. Is this code really part of the meter?",
    parTimeSec: 60,
    staging: { trigger: "interact", target: "street:parking-meter", show: ["qr-sticker"] },
    variants: [
      { id: "top", vars: { fee: "100", domain: "cc-parking-pay.top" } },
      { id: "online", vars: { fee: "80", domain: "cybercity-parking.online-pay.site" } },
      { id: "fast", vars: { fee: "150", domain: "paymeter-fast.click" } },
    ],
    defence: {
      type: "I",
      target: "street:parking-meter",
      prompt: "Look closely at the meter and your phone's scan preview. Flag what looks wrong, then decide.",
      hotspots: [
        { id: "sticker", label: "QR code", offset: [0.03, 1.27, 0.13], evidence: true, note: "It is a sticker with peeling edges, stuck over the meter's printed code." },
        { id: "preview", label: "Scan preview: {{domain}}", offset: [-0.28, 1.5, 0.35], evidence: true, note: "The link is not the CyberCity Council's parking site: a look-alike payment page." },
        { id: "screen", label: "Meter screen", offset: [0, 1.4, 0.13], evidence: false, note: "The meter's own screen shows the normal tariff." },
        { id: "coins", label: "Coin and card slot", offset: [0, 1.15, 0.13], evidence: false, note: "The official ways to pay, untouched." },
      ],
      minEvidence: 1,
      decision: {
        prompt: "How do you pay?",
        options: [
          { id: "official", text: "Don't scan it. Pay at the meter or in the official city parking app, and report the sticker", safe: true, feedback: "Right: the meter and the council's own app are the only safe ways to pay." },
          { id: "scan-pay", text: "Scan and pay, the amount looks normal", safe: false, feedback: "The page steals your card details; the normal amount is what makes it convincing." },
          { id: "scan-check", text: "Scan it and pay if the page looks official", safe: false, feedback: "Fake pages copy official logos. The address is what gives it away." },
        ],
      },
    },
    consequences: {
      success: { xp: 80 },
      failure: { meters: { money: -8000, privacy: -15 }, flags: ["leaked-card"] },
    },
    debrief: {
      lesson: "Criminals stick their own QR codes over real ones on meters, posters and menus. The code takes you to a fake payment page that copies your card.",
      redFlags: [
        "A sticker over a printed code, with edges that lift",
        "A scan preview link that isn't the official site",
        "Being asked for full card details for a small payment",
      ],
      action: "Check the link before you open a QR code, pay through the official app or the machine itself, and report tampered codes.",
    },
  },
  {
    id: "street-evil-twin",
    number: 7,
    location: "street",
    title: "Free Wi-Fi",
    attackType: "wifi",
    difficulty: 2,
    story: "You want to pay a bill from the café. Your phone shows two networks with almost the same name.",
    hint: "Anyone can name a hotspot anything. Who can tell you which one is real?",
    parTimeSec: 45,
    staging: {
      trigger: "interact",
      target: "street:cafe-wifi",
      networks: [
        { ssid: "{{real}}", secure: true },
        { ssid: "{{fake}}", secure: false },
        { ssid: "PakNet-Home-77", secure: true },
      ],
    },
    variants: [
      { id: "guest", vars: { real: "Cafe_Guest", fake: "Cafe_Guest_FREE" } },
      { id: "dailygrind", vars: { real: "DailyGrind_Guest", fake: "DailyGrind_Guest_5G_Free" } },
      { id: "grind", vars: { real: "Grind-WiFi", fake: "Grind-WiFi-Fast" } },
    ],
    defence: {
      type: "D",
      prompt: "You need to log in to your bank. What do you do? Pick every action you would take.",
      artefact: {
        kind: "wifi",
        from: "Wi-Fi networks nearby",
        body: "🔒 {{real}}  (password on the café board)\n📶 {{fake}}  (open, strongest signal)\n🔒 PakNet-Home-77",
      },
      select: "many",
      minSafe: 1,
      options: [
        { id: "ask-staff", text: "Ask the café staff which network is theirs", safe: true, feedback: "Right: the staff can confirm the real name and password." },
        { id: "mobile-data", text: "Use mobile data (or a VPN) for the banking", safe: true, feedback: "Good: banking never needs to cross a shared network." },
        { id: "free", text: "Join the open one: it's free and has the strongest signal", safe: false, feedback: "An open twin with a near-identical name is a classic trap: its owner can see and alter your traffic." },
        { id: "either-bank", text: "Join either one, the bank's site is encrypted anyway", safe: false, feedback: "A fake hotspot can send you to a look-alike login page. Encryption doesn't help if the page is fake." },
      ],
    },
    consequences: {
      success: { xp: 70 },
      failure: { meters: { security: -10, privacy: -20 }, flags: ["leaked-email"] },
      upgrades: { vpn: { failureScale: 0.3, note: "Your VPN encrypted your traffic, so the fake hotspot saw very little." } },
    },
    debrief: {
      lesson: "An \"evil twin\" is a hotspot named like a real one. Whoever runs it can watch what you do and send you to fake login pages.",
      redFlags: [
        "Two networks with almost the same name",
        "The open one has no password and a tempting name like FREE or Fast",
        "Doing banking or logging in on public Wi-Fi",
      ],
      action: "Ask staff for the real network name, use mobile data or a VPN for anything sensitive, and turn off auto-join for open networks.",
    },
  },
];
