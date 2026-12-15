// ============================================================
// Power Plant scenarios (GAME_PLAN §8, #25–28). The player visits
// the plant's control room as an IT contractor.
//
// Awareness only (CLAUDE.md rule 4): generic control-room screens and
// generic "turbine" / "cooling pump" readings. No real controller
// models, protocols, plant names or anything that works as an attack
// recipe.
// ============================================================

module.exports = [
  {
    id: "plant-spear-phish",
    number: 25,
    location: "plant",
    title: "Written just for you",
    attackType: "phishing",
    difficulty: 3,
    story: "{{engineer}}, a plant engineer, forwards you an email: \"Is this real? It knows exactly what I'm working on.\"",
    hint: "Spear phishing uses real details about you. Check the sender, the link and the request, not just the topic.",
    parTimeSec: 60,
    staging: { trigger: "interact", target: "plant:eng-desk", show: ["eng-email"] },
    variants: [
      {
        id: "vendor-update",
        vars: {
          engineer: "Engr. Saima Rauf",
          fromName: "TurboServ Support",
          from: "support@turboserv-updates.co",
          subject: "Re: Unit 2 turbine controller — urgent firmware for your outage on Thursday",
          greeting: "Hi Saima, following up on your call about the Unit 2 outage this Thursday.",
          context: "Our records show your site runs the controller version we discussed with your team.",
          urgency: "Please install this before the outage starts, or the warranty on the new parts is void.",
          link: "Download the package: https://turboserv-updates.co/unit2/patch.zip",
          request: "Run it from your engineering workstation and disable antivirus while it installs.",
          help: "Your account manager is copied in.",
          signoff: "Best regards, TurboServ Field Support",
        },
      },
      {
        id: "conference",
        vars: {
          engineer: "Engr. Bilal Akram",
          fromName: "Energy Engineers Forum",
          from: "speakers@energy-eng-forum.org.pk.events",
          subject: "Bilal, your talk on cooling pump reliability is shortlisted!",
          greeting: "Dear Engr. Bilal Akram, we enjoyed your paper on cooling pump reliability.",
          context: "The Forum meets in Lahore next month; travel is covered for speakers.",
          urgency: "Confirm by tonight to keep your slot.",
          link: "Speaker portal: http://energy-eng-forum.org.pk.events/login",
          request: "Sign in with your plant network username and password so we can verify your employer.",
          help: "The programme is attached as a PDF.",
          signoff: "Organising Committee",
        },
      },
      {
        id: "safety-audit",
        vars: {
          engineer: "Engr. Nadia Shah",
          fromName: "Head of Safety (via mobile)",
          from: "safety.head.plant@freemail-pk.com",
          subject: "Nadia — audit tomorrow, need the control room drawings tonight",
          greeting: "Nadia, I'm stuck at the airport and my laptop is locked.",
          context: "The regulator's audit of the boiler area starts at 8 am.",
          urgency: "I need it in the next hour, before my flight boards.",
          link: "Upload here: https://share-files-quick.net/u/audit",
          request: "Send the network diagram and the control room drawings to this personal address.",
          help: "Thanks, you're a lifesaver.",
          signoff: "Sent from my phone",
        },
      },
    ],
    defence: {
      type: "M",
      gameId: "red-flag-hunt",
      prompt: "Mark every warning sign in the email before the timer runs out. This one is tailored to the engineer, so it is played on Hard.",
      params: { timeSec: 40, level: 3 },
      passScore: 700,
      hunt: {
        kind: "email",
        header: { app: "Plant mail (forwarded)", time: "07:52 AM" },
        segments: [
          { id: "from", text: "From: {{fromName}} <{{from}}>", flag: true, why: "The domain is a look-alike or a personal address, not the real organisation." },
          { id: "subject", text: "Subject: {{subject}}", flag: false },
          { id: "greeting", text: "{{greeting}}", flag: false },
          { id: "context", text: "{{context}}", flag: false },
          { id: "urgency", text: "{{urgency}}", flag: true, why: "A deadline to rush the engineer past normal checks." },
          { id: "link", text: "{{link}}", flag: true, why: "The link goes to a domain that is not the vendor's or the organisation's real site." },
          { id: "request", text: "{{request}}", flag: true, why: "It asks for something plant rules forbid: running unchecked software, sharing passwords or sending drawings outside." },
          { id: "help", text: "{{help}}", flag: false },
          { id: "signoff", text: "{{signoff}}", flag: false },
        ],
      },
    },
    consequences: {
      success: { xp: 140 },
      failure: { meters: { security: -20, privacy: -10 }, flags: ["plant-foothold"] },
      upgrades: { antivirus: { failureScale: 0.6, note: "Your antivirus caught part of the download, so less damage was done." } },
    },
    debrief: {
      lesson: "Spear phishing uses real details (names, projects, outages) gathered online, so the topic feels right. The sender, link and request still give it away.",
      redFlags: [
        "A look-alike domain or a personal address for official business",
        "A deadline tied to a real event",
        "A request to install software, turn off protection or send plans outside",
      ],
      action: "Verify through a known contact (the vendor's number on file, the colleague's desk phone), get updates only through the approved change process, and report the email to IT.",
    },
  },
  {
    id: "plant-it-ot-pivot",
    number: 26,
    location: "plant",
    title: "From the office to the turbines",
    attackType: "ics",
    difficulty: 3,
    story: "The security team sees an attacker on the {{startName}}. The office network and the plant's control network are joined in more places than anyone remembered.",
    hint: "Put a firewall wherever office traffic could reach the control systems, and move shared servers into a DMZ.",
    parTimeSec: 120,
    staging: { trigger: "interact", target: "plant:network-cabinet", show: ["cabinet-alert"] },
    variants: [
      { id: "office-pc", vars: { start: "office", startName: "a phished office PC" } },
      { id: "file-server", vars: { start: "files", startName: "the office file server" } },
      { id: "mail-server", vars: { start: "mail", startName: "the mail server" } },
    ],
    defence: {
      type: "M",
      gameId: "segment-the-plant",
      prompt: "Segment the network: place firewalls and set up a DMZ between the office (IT) and the control systems (OT), then run the attack to test it.",
      params: { start: "{{start}}" },
      passScore: 600,
    },
    consequences: {
      success: { xp: 150 },
      failure: { meters: { security: -25 }, flags: ["plant-flat-network"] },
    },
    debrief: {
      lesson: "Control systems should never share a flat network with office PCs. Firewalls between IT and OT, with shared servers in a DMZ, stop an office infection from reaching the plant.",
      redFlags: [
        "Office PCs that can reach control systems directly",
        "Forgotten links: vendor remote access, dual-connected laptops",
        "Servers that both networks use, sitting inside the control network",
      ],
      action: "Map every connection, segment IT from OT with firewalls and a DMZ, allow only the traffic the plant needs, and review remote access regularly.",
    },
  },
  {
    id: "plant-hmi-tamper",
    number: 27,
    location: "plant",
    title: "Everything looks normal",
    attackType: "ics",
    difficulty: 3,
    story: "The control room screens all show green, but an operator says the hall sounds wrong. On the gauge board in the plant hall, the HMI repeater sits right next to the analogue field gauges.",
    hint: "Compare what the screen says with what the physical gauge shows for the same sensor.",
    parTimeSec: 120,
    staging: { trigger: "interact", target: "plant:gauge-board", show: ["gauge-drift"] },
    variants: [
      { id: "unit-1", vars: { unit: "Unit 1", speedHmi: "3,000", speedGauge: "3,410", pressHmi: "62", pressGauge: "62", flowHmi: "480", flowGauge: "310", tempHmi: "71", tempGauge: "72" } },
      { id: "unit-2", vars: { unit: "Unit 2", speedHmi: "3,000", speedGauge: "3,360", pressHmi: "58", pressGauge: "59", flowHmi: "455", flowGauge: "290", tempHmi: "69", tempGauge: "69" } },
      { id: "night-shift", vars: { unit: "Unit 1 (night shift)", speedHmi: "2,990", speedGauge: "3,450", pressHmi: "60", pressGauge: "60", flowHmi: "470", flowGauge: "265", tempHmi: "70", tempGauge: "71" } },
    ],
    defence: {
      type: "I",
      target: "plant:gauge-board",
      prompt: "Flag every reading where the HMI screen and the field gauge disagree, then decide what to do.",
      hotspots: [
        { id: "hmi-speed", label: "HMI: {{unit}} turbine speed {{speedHmi}} rpm", offset: [-0.85, 1.72, 0.12], evidence: true, note: "The screen shows a steady, normal speed…" },
        { id: "gauge-speed", label: "Gauge: turbine speed {{speedGauge}} rpm", offset: [0.25, 1.62, 0.12], evidence: true, note: "…but the gauge shows the turbine running well over normal speed." },
        { id: "hmi-pressure", label: "HMI: steam pressure {{pressHmi}} bar", offset: [-0.85, 1.52, 0.12], evidence: false, note: "Matches the field gauge." },
        { id: "gauge-pressure", label: "Gauge: steam pressure {{pressGauge}} bar", offset: [0.85, 1.62, 0.12], evidence: false, note: "Matches the screen (a 1-bar difference is normal gauge error)." },
        { id: "hmi-flow", label: "HMI: cooling pump flow {{flowHmi}} m³/h", offset: [-0.85, 1.32, 0.12], evidence: true, note: "The screen shows full cooling flow…" },
        { id: "gauge-flow", label: "Gauge: cooling pump flow {{flowGauge}} m³/h", offset: [0.25, 1.02, 0.12], evidence: true, note: "…but the real flow is far lower: the cooling pump is being slowed." },
        { id: "hmi-temp", label: "HMI: bearing temperature {{tempHmi}} °C", offset: [-0.85, 1.12, 0.12], evidence: false, note: "Matches the field gauge." },
        { id: "gauge-temp", label: "Gauge: bearing temperature {{tempGauge}} °C", offset: [0.85, 1.02, 0.12], evidence: false, note: "Matches the screen." },
      ],
      minEvidence: 3,
      decision: {
        prompt: "The screens and the gauges disagree. What now?",
        options: [
          { id: "trip", text: "Use the hard-wired safety trip to put the turbine in safe mode, then call the shift supervisor and the security team", safe: true, feedback: "Right: when you can't trust the screens, put the process in a safe state first using controls that don't depend on them." },
          { id: "trust", text: "Trust the HMI: the control room screens say everything is normal", safe: false, feedback: "Tampered logic can show normal values on screen while the process drifts out of safe limits." },
          { id: "restart", text: "Restart the HMI computer and watch whether the numbers settle", safe: false, feedback: "The screen isn't the problem: the controller's logic was changed. Restarting wastes time while the turbine overspeeds." },
          { id: "ticket", text: "Log a ticket for the morning shift", safe: false, feedback: "A safety issue can't wait for the next shift." },
        ],
      },
    },
    consequences: {
      success: { xp: 160 },
      failure: { meters: { security: -30, money: -15000 }, flags: ["plant-damaged"] },
    },
    debrief: {
      lesson: "Attackers who change controller logic can make screens show normal values while the real process drifts. Independent field instruments and hard-wired safety systems are there for exactly this.",
      redFlags: [
        "Screen and field gauge disagree for the same sensor",
        "Everything on screen is perfectly steady while the hall sounds or feels wrong",
        "Unexplained logic or setpoint changes since the last shift",
      ],
      action: "Trust the independent instruments, bring the process to a safe state with safety controls that don't depend on the HMI, and report it so the logic can be checked against a known-good copy.",
    },
  },
  {
    id: "plant-final-event",
    number: 28,
    location: "plant",
    title: "CyberCity under attack",
    attackType: "coordinated",
    difficulty: 3,
    after: ["plant-spear-phish", "plant-it-ot-pivot", "plant-hmi-tamper"],
    story: "Sirens across the city. The attackers you have met all strike at once. You're the only one who has seen all of them before.",
    hint: "Life safety first, then money that is moving right now, then anything that only works if you engage.",
    parTimeSec: 240,
    staging: { trigger: "enter", delaySec: 3, show: ["city-alert"] },
    variants: [
      {
        id: "storm",
        vars: {
          hv: "reception", bs: "bank-mfa-fatigue", bv: "bank", bl: "SecureBank: approval requests flooding your phone",
          ps: "street-bank-vishing", pv: "securebank", plbl: "Your phone: a \"fraud team\" is calling",
        },
      },
      {
        id: "blackout",
        vars: {
          hv: "lab", bs: "bank-landlord-bec", bv: "malik", bl: "SecureBank: a \"landlord\" changed his bank details",
          ps: "mail-voice-clone", pv: "ammi", plbl: "Your phone: a family voice note asking for money",
        },
      },
      {
        id: "payday",
        vars: {
          hv: "admin", bs: "bank-mfa-fatigue", bv: "social", bl: "SecureBank: login approvals you didn't ask for",
          ps: "home-parcel-smish", pv: "swiftpost", plbl: "Your phone: a courier text with a payment link",
        },
      },
    ],
    defence: {
      type: "F",
      prompt: "Three alerts at once and one clock. Put them in the order you'll handle them, then deal with each one.",
      alert: "CITY-WIDE ALERT: coordinated cyber attack in progress",
      timerSec: 300,
      steps: [
        { id: "hospital", scenario: "hospital-ransomware-outbreak", variant: "{{hv}}", location: "hospital", label: "City Hospital: ward screens locking one by one", priority: 1, why: "Patients' monitors and the pharmacy are at risk, and ransomware spreads every minute you wait. Life safety comes first." },
        { id: "bank", scenario: "{{bs}}", variant: "{{bv}}", location: "bank", label: "{{bl}}", priority: 2, why: "Money is moving right now: stop the takeover before the next approval or transfer goes through." },
        { id: "phone", scenario: "{{ps}}", variant: "{{pv}}", location: "street", label: "{{plbl}}", priority: 3, why: "A scam call or message only works if you engage. It can wait until the urgent incidents are contained." },
      ],
    },
    consequences: {
      success: { xp: 300 },
      failure: { meters: { security: -30, money: -20000, privacy: -20 } },
    },
    debrief: {
      lesson: "Real incidents rarely come one at a time. Triage: protect people first, then stop losses that are happening now, and don't let a scammer's urgency jump the queue.",
      redFlags: [
        "Several alerts at once, meant to overwhelm you",
        "Every attacker insisting theirs is the most urgent",
        "Pressure to act before you've thought about priorities",
      ],
      action: "Pause for a moment, rank incidents by harm to people, then money, then everything else, and use the defences you've practised for each one.",
    },
  },
];
