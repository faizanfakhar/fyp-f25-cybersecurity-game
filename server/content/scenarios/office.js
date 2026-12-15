// ============================================================
// Nexus Corp scenarios (GAME_PLAN §8, #17–20). The corporate
// mission's SIEM events live on as #17's first variant (Log
// Detective), and its brute-force alert is the SOC desk screen
// shown before #18 (Packet Firewall).
//
// Log lines are "time|level|source|user|event". The game sorts
// them by time, so each variant's times put the warning signs in
// different rows.
// ============================================================

// One line var and (for warning signs) one "why" var per segment.
const logSegments = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => {
  const flag = [2, 3, 5, 6, 8].includes(n);
  return { id: `line-${n}`, text: `{{l${n}}}`, flag, ...(flag ? { why: `{{w${n}}}` } : {}) };
});

module.exports = [
  {
    id: "office-siem-triage",
    number: 17,
    location: "office",
    title: "Needle in the logs",
    attackType: "ransomware",
    difficulty: 2,
    story: "Your first shift on the Nexus Corp SOC desk. {{brief}}",
    hint: "Follow one source or one user through the log. Attackers leave a chain, not a single line.",
    parTimeSec: 100,
    staging: { trigger: "interact", target: "office:console", show: ["console-alert"] },
    variants: [
      {
        // The corporate mission's eight events, plus two quiet ones.
        id: "finance-ransomware",
        vars: {
          brief: "Finance can't open their shared files and the SIEM has a morning of events to triage.",
          case: "Finance share outage",
          l1: "09:14:22|info|10.0.5.24|j.ahmad|DNS lookup for codevault.pk, the team's code host: normal traffic",
          l2: "11:02:47|warning|185.220.101.42|s.admin|3 failed logins in 6 seconds, then the account locked",
          l3: "11:03:10|critical|185.220.101.42|s.admin|Login succeeded from a device never seen on this network",
          l4: "11:19:03|info|10.0.5.31|m.ali|HTTPS to the package mirror cdn.pkgmirror.pk for 4 minutes",
          l5: "11:24:55|critical|10.0.5.24|j.ahmad|docs.exe (the document editor) started a hidden script with an encoded command",
          l6: "11:26:12|info|10.0.5.24|j.ahmad|DNS lookup for update-service.download, a domain registered 2 days ago",
          l7: "11:31:40|warning|10.0.5.24|j.ahmad|Firewall BLOCKED outbound port 4444 to 185.220.101.42: nothing left the network",
          l8: "11:38:05|critical|10.0.5.24|j.ahmad|1,284 files on the Finance share renamed to .encrypted",
          l9: "08:00:03|info|10.0.5.12|backup|Nightly backup verification finished: 0 errors",
          l10: "12:05:13|info|10.0.5.40|h.raza|Password changed through the self-service portal after an MFA check",
          w2: "Rapid failed logins on an admin account from an outside address: password guessing.",
          w3: "The same outside address got in straight after the failures: the guess worked.",
          w5: "A document starting a hidden, encoded script is how malicious macros download malware.",
          w6: "A brand-new domain named like a system service, looked up right after the script ran.",
          w8: "A mass rename to .encrypted is ransomware at work on the Finance share.",
        },
      },
      {
        id: "insider-export",
        vars: {
          brief: "A customer says their details turned up on a sales list online. The SIEM has last night's events.",
          case: "Customer data leak",
          l1: "08:58:10|info|10.0.7.15|a.qureshi|Smartcard login at a finance workstation at the start of the shift",
          l2: "22:41:05|info|10.0.7.19|f.butt|Login to a finance PC at 22:41: the user's shift ended at 17:00, no overtime approved",
          l3: "22:44:50|info|10.0.7.19|f.butt|2,300 customer records opened in 4 minutes (usual: about 30 a day)",
          l4: "14:12:00|info|10.0.7.21|n.akhtar|Printed a 3-page invoice on the finance printer",
          l5: "22:52:12|warning|10.0.7.19|f.butt|Archive holiday_pics.zip (1.8 GB) created from the customer database export",
          l6: "23:01:40|info|10.0.7.19|f.butt|1.8 GB uploaded to a personal file-sharing site",
          l7: "16:30:22|critical|10.0.7.3|svc-av|Antivirus caught the IT team's harmless test file during the monthly drill",
          l8: "23:05:03|warning|10.0.7.19|f.butt|Security log cleared on the finance PC",
          l9: "09:30:00|info|10.0.7.40|m.sheikh|Scheduled weekly vulnerability scan started by the IT team",
          l10: "17:02:15|info|10.0.7.19|f.butt|Normal logout at the end of the shift",
          w2: "A login long after the shift ended, with no reason on record.",
          w3: "Far more records than the job needs, opened in minutes.",
          w5: "Customer data packed into an archive with a harmless-sounding name.",
          w6: "Company data sent to a personal account outside the company.",
          w8: "Clearing the security log is someone covering their tracks.",
        },
      },
      {
        id: "vpn-takeover",
        vars: {
          brief: "Customers are asking why Nexus Corp changed its bank details. The SIEM has this morning's events.",
          case: "Fake bank-details emails",
          l1: "09:01:12|info|10.0.3.8|r.hussain|VPN login from Lahore with an MFA check",
          l2: "09:20:44|warning|45.83.12.9|r.hussain|VPN login from another country 19 minutes after the Lahore login",
          l3: "09:21:30|info|45.83.12.9|r.hussain|New mailbox rule: forward every email containing \"invoice\" to an outside address",
          l4: "10:05:00|info|10.0.3.22|t.iqbal|Opened the HR handbook on the shared drive",
          l5: "09:24:18|info|45.83.12.9|r.hussain|MFA method changed: a new phone was added",
          l6: "09:31:02|warning|45.83.12.9|r.hussain|Whole Contracts folder downloaded: 640 files",
          l7: "11:15:47|critical|10.0.3.30|edge-fw|Firewall blocked an internet port scan of the web server: no ports open",
          l8: "09:40:55|info|45.83.12.9|r.hussain|85 emails titled \"Updated bank details\" sent to customers",
          l9: "12:30:10|info|10.0.3.8|r.hussain|Joined the 12:30 sales video meeting from the Lahore office",
          l10: "13:00:00|info|10.0.3.5|it-admin|Software update rolled out to 40 laptops by IT",
          w2: "Impossible travel: nobody crosses borders in 19 minutes. Someone else has the account.",
          w3: "A forwarding rule quietly copies invoices to the attacker.",
          w5: "Adding their own phone to MFA lets the attacker keep getting in.",
          w6: "A bulk download of contracts the user doesn't normally open.",
          w8: "The attacker uses the real mailbox to send customers fake bank details (BEC).",
        },
      },
    ],
    defence: {
      type: "M",
      gameId: "log-detective",
      prompt: "Mark every log line that belongs to the attack. Tap a source or a user to highlight all its lines. False alarms waste the response team's time.",
      params: {},
      passScore: 700,
      hunt: {
        kind: "logs",
        header: { app: "Nexus Corp SIEM", case: "{{case}}" },
        segments: logSegments,
      },
    },
    consequences: {
      success: { xp: 120 },
      failure: { meters: { security: -20, privacy: -10 }, flags: [] },
    },
    debrief: {
      lesson: "An attack is a chain of events. Following one address or one account through the log shows where it started and how far it got.",
      redFlags: [
        "Events from an outside address or at an odd hour on a privileged account",
        "Many actions in a short time: logins, records, files",
        "Settings changed quietly: forwarding rules, MFA devices, cleared logs",
        "A blocked connection is a control working, not the attack succeeding",
      ],
      action: "In a real SOC, link related events by host, address and user, escalate the chain quickly, and don't drown the team in false alarms.",
    },
  },
  {
    id: "office-brute-force",
    number: 18,
    location: "office",
    title: "Knock knock, 1,000 times",
    attackType: "brute-force",
    difficulty: 2,
    story: "Alarm lights flash over the SOC wall: the {{service}} is under a password-guessing attack.",
    hint: "Read the firewall rules first. Speed matters, but blocking your own staff is a mistake too.",
    parTimeSec: 90,
    staging: { trigger: "interact", target: "office:soc-screen", show: ["soc-alarm"] },
    variants: [
      { id: "vpn", vars: { service: "VPN gateway", short: "VPN", attacker: "185.220.101", account: "s.admin", count: "1,240", port: "443" } },
      { id: "webmail", vars: { service: "staff webmail", short: "Webmail", attacker: "45.83.12", account: "ceo.office", count: "860", port: "443" } },
      { id: "remote-desk", vars: { service: "remote desktop server", short: "Remote desk", attacker: "103.77.40", account: "administrator", count: "2,015", port: "3389" } },
    ],
    defence: {
      type: "M",
      gameId: "packet-firewall",
      prompt: "Packets race toward the {{service}}. Block the attack, let staff through. The rules are on screen the whole time.",
      params: { service: "{{short}}", attacker: "{{attacker}}", port: "{{port}}" },
      passScore: 600,
      screen: {
        kind: "siem",
        view: {
          time: "14:07:31",
          severity: "critical",
          type: "Auth Failure",
          source: "{{attacker}}.x (many addresses)",
          user: "{{account}}",
          summary: "{{count}} failed logins in 60 seconds on the {{service}}",
          detail: "Guesses rotate across many addresses in {{attacker}}.x and target one privileged account. Staff logins from the office network are still arriving normally.",
        },
      },
    },
    consequences: {
      success: { xp: 120 },
      failure: { meters: { security: -20, privacy: -10 }, flags: [] },
    },
    debrief: {
      lesson: "A brute-force attack tries thousands of passwords fast. Blocking the source, rate limits and lockouts stop it while staff keep working.",
      redFlags: [
        "Hundreds of failed logins a minute",
        "Many guesses against one privileged account",
        "Traffic from an address range the company never uses",
      ],
      action: "Use long unique passwords and MFA, limit login attempts, and never expose admin services to the whole internet.",
    },
  },
  {
    id: "office-tailgating",
    number: 19,
    location: "office",
    title: "Hold the door?",
    attackType: "physical",
    difficulty: 1,
    story: "As you badge into the server room, a delivery rider with a big box hurries up behind you.",
    hint: "A secure door only works if everyone badges through it.",
    parTimeSec: 45,
    staging: { trigger: "interact", target: "office:secure-door", show: ["tailgater"] },
    variants: [
      { id: "drive", vars: { name: "Kashif", courier: "Indus Express", item: "a replacement hard drive" } },
      { id: "switches", vars: { name: "Waqas", courier: "Ravi Couriers", item: "new network switches" } },
      { id: "toner", vars: { name: "Danish", courier: "SwiftPost", item: "toner for the server-room printer" } },
    ],
    defence: {
      type: "T",
      caller: { name: "{{name}}", role: "Delivery rider, {{courier}}" },
      start: "open",
      nodes: {
        open: {
          speaker: "caller",
          text: "Assalam o alaikum! Delivery for the server room: {{item}}. Hold the door please, my hands are full!",
          choices: [
            { id: "hold", text: "Hold the door: he's clearly just delivering", rating: "unsafe", end: "breach", feedback: "Tailgating is how intruders get into secure rooms. A uniform and a box prove nothing." },
            { id: "badge", text: "\"Sorry, everyone badges in here. Do you have a visitor badge?\"", rating: "safe", next: "no-badge", feedback: "Right: the rule applies to everyone, politely." },
            { id: "watch", text: "Let him in but keep an eye on him", rating: "risky", end: "breach", feedback: "You can't watch someone and do your own job. He plugged a small device into a rack while you were busy." },
          ],
        },
        "no-badge": {
          speaker: "caller",
          text: "Badge? I'm only the courier, bhai! {{courier}} sent me and my boss will shout if this is late. Just let me drop it inside, two minutes!",
          timerSec: 15,
          timeoutChoice: "give-in",
          choices: [
            { id: "give-in", text: "Fine, go in quickly", rating: "unsafe", end: "breach", feedback: "Pressure and politeness are the tools. The \"delivery\" was a way into the server room." },
            { id: "reception", text: "\"Reception signs for deliveries. I'll call them for you now.\"", rating: "safe", end: "blocked", feedback: "Right: reception checks the delivery and escorts anyone who really needs to go in." },
            { id: "leave-outside", text: "Let the door close and ask him to wait while you call security", rating: "safe", end: "blocked", feedback: "Good: a real courier can wait two minutes; an intruder walks away." },
          ],
        },
      },
    },
    consequences: {
      success: { xp: 80 },
      failure: { meters: { security: -15 }, flags: [] },
    },
    debrief: {
      lesson: "Tailgating means following someone through a secure door. Attackers use uniforms, boxes, hurry and good manners to get held doors.",
      redFlags: [
        "No badge, but a reason why it doesn't matter",
        "Hurry and full hands so you feel rude saying no",
        "Asking to go somewhere deliveries never need to go",
      ],
      action: "Let the door close behind you, send visitors and deliveries to reception, and report anyone who tries to follow you in.",
    },
  },
  {
    id: "office-deepfake-ceo",
    number: 20,
    location: "office",
    title: "The boss on video",
    attackType: "deepfake",
    difficulty: 3,
    story: "A video call pops up on your office PC: {{ceo}}, the CEO, says it is urgent and confidential.",
    hint: "Watch the face as well as the words. Then check through a channel the caller doesn't control.",
    parTimeSec: 60,
    staging: { trigger: "interact", target: "office:pc", show: ["pc-call"] },
    variants: [
      { id: "kamran", vars: { ceo: "Kamran Akhtar", amount: "4,500,000", reason: "a confidential acquisition", payee: "Zenith Holdings" } },
      { id: "sadia", vars: { ceo: "Sadia Rehman", amount: "2,800,000", reason: "a secret settlement with a supplier", payee: "Crescent Trade Partners" } },
      { id: "junaid", vars: { ceo: "Junaid Malik", amount: "6,200,000", reason: "a deposit for a new office before the price goes up", payee: "Margalla Estates" } },
    ],
    defence: {
      type: "T",
      caller: { name: "{{ceo}}", role: "CEO, Nexus Corp (video call)", video: true },
      start: "open",
      nodes: {
        open: {
          speaker: "caller",
          text: "Good, you're there. I need Rs {{amount}} sent to {{payee}} today for {{reason}}. It's confidential, so don't involve Finance. Can you start the transfer now?",
          choices: [
            { id: "transfer", text: "Start the transfer: it's the CEO", rating: "unsafe", end: "breach", feedback: "The face and voice were generated. The money went to the attacker's account." },
            { id: "verify", text: "\"I'll call your office line to confirm, then follow the payment process.\"", rating: "safe", next: "pressure", feedback: "Right: verify through a channel the caller doesn't control." },
            { id: "glitch", text: "\"Your video keeps glitching. Can you turn your head?\"", rating: "risky", next: "pressure", feedback: "Glitches are a clue, but a better fake might not have them. Verifying is what really protects you." },
          ],
        },
        pressure: {
          speaker: "caller",
          text: "There's no time for that! I'm about to board a flight and my phone will be off. Just do it, I'll approve it all when I land.",
          timerSec: 15,
          timeoutChoice: "comply",
          choices: [
            { id: "comply", text: "Send it now so you don't upset the CEO", rating: "unsafe", end: "breach", feedback: "Urgency, secrecy and \"don't check\" are the attack. The money is gone." },
            { id: "policy", text: "\"Payments need two approvals and a call-back. I'll start that now.\"", rating: "safe", end: "blocked", feedback: "Right: a real CEO accepts the process they signed off." },
            { id: "report", text: "End the call and report it to the security team and the finance head", rating: "safe", end: "blocked", feedback: "Good: they confirm the CEO never called." },
          ],
        },
      },
    },
    consequences: {
      success: { xp: 130 },
      failure: { meters: { security: -20, money: -5000 }, flags: [] },
    },
    debrief: {
      lesson: "Deepfake video can copy a boss's face and voice. Attackers use it to rush staff into secret payments.",
      redFlags: [
        "Lips out of sync, no blinking, blurry edges when the head moves",
        "Secrecy: \"don't involve Finance\"",
        "Urgency that leaves no time to check",
        "A new payee and a large transfer",
      ],
      action: "Verify any payment request on a number you already have, follow two-person approval, and report the call even if you didn't pay.",
    },
  },
];
