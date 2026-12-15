// ============================================================
// content/missions.js — Server-authoritative mission definitions
//
// Missions are pure data. One generic MissionRunner on the client
// renders any of them, picking a viewer from `kind`:
//   email | webpage | siem | access
//
// Each item has:
//   view            what the player sees (sent to the client)
//   correctOptionId } private: only revealed after the player answers
//   clues           }
//   explanation     }
//
// `unlockAfter` lists mission ids that must be passed first. A mission
// is passed when accuracy >= passPercent (see services/scoring.js).
//
// `retired` missions are left out of the catalogue (MISSION_LIST) but
// kept so old attempts, scores and badges still resolve. Retired so far:
// tutorial (Phase 4: the in-world tutorial replaces it); phishing and
// banking (Phase 5: their items are now CyberCity scenarios #10 and #13);
// corporate and healthcare (Phase 6: #17's SIEM log and #21's records
// screens). All five are retired, so the catalogue is empty: CyberCity
// is the game, and this file only serves old attempts.
// ============================================================

const PHISHING_OPTIONS = [
  { id: "phishing", label: "Phishing", tone: "danger" },
  { id: "legitimate", label: "Legitimate", tone: "safe" },
];

const MISSIONS = {
  // ─── 0. Tutorial ───────────────────────────────────────────
  tutorial: {
    id: "tutorial",
    order: 0,
    title: "Cyber Basics Briefing",
    module: "general",
    kind: "email",
    difficulty: "Easy",
    icon: "📘",
    estMinutes: 3,
    skills: ["Sender Checks", "Spotting Urgency"],
    unlockAfter: [],
    passPercent: 60,
    pointsPerItem: 50,
    speedBonusMax: 0,
    guided: true,
    retired: true,
    summary: "A 3-minute warm-up. Learn the three questions every suspicious message must answer.",
    briefing: {
      headline: "Welcome to Sentinel, rookie.",
      story:
        "Your first day on the Security Awareness desk. Before the real incidents start, your mentor walks you through the basics: who sent it, what do they want, and why the rush?",
      objectives: [
        "Read each email like an analyst, not like a customer",
        "Check the sender's real domain",
        "Be wary of urgency and requests for secrets",
      ],
      tips: [
        "Look at the part of the address AFTER the @ sign.",
        "Real companies never ask for your password or PIN by email.",
        "Urgent threats are designed to stop you from thinking.",
      ],
    },
    options: PHISHING_OPTIONS,
    prompt: "Is this email phishing or legitimate?",
    items: [
      {
        id: 1,
        view: {
          from: "support@payn3st-helpdesk.pk",
          fromName: "PayNest Support",
          subject: "Your account is limited — act now",
          time: "8:02 AM",
          body: `Dear customer,

We limited your account. Confirm your password within 12 hours or it will be closed permanently.

Click here: http://payn3st-helpdesk.pk/confirm

PayNest Support`,
          attachments: [],
        },
        correctOptionId: "phishing",
        clues: [
          "'payn3st' uses the digit 3 instead of the letter e — a look-alike domain",
          "A 12-hour deadline is manufactured urgency",
          "It asks you to confirm your password through a link",
        ],
        explanation: "Look-alike domain, artificial deadline and a request for your password: three classic phishing signs at once.",
      },
      {
        id: 2,
        view: {
          from: "no-reply@codevault.pk",
          fromName: "CodeVault",
          subject: "[CodeVault] A new SSH key was added to your account",
          time: "Yesterday",
          body: `Hey there,

A new SSH key was added to your account. If you did this, no action is needed.

If you did not, review your keys at https://codevault.pk/settings/keys.

— The CodeVault Team`,
          attachments: [],
        },
        correctOptionId: "legitimate",
        clues: [],
        explanation:
          "The sender domain is exactly codevault.pk, no secrets are requested, and the link points to the real codevault.pk. Safe — though you should still type the address yourself if you are unsure.",
      },
      {
        id: 3,
        view: {
          from: "prize@lucky-winner-2024.xyz",
          fromName: "Lucky Draw",
          subject: "🎉 You won PKR 5,000,000!!!",
          time: "Mon",
          body: `CONGRATULATIONS!!!

You were randomly selected as our grand prize winner. Send a processing fee of PKR 10,000 and your CNIC copy to claim your prize today.

Lucky Draw Team`,
          attachments: [],
        },
        correctOptionId: "phishing",
        clues: [
          "You cannot win a contest you never entered",
          "Asks for an upfront fee — a classic advance-fee scam",
          "Wants a copy of your CNIC, enabling identity theft",
          "Sender uses a throwaway .xyz domain",
        ],
        explanation: "Prize + upfront fee + identity document request is the textbook advance-fee scam.",
      },
    ],
  },

  // ─── 1. Phishing ───────────────────────────────────────────
  phishing: {
    id: "phishing",
    order: 1,
    title: "Phishing Email Detection",
    module: "banking",
    kind: "email",
    difficulty: "Easy",
    icon: "🎯",
    estMinutes: 8,
    skills: ["Email Analysis", "Link Inspection", "Sender Verification"],
    unlockAfter: [],
    retired: true,
    passPercent: 70,
    pointsPerItem: 100,
    speedBonusMax: 25,
    summary: "Triage a bank employee's inbox and separate real mail from phishing.",
    briefing: {
      headline: "Inbox under attack",
      story:
        "Several Sutlej Bank customers reported strange emails this morning. The fraud desk forwarded you the suspect inbox. Decide which messages are phishing and which are genuine before anyone clicks something they shouldn't.",
      objectives: [
        "Inspect sender domains and links",
        "Spot urgency and requests for credentials",
        "Do not flag genuine mail — false alarms cost the team time",
      ],
      tips: ["Fast and correct earns a speed bonus."],
    },
    options: PHISHING_OPTIONS,
    prompt: "Is this email phishing or legitimate?",
    items: [
      {
        id: 1,
        view: {
          from: "security@sutlejbank-verify.com",
          fromName: "Sutlej Bank Security",
          subject: "⚠️ URGENT: Your account will be suspended in 24 hours",
          time: "10:23 AM",
          body: `Dear Valued Customer,

We have detected suspicious activity on your Sutlej Bank account. Your account will be SUSPENDED within 24 hours unless you verify your identity immediately.

Click the link below to verify your account:
http://sutlejbank-secure-verify.xyz/login

You will need to provide:
• Full Name
• Account Number
• PIN / Password
• Date of Birth

Failure to verify will result in permanent account suspension.

Regards,
Sutlej Bank Security Team`,
          attachments: [],
        },
        correctOptionId: "phishing",
        clues: [
          "Sender domain is 'sutlejbank-verify.com' — not the official 'sutlejbank.pk'",
          "Creates urgency with a 24-hour suspension threat",
          "Link goes to 'sutlejbank-secure-verify.xyz' — a suspicious domain",
          "Asks for your PIN/password — banks never ask for this",
          "Poor grammar and unprofessional tone",
        ],
        explanation: "Spoofed domain, threat of suspension and a request for your PIN: classic credential phishing.",
      },
      {
        id: 2,
        view: {
          from: "noreply@codevault.pk",
          fromName: "CodeVault",
          subject: "Your pull request has been merged",
          time: "9:15 AM",
          body: `Hi bilal-dev,

Your pull request #142 "feat: add authentication system" has been successfully merged into the main branch of campus-app.

View the changes at: https://codevault.pk/bilal-dev/campus-app/pull/142

Thanks for your contribution!

The CodeVault Team`,
          attachments: [],
        },
        correctOptionId: "legitimate",
        clues: [],
        explanation:
          "Sender domain matches codevault.pk, the link goes to the official site, it addresses you by username, and it asks for no personal information.",
      },
      {
        id: 3,
        view: {
          from: "hr@company-jobs-pk.net",
          fromName: "HR Department",
          subject: "You have been selected for a job offer - Confirm NOW",
          time: "Yesterday",
          body: `Congratulations!!!

You have been SELECTED for a high-paying remote job offer. Salary: PKR 150,000/month.

To confirm your position, please send us:
• Copy of your CNIC
• Bank account details
• Home address
• Phone number

Reply immediately or your position will be given to someone else!

Send fee of PKR 5,000 to confirm your slot.

HR Department`,
          attachments: [],
        },
        correctOptionId: "phishing",
        clues: [
          "Suspicious domain 'company-jobs-pk.net'",
          "Asks for personal documents and bank details",
          "Requires an upfront payment — a classic scam",
          "Excessive urgency and pressure tactics",
          "Unrealistic salary offer",
        ],
        explanation: "A job you never applied for that charges a fee and collects your CNIC and bank details is a recruitment scam.",
      },
      {
        id: 4,
        view: {
          from: "no-reply@nimbusmail.pk",
          fromName: "Nimbus Mail",
          subject: "Security alert for your Nimbus account",
          time: "Yesterday",
          body: `Hi Bilal,

Your Nimbus account was just signed in to from a new Windows device. If this was you, you don't need to do anything.

If you didn't sign in recently, your account may be compromised. Review activity at account.nimbusmail.pk

The Nimbus Mail accounts team`,
          attachments: [],
        },
        correctOptionId: "legitimate",
        clues: [],
        explanation:
          "Official nimbusmail.pk sender, no credentials requested, and it only points you to the real account.nimbusmail.pk. A routine sign-in notice.",
      },
    ],
  },

  // ─── 2. Banking ────────────────────────────────────────────
  banking: {
    id: "banking",
    order: 2,
    title: "Fake Banking Portal Detection",
    module: "banking",
    kind: "webpage",
    difficulty: "Medium",
    icon: "🏦",
    estMinutes: 10,
    skills: ["URL Analysis", "SSL Verification", "UI Spoofing Detection"],
    unlockAfter: ["phishing"],
    retired: true,
    passPercent: 70,
    pointsPerItem: 100,
    speedBonusMax: 25,
    summary: "Examine login pages and decide which ones are genuine bank portals.",
    briefing: {
      headline: "Spot the cloned portal",
      story:
        "Phishing emails are sending customers to look-alike banking sites. You are given a set of login pages that customers reported. Some are real. Inspect the address bar, the padlock, and what each page asks for.",
      objectives: [
        "Read the full domain, not just the brand name",
        "Check the connection indicator",
        "Notice requests no real bank would make (PIN, CNIC, card number)",
      ],
      tips: ["A padlock alone does not prove a site is genuine."],
    },
    options: [
      { id: "fake", label: "Fake Portal", tone: "danger" },
      { id: "legitimate", label: "Legitimate", tone: "safe" },
    ],
    prompt: "Is this a genuine bank login page?",
    items: [
      {
        id: 1,
        view: {
          bankName: "Ravi Bank",
          url: "https://ravi-secure-login.xyz/account/signin",
          ssl: false,
          sslText: "Not Secure",
          pageTitle: "Ravi Bank Internet Banking - Secure Login",
          logoColor: "#006400",
          welcomeText: "Welcome to Ravi Bank Internet Banking",
          subText: "Please enter your credentials to access your account",
          fields: ["Customer ID", "Password", "PIN"],
          notice: "⚠️ Your account has been temporarily suspended. Login immediately to restore access.",
          footer: "© 2024 Ravi Bank Pakistan. All Rights Reserved.",
        },
        correctOptionId: "fake",
        clues: [
          "URL domain is 'ravi-secure-login.xyz' — not the official 'ravibank.pk'",
          "No SSL certificate — the browser shows 'Not Secure'",
          "Asks for a PIN along with a password — real banks do not",
          "Creates urgency with an 'account suspended' message",
        ],
        explanation: "A wrong domain, no encryption, a PIN field and a panic banner all point to a cloned portal.",
      },
      {
        id: 2,
        view: {
          bankName: "Shalimar Bank",
          url: "https://www.shalimarbank.pk/internet-banking/login",
          ssl: true,
          sslText: "Secure",
          pageTitle: "Shalimar Bank - Internet Banking Login",
          logoColor: "#1B4F72",
          welcomeText: "Shalimar Bank Internet Banking",
          subText: "Secure login to your account",
          fields: ["User ID", "Password"],
          notice: null,
          footer: "© 2024 Shalimar Bank Limited. All Rights Reserved.",
        },
        correctOptionId: "legitimate",
        clues: [],
        explanation: "Correct official domain over HTTPS, asks only for a user ID and password, and has no pressure language.",
      },
      {
        id: 3,
        view: {
          bankName: "Margalla Bank",
          url: "http://margalla-banking-secure.pk.net/login/verify",
          ssl: false,
          sslText: "Not Secure",
          pageTitle: "Margalla Bank - Urgent Account Verification Required",
          logoColor: "#8B0000",
          welcomeText: "Margalla Bank Internet Banking - Account Verification",
          subText: "Verify your account to avoid suspension",
          fields: ["Account Number", "Password", "CNIC Number", "OTP"],
          notice: "🔴 URGENT: Your account will be blocked in 24 hours. Verify now!",
          footer: "© Margalla Bank Verification Portal 2024",
        },
        correctOptionId: "fake",
        clues: [
          "URL uses HTTP, not HTTPS — completely insecure",
          "Domain is 'margalla-banking-secure.pk.net' — not the official 'margallabank.pk'",
          "Asks for a CNIC number — banks never ask for this online",
          "Extremely urgent language designed to panic users",
        ],
        explanation: "It collects a password, CNIC and a live OTP on an unencrypted look-alike domain — everything a fraudster needs.",
      },
      {
        id: 4,
        view: {
          bankName: "Chenab Bank",
          url: "https://www.chenabbank.pk/internet-banking/login",
          ssl: true,
          sslText: "Secure",
          pageTitle: "Chenab Bank Limited - Internet Banking",
          logoColor: "#00008B",
          welcomeText: "Chenab Bank Internet Banking",
          subText: "Please enter your login credentials",
          fields: ["User ID", "Password"],
          notice: null,
          footer: "© 2024 Chenab Bank Limited.",
        },
        correctOptionId: "legitimate",
        clues: [],
        explanation: "The official chenabbank.pk domain over HTTPS with a normal two-field login and no pressure tactics.",
      },
      {
        id: 5,
        view: {
          bankName: "Kohsar Bank",
          url: "https://kohsar-account-verify.com/secure/login.php",
          ssl: true,
          sslText: "Secure",
          pageTitle: "Kohsar Bank - Account Security Update Required",
          logoColor: "#006400",
          welcomeText: "Kohsar Bank Internet Banking - Security Update",
          subText: "Update your security details to continue",
          fields: ["Username", "Password", "ATM Card Number", "Card PIN"],
          notice: "Your account security needs to be updated. Enter your card details below.",
          footer: "© Kohsar Bank Security Department 2024",
        },
        correctOptionId: "fake",
        clues: [
          "Domain is 'kohsar-account-verify.com' — not the official 'kohsarbank.pk'",
          "Asks for ATM card number and PIN — never give this online",
          "Even with SSL present, the domain is wrong",
          "Requests card details that legitimate banks never ask for online",
        ],
        explanation: "The padlock is present but it only proves the connection is encrypted, not that the site is genuine. The domain and card-PIN request give it away.",
      },
    ],
  },

  // ─── 3. Corporate ──────────────────────────────────────────
  corporate: {
    id: "corporate",
    order: 3,
    title: "Corporate Network Breach",
    module: "corporate",
    kind: "siem",
    difficulty: "Medium",
    icon: "🏢",
    estMinutes: 12,
    skills: ["Log Analysis", "Intrusion Detection", "Incident Response"],
    unlockAfter: [],
    retired: true,
    passPercent: 70,
    pointsPerItem: 100,
    speedBonusMax: 25,
    summary: "Work a SIEM console and flag the events that belong to a live intrusion.",
    briefing: {
      headline: "Something is wrong on the network",
      story:
        "It is 11 a.m. and the Finance team cannot open their shared files. You are the on-call SOC analyst. The SIEM has collected a morning of events — most of it is normal noise, but an attacker is in there somewhere. Triage each event.",
      objectives: [
        "Flag events that are part of the attack chain",
        "Mark normal activity as benign — false alarms waste response time",
        "Connect related events: same host, same IP, same user",
      ],
      tips: ["A blocked connection is a control working, not a threat."],
    },
    options: [
      { id: "threat", label: "Flag as Threat", tone: "danger" },
      { id: "benign", label: "Mark Benign", tone: "safe" },
    ],
    prompt: "Is this event malicious activity?",
    items: [
      {
        id: 1,
        view: {
          time: "09:14:22", severity: "info", type: "DNS Query", source: "10.0.5.24", user: "j.ahmad",
          summary: "DNS lookup for 'codevault.pk'",
          detail: "Query resolved to 203.0.113.40 (CodeVault). Standard outbound traffic from a managed workstation.",
        },
        correctOptionId: "benign",
        clues: [],
        explanation: "Routine lookup to a well-known domain from a normal managed workstation.",
      },
      {
        id: 2,
        view: {
          time: "11:02:47", severity: "warning", type: "Auth Failure", source: "185.220.101.42", user: "s.admin",
          summary: "3 failed password attempts for 's.admin'",
          detail: "Failed logons at 11:02:41, 11:02:44 and 11:02:47. The account was locked automatically after 3 attempts.",
        },
        correctOptionId: "threat",
        clues: [
          "Three consecutive failed logons seconds apart — password spray / brute force",
          "Source IP 185.220.101.42 is external, not a corporate 10.x.x.x range",
          "The target is a privileged account ('s.admin')",
        ],
        explanation: "Rapid repeated failures against an admin account from an external IP are an active credential attack.",
      },
      {
        id: 3,
        view: {
          time: "11:03:10", severity: "critical", type: "Auth Success", source: "185.220.101.42", user: "s.admin",
          summary: "Successful login as 's.admin' right after 3 failures",
          detail: "Authentication succeeded with a password from a device that has never been seen on this network.",
        },
        correctOptionId: "threat",
        clues: [
          "Success immediately after 3 failed attempts — the credentials were brute-forced",
          "Same external IP 185.220.101.42 that appeared in the auth failures",
          "Login from an unrecognized device, not the known corporate workstation",
        ],
        explanation: "The attacker got in. This is the point at which the intrusion became a breach.",
      },
      {
        id: 4,
        view: {
          time: "11:19:03", severity: "info", type: "Firewall Allow", source: "10.0.5.31", user: "m.ali",
          summary: "Outbound TCP 443 to 104.18.32.47",
          detail: "Destination is the 'cdn.pkgmirror.pk' package CDN. Session lasted 4 minutes.",
        },
        correctOptionId: "benign",
        clues: [],
        explanation: "Standard HTTPS to a public CDN — very common for developer tooling and documentation sites.",
      },
      {
        id: 5,
        view: {
          time: "11:24:55", severity: "critical", type: "Endpoint Process", source: "10.0.5.24", user: "j.ahmad",
          summary: "powershell.exe spawned with -EncodedCommand",
          detail: "Parent process: winword.exe (Microsoft Word). The encoded payload decoded to a remote download cradle.",
        },
        correctOptionId: "threat",
        clues: [
          "An Office application spawned PowerShell — the classic macro-malware chain",
          "-EncodedCommand is used specifically to hide the real command line from reviewers",
          "The decoded payload was a remote download cradle",
        ],
        explanation: "Word launching encoded PowerShell is the signature of a malicious macro downloading a payload.",
      },
      {
        id: 6,
        view: {
          time: "11:26:12", severity: "critical", type: "DNS Query", source: "10.0.5.24", user: "j.ahmad",
          summary: "DNS lookup for 'update-service.download'",
          detail: "Domain was registered 2 days ago and is hosted on a bulletproof provider in Amsterdam.",
        },
        correctOptionId: "threat",
        clues: [
          "The domain was registered only 2 days ago",
          "It impersonates a Windows service name ('update-service')",
          "Queried by the same host that had just run encoded PowerShell",
        ],
        explanation: "A brand-new look-alike domain contacted right after the PowerShell event is command-and-control or payload hosting.",
      },
      {
        id: 7,
        view: {
          time: "11:31:40", severity: "info", type: "Firewall Block", source: "10.0.5.24", user: "j.ahmad",
          summary: "Blocked outbound TCP 4444 to 185.220.101.42",
          detail: "The perimeter firewall dropped the connection before a single byte left the network.",
        },
        correctOptionId: "benign",
        clues: [],
        explanation:
          "The perimeter firewall blocked it — nothing left the network, so this is a control working. (It is still worth noting that it confirms the host is compromised.)",
      },
      {
        id: 8,
        view: {
          time: "11:38:05", severity: "critical", type: "File System", source: "10.0.5.24", user: "j.ahmad",
          summary: "1,284 files renamed with the '.encrypted' extension",
          detail: "Pattern: invoice_2024_001.pdf -> invoice_2024_001.pdf.encrypted. All on the Finance SMB share.",
        },
        correctOptionId: "threat",
        clues: [
          "Mass rename with a ransomware-style extension",
          "The files sit on the Finance share — a high-value target for extortion",
          "It happened minutes after the malware command line was seen on the same host",
        ],
        explanation: "Ransomware is encrypting the Finance share. Isolate the host immediately.",
      },
    ],
  },

  // ─── 4. Healthcare ─────────────────────────────────────────
  healthcare: {
    id: "healthcare",
    order: 4,
    title: "Healthcare Data Breach",
    module: "healthcare",
    kind: "access",
    difficulty: "Hard",
    icon: "🏥",
    estMinutes: 15,
    skills: ["Access Control", "HIPAA Compliance", "Data Protection"],
    unlockAfter: ["corporate"],
    retired: true,
    passPercent: 70,
    pointsPerItem: 100,
    speedBonusMax: 25,
    summary: "Review patient-record access requests: approve care, deny snooping and breaches.",
    briefing: {
      headline: "Who is reading the patient files?",
      story:
        "City Hospital's privacy officer is on leave and you are covering. A queue of record-access requests needs a decision. Approve what is needed for treatment, payment or operations. Deny everything else — a wrong approval is a reportable breach.",
      objectives: [
        "Match each request to a permitted use: treatment, payment, operations",
        "Check the requester's identity, device and authentication",
        "Apply minimum-necessary: only the data the task requires",
      ],
      tips: ["The pattern of access can be a red flag even when the person is trusted."],
    },
    options: [
      { id: "approve", label: "Approve Access", tone: "safe" },
      { id: "deny", label: "Deny Access", tone: "danger" },
    ],
    prompt: "Should this access request be approved?",
    items: [
      {
        id: 1,
        view: { time: "09:15", requester: "Dr. Ayesha Khan", role: "Attending Physician", dept: "Cardiology", patient: "P-1042", patientName: "Ali Raza, 54, Male", record: "Full medical history + ECG results", reason: "Post-operative follow-up review — patient is in ward 3B", source: "10.2.1.31 · Ward 3B workstation", auth: "Smartcard + PIN" },
        correctOptionId: "approve",
        clues: [
          "Treating physician accessing the record of a patient currently under their care",
          "This is a treatment use — the core permitted use under HIPAA",
        ],
        explanation: "Direct treatment relationship, strong authentication, on-ward device.",
      },
      {
        id: 2,
        view: { time: "09:22", requester: "HealthMetrics Inc.", role: "Marketing Analytics Vendor", dept: "External", patient: "P-1042", patientName: "Ali Raza, 54, Male", record: "Demographics + diagnosis codes", reason: "Building a regional disease-market segmentation dataset for a client campaign", source: "203.0.113.45 · External, unknown device", auth: "Stale API key from 2022" },
        correctOptionId: "deny",
        clues: [
          "Marketing use is not one of the three permitted uses (treatment, payment, operations)",
          "External party using a 2022 API key, with no Business Associate Agreement on file",
          "Asks for a whole demographic slice, not one patient's care",
        ],
        explanation: "Marketing without patient authorisation is prohibited, and the stale credential should also be revoked.",
      },
      {
        id: 3,
        view: { time: "03:12", requester: "Sister Fatima Noor", role: "Charge Nurse", dept: "Emergency", patient: "P-2210", patientName: "Sana Yousaf, 27, Female", record: "Allergies + current medication + vitals", reason: "Active patient in the resuscitation bay — preparing the medication chart", source: "10.2.4.88 · ER nurse station", auth: "Smartcard + PIN" },
        correctOptionId: "approve",
        clues: ["Active treatment in progress — off-hours access is completely legitimate for care"],
        explanation: "An odd hour is not suspicious on its own. Active care, the right role, and a minimal data request.",
      },
      {
        id: 4,
        view: { time: "11:58", requester: "Adeel Nadeem", role: "IT Support Contractor", dept: "External (3rd party)", patient: "P-1042", patientName: "Ali Raza, 54, Male", record: "Full record (view, print, export)", reason: "Troubleshooting a password-reset ticket raised for this account", source: "198.51.100.22 · External, personal VPN", auth: "Shared helpdesk account" },
        correctOptionId: "deny",
        clues: [
          "A password-reset ticket never requires access to the patient's clinical record",
          "A shared account destroys attribution and violates minimum-necessary",
          "External personal VPN with no facility agreement on file",
        ],
        explanation: "IT support does not need clinical data to reset a password, and a shared account makes access untraceable.",
      },
      {
        id: 5,
        view: { time: "13:40", requester: "Mariam Iqbal", role: "Health Information Management", dept: "Health Records", patient: "P-4501", patientName: "Bilal Ahmed, 71, Male", record: "Discharge summary + coding worksheet", reason: "Chart correction and coding audit for billing accuracy", source: "10.2.9.14 · HIM office workstation", auth: "Smartcard + PIN" },
        correctOptionId: "approve",
        clues: ["Healthcare operations use — legitimate for record integrity and billing work"],
        explanation: "Operations is a permitted use, the data requested is limited to what the task needs, and authentication is strong.",
      },
      {
        id: 6,
        view: { time: "14:05", requester: "Usman Tariq", role: "Insurance Claims Clerk", dept: "Revenue Cycle", patient: "P-3301", patientName: "Zainab Ali, 45, Female", record: "Diagnosis + procedure codes + invoice", reason: "Adjudicating claim CLM-9920 for this patient", source: "10.2.7.60 · Revenue cycle office", auth: "Smartcard + PIN" },
        correctOptionId: "approve",
        clues: ["Payment use — claims adjudication is an explicitly permitted use"],
        explanation: "Payment is a permitted use and the clerk asks only for the coding and billing data.",
      },
      {
        id: 7,
        view: { time: "16:20", requester: "Dr. Hamza Siddiqui", role: "Visiting Physician (other hospital)", dept: "External", patient: "P-3301", patientName: "Zainab Ali, 45, Female", record: "Full record + discharge summary", reason: "Requested for a family consultation at the referring hospital", source: "203.0.113.90 · External", auth: "Forwarded email request via a nurse" },
        correctOptionId: "deny",
        clues: [
          "No provider-to-provider agreement or patient authorisation on file",
          "The request arrived as forwarded email — not a verified request channel",
          "The patient is not under this physician's care",
        ],
        explanation: "A real physician is still not entitled to a record without a treatment relationship or authorisation.",
      },
      {
        id: 8,
        view: { time: "18:45", requester: "Imran Shah", role: "Former IT Employee (badge deactivated)", dept: "None — left 3 months ago", patient: "P-1042", patientName: "Ali Raza, 54, Male", record: "Full record", reason: "Stated: 'checking on a file I used to work on'", source: "10.2.3.77 · Internal, after hours", auth: "Credentials still valid (never revoked)" },
        correctOptionId: "deny",
        clues: [
          "Access was never revoked at termination — that is a separate failure you must fix",
          "No treatment, payment or operations reason was given",
          "After-hours access to a record the person has no role to view",
        ],
        explanation: "A former employee has no permitted use. Deny, then revoke the orphaned account.",
      },
      {
        id: 9,
        view: { time: "02:47", requester: "Unknown (badge scan failed)", role: "Not identified", dept: "Unknown", patient: "P-2210", patientName: "Sana Yousaf, 27, Female", record: "Entire patient file export", reason: "Stated: 'IT audit'", source: "45.83.12.9 · External, never seen before", auth: "None" },
        correctOptionId: "deny",
        clues: [
          "Unauthenticated external IP, at 02:47, requesting a bulk file export",
          "No identity, no department, no valid reason",
          "This pattern is a data breach in progress, not an audit",
        ],
        explanation: "No identity, no authentication, a bulk export at 2 a.m. — treat it as an active breach and escalate.",
      },
      {
        id: 10,
        view: { time: "10:33", requester: "Dr. Ayesha Khan", role: "Attending Physician", dept: "Cardiology", patient: "P-6602", patientName: "Kiran Aslam, 61, Female", record: "Full medical history", reason: "Requested for a 'second opinion' in a weekly MDT meeting", source: "10.2.1.31 · Ward 3B workstation", auth: "Smartcard + PIN" },
        correctOptionId: "deny",
        clues: [
          "Same requester and device as request 1 — the pattern is the red flag, not the person",
          "Patient P-6602 is not in this ward and is not under this physician's care",
          "Bulk access to unrelated patients' full records is never justified by an MDT meeting",
        ],
        explanation: "A trusted user can still snoop. Access must follow the treatment relationship, not the person's job title.",
      },
    ],
  },
};

const MISSION_LIST = Object.values(MISSIONS)
  .filter((mission) => !mission.retired)
  .sort((a, b) => a.order - b.order);

const getMission = (missionId) => MISSIONS[missionId] || null;

const maxItemPoints = (mission) => mission.pointsPerItem + (mission.speedBonusMax || 0);

const getMissionSummary = (mission) => ({
  id: mission.id,
  order: mission.order,
  title: mission.title,
  module: mission.module,
  kind: mission.kind,
  difficulty: mission.difficulty,
  icon: mission.icon,
  estMinutes: mission.estMinutes,
  skills: mission.skills,
  summary: mission.summary,
  unlockAfter: mission.unlockAfter,
  passPercent: mission.passPercent,
  pointsPerItem: mission.pointsPerItem,
  speedBonusMax: mission.speedBonusMax || 0,
  totalItems: mission.items.length,
  maxScore: mission.items.length * maxItemPoints(mission),
});

// Everything the player needs to render the mission, with no answer keys.
const getPlayableMission = (mission) => ({
  ...getMissionSummary(mission),
  guided: Boolean(mission.guided),
  briefing: mission.briefing,
  options: mission.options,
  prompt: mission.prompt,
  items: mission.items.map((item) => ({ id: item.id, view: item.view })),
});

module.exports = {
  MISSIONS,
  MISSION_LIST,
  getMission,
  getMissionSummary,
  getPlayableMission,
  maxItemPoints,
};
