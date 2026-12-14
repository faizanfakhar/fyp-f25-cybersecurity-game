// ============================================================
// Home scenarios (GAME_PLAN §8, #1–4). Phase 3 ships #2 as the
// reference Decision scenario; Phase 4 adds #1, #3 and #4.
// ============================================================

module.exports = [
  {
    id: "home-parcel-smish",
    number: 2,
    location: "home",
    title: "The parcel that never was",
    attackType: "smishing",
    difficulty: 1,
    story: "Your phone buzzes. A courier says a parcel for you is on hold.",
    hint: "Unexpected delivery fee? Look closely at the link before you tap anything.",
    parTimeSec: 45,
    staging: {
      trigger: "phone",
      app: "messages",
      delaySec: 6,
      from: "{{sender}}",
      preview: "Your parcel is on hold. Pay the Rs {{fee}} redelivery fee...",
    },
    variants: [
      { id: "swiftpost", vars: { sender: "SwiftPost PK", fee: "149", domain: "swiftpost-redeliver.top", courier: "SwiftPost" } },
      { id: "indus-express", vars: { sender: "+92 341 7782190", fee: "99", domain: "indus-xpress-pk.info", courier: "Indus Express" } },
      { id: "ravi-couriers", vars: { sender: "RaviCouriers", fee: "250", domain: "ravi-couriers.help-desk.cc", courier: "Ravi Couriers" } },
    ],
    defence: {
      type: "D",
      prompt: "What do you do with this message? Pick every action you would take.",
      artefact: {
        kind: "sms",
        from: "{{sender}}",
        body: "{{courier}}: Your parcel is on hold due to an unpaid redelivery fee of Rs {{fee}}. Pay within 12 hours or it will be returned: https://{{domain}}/pay",
      },
      select: "many",
      minSafe: 1,
      options: [
        { id: "inspect", text: "Look at the link without tapping: it is not the courier's real website", safe: true, feedback: "Right: the domain is a look-alike, not the courier's official site." },
        { id: "report", text: "Report it as spam and block the sender", safe: true, feedback: "Reporting helps the network block the sender for everyone." },
        { id: "delete", text: "Delete the message", safe: true, feedback: "Good: nothing to keep once it is reported." },
        { id: "pay", text: "Tap the link and pay, it is only a small fee", safe: false, feedback: "The small fee is bait: the form steals your card details." },
        { id: "reply", text: "Reply STOP to unsubscribe", safe: false, feedback: "Replying confirms your number is active and invites more scams." },
      ],
    },
    consequences: {
      success: { xp: 60 },
      failure: { meters: { security: -15, money: -12000, privacy: -15 }, flags: ["leaked-card"] },
    },
    debrief: {
      lesson: "Couriers do not ask for small fees through links in SMS. Smishing uses urgency and tiny amounts so you pay without thinking.",
      redFlags: [
        "A delivery you were not expecting",
        "A deadline: pay within hours or lose the parcel",
        "A link to a look-alike domain, not the courier's site",
      ],
      action: "Never pay from an SMS link. Check deliveries in the courier's official app or website, then report the message as spam.",
    },
  },
];
