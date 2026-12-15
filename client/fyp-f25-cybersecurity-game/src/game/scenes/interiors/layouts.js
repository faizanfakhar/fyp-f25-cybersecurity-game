// ============================================================
// layouts.js — furniture and key objects of each interior.
// Key objects (GAME_PLAN §3) are interactables; their ids are
// what Phase 3+ scenarios hook into, e.g. "home:laptop".
//
// Room space: centred on the origin, front wall (street door) at
// z = +d/2, back wall at z = -d/2. Keep |x| < 1.5 near the door
// clear: the player spawns there.
// ============================================================

import {
  DESK, CHAIR, MONITOR, LAPTOP, ROUTER, SOFA, BED, SHELF, PLANT, RUG,
  COUNTER, WALL_SCREEN, KIOSK, PARCEL_STACK, SERVER_RACK, SECURE_DOOR,
  HOSPITAL_BED, INFUSION_PUMP, BADGE_READER, HMI_CONSOLE, TURBINE,
  PIPE_RUN, GAUGE, PERSON, PALETTE as C,
} from "../kit/prefabs";

const HALF_PI = Math.PI / 2;
const box = (size, at, color, extra = {}) => [{ shape: "box", size, at, color, ...extra }];

/** Desk + chair + monitor (or laptop) as one workstation facing +Z. */
function workstation(api, x, z, rotY, { screen = MONITOR, chair = true } = {}) {
  api.place(DESK, x, z, rotY, { collide: [1.6, 0.8, 0.8] });
  api.place(screen, x, z, rotY);
  if (chair) {
    const cx = x + Math.sin(rotY) * 0.75;
    const cz = z + Math.cos(rotY) * 0.75;
    api.place(CHAIR, cx, cz, rotY + Math.PI);
  }
}

export const HOME = {
  id: "home",
  size: { w: 14, d: 10, h: 3.2 },
  floor: 0xc8a27a,
  wall: 0xf5efe6,
  trim: 0x8b6b4a,
  objective: "Look around your home: the laptop, the Wi-Fi router and the phone.",
  build(api) {
    // Living area (left).
    api.place(RUG(0x9f1239, 3.6, 2.6), -4.2, -2.2);
    api.place(SOFA, -4.2, -1.2, Math.PI, { collide: [2.0, 0.9, 0.9] });
    api.place(WALL_SCREEN(2.2, 1.2, 0x1e3a8a), -4.2, -4.78, 0, { y: 1.6 });
    api.place(box([0.6, 0.55, 0.6], [0, 0.27, 0], C.darkWood), -6.2, -1.2, 0, { collide: [0.6, 0.6, 0.6] });
    api.place(box([0.09, 0.02, 0.17], [0, 0.56, 0], C.black), -6.2, -1.2); // home phone
    api.interact({ id: "phone", label: "home phone", verb: "Check", x: -6.2, y: 0.6, z: -1.2, radius: 1.5,
      data: { description: "The landline. Callers who claim to be your bank can be anyone." } });

    // Study corner (right back).
    workstation(api, 4.5, -3.9, 0, { screen: LAPTOP });
    api.interact({ id: "laptop", label: "laptop", verb: "Use", x: 4.5, y: 0.8, z: -3.5, radius: 1.7,
      data: { description: "Your laptop. Nothing new on the news site." } });
    // Scenario staging: a flashing pop-up (#3) or the sign-up page (#4) on the screen.
    api.stage("laptop-popup", {
      parts: box([0.42, 0.26, 0.02], [0, 0, 0], 0xdc2626, { emissive: 0xdc2626 }),
      label: "⚠ UPDATE NOW!", labelBg: "rgba(185, 28, 28, 0.95)",
    }, 4.5, 1.15, -3.75);
    api.stage("laptop-signup", {
      parts: box([0.42, 0.26, 0.02], [0, 0, 0], 0x2563eb, { emissive: 0x2563eb }),
      label: "🔑 Create account", labelBg: "rgba(29, 78, 216, 0.95)",
    }, 4.5, 1.15, -3.75);
    api.place(SHELF, 6.6, -1.2, -HALF_PI, { collide: [1.2, 1.8, 0.4] });
    api.place(ROUTER, 6.55, -1.2, -HALF_PI, { y: 1.8 });
    api.interact({ id: "router", label: "Wi-Fi router", verb: "Inspect", x: 6.3, y: 1.4, z: -1.2, radius: 1.8,
      data: { description: "The Wi-Fi router. Its lights blink steadily." } });
    // #1: a blinking alert over the router while an unknown device is on it.
    api.stage("router-alert", { label: "⚠ Unknown device", labelBg: "rgba(217, 119, 6, 0.95)" }, 6.4, 1.95, -1.2);

    // Bedroom corner (left front) and kitchen counter (right front).
    api.place(BED, -5.4, 3.1, HALF_PI, { collide: [1.6, 0.9, 2.1] });
    api.place(COUNTER(3, C.white), 6.3, 2.6, -HALF_PI, { collide: [3, 1.1, 0.7] });
    api.place(PLANT, -6.5, -4.4);
    api.place(PLANT, 2.2, -4.4);
  },
};

export const MAIL = {
  id: "mail",
  size: { w: 18, d: 12, h: 3.6 },
  floor: 0xd6d3d1,
  wall: 0xdbeafe,
  trim: 0x1d4ed8,
  objective: "Collect your mail and check the terminals.",
  build(api) {
    api.place(COUNTER(8, 0x1d4ed8), 0, -3.4, 0, { collide: [8, 1.1, 0.8] });
    api.place(PERSON, 0, -4.4, 0, { collide: [0.6, 1.7, 0.6] });
    api.interact({ id: "clerk", label: "postal clerk", verb: "Talk to", x: 0, z: -2.6, radius: 1.6,
      data: { description: "\"Parcel for you? Show me the tracking SMS... wait, we never send links.\"" } });
    for (const z of [-2.5, 0.5, 3.0]) {
      api.place(KIOSK, -7.9, z, HALF_PI, { collide: [0.6, 1.4, 0.5] });
    }
    api.interact({ id: "terminal", label: "mail terminal", verb: "Use", x: -7.0, z: 0.5, radius: 1.8,
      data: { description: "Self-service mail terminals: check your inbox here." } });
    api.interact({ id: "kiosk", label: "office mail kiosk", verb: "Use", x: -7.0, z: -2.5, radius: 1.6,
      data: { description: "A kiosk for your work email. No new messages." } });
    // Scenario staging: a new message waiting on a terminal (#10, #11).
    api.stage("terminal-mail", { label: "✉ 1 new message", labelBg: "rgba(29, 78, 216, 0.95)" }, -7.9, 2.0, 0.5);
    api.stage("kiosk-mail", { label: "📎 Invoice from a supplier", labelBg: "rgba(217, 119, 6, 0.95)" }, -7.9, 2.0, -2.5);
    api.place(PARCEL_STACK, -2.5, -5.4);
    api.place(PARCEL_STACK, 2.8, -5.3, 0.4);
    api.place(SHELF, 6.0, -5.6, 0, { collide: [1.2, 1.8, 0.4] });
    api.place(SHELF, 7.4, -5.6, 0, { collide: [1.2, 1.8, 0.4] });
    api.place(PARCEL_STACK, 7.6, 2.5, 1.2, { collide: [0.7, 1, 0.6] });
    api.place(PLANT, 8.2, 5.2);
  },
};

export const BANK = {
  id: "bank",
  size: { w: 20, d: 14, h: 4.2 },
  floor: 0xe7e5e4,
  wall: 0xecfdf5,
  trim: 0x047857,
  objective: "Visit the teller and browse the upgrades shop.",
  build(api) {
    api.place(COUNTER(10, 0x065f46), 0, -4.0, 0, { collide: [10, 1.1, 0.8] });
    // Low screen (flat colours cannot be see-through): tellers stay visible.
    api.place(box([10, 0.35, 0.04], [0, 1.27, 0], C.glass), 0, -3.7);
    api.place(PERSON, -2.5, -4.9, 0);
    api.place(PERSON, 2.5, -4.9, 0);
    api.interact({ id: "teller", label: "teller", verb: "Talk to", x: -2.5, z: -3.2, radius: 1.6,
      data: { description: "\"Welcome to SecureBank. We will never ask for your PIN or OTP.\"" } });
    api.place(KIOSK, 8.8, -0.5, -HALF_PI, { collide: [0.6, 1.4, 0.5] });
    api.interact({ id: "upgrades", label: "upgrades shop", verb: "Open", x: 7.9, z: -0.5, radius: 1.7,
      data: { description: "Upgrades shop: password manager, VPN, security key and antivirus." } });
    workstation(api, -7.6, 0.2, HALF_PI);
    workstation(api, -7.6, 3.4, HALF_PI);
    api.interact({ id: "pc", label: "bank PC", verb: "Use", x: -6.6, z: 1.8, radius: 1.9,
      data: { description: "A guest PC for online banking. Nothing open right now." } });
    // #13: a search result for internet banking is open on the guest PC.
    api.stage("pc-portal", { label: "🌐 Internet banking login", labelBg: "rgba(4, 120, 87, 0.95)" }, -7.6, 1.85, 1.8);
    api.place(RUG(0x065f46, 3, 6), 0, 1.5);
    api.place(PLANT, -9.2, -6.2);
    api.place(PLANT, 9.2, -6.2);
    api.place(PLANT, 9.2, 6.2);
  },
};

export const OFFICE = {
  id: "office",
  size: { w: 22, d: 16, h: 3.6 },
  floor: 0x94a3b8,
  wall: 0xe0e7ff,
  trim: 0x3730a3,
  objective: "Report to the SOC and find your desk.",
  build(api) {
    for (const z of [-2.2, 1.2]) {
      for (const x of [-7.8, -4.4, 4.4, 7.8]) workstation(api, x, z, 0);
    }
    for (const x of [-6, 0, 6]) api.place(WALL_SCREEN(4.6, 2.0, 0x0e7490), x, -7.78, 0, { y: 2.0 });
    api.interact({ id: "soc-screen", label: "SOC wall screen", verb: "Watch", x: 0, z: -6.2, radius: 2.2,
      data: { description: "Live alerts from the SIEM. Something is spiking on the mail gateway." } });
    // #17: the analyst console at the first SOC desk, with new events waiting.
    api.interact({ id: "console", label: "analyst console", verb: "Use", x: -4.4, z: -1.5, radius: 1.6,
      data: { description: "The SIEM console. The queue is quiet for now." } });
    api.stage("console-alert", { label: "🔔 SIEM: new events to triage", labelBg: "rgba(14, 116, 144, 0.95)" }, -4.4, 1.85, -2.2);
    // #18: red alarm lamps over the wall screens flash during the brute-force attack.
    api.stageCustom("soc-alarm", ({ THREE, makeLabel }) => {
      const group = new THREE.Group();
      const lamps = [-6, 0, 6].map((x) => {
        const lamp = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.22, 0.22), new THREE.MeshStandardMaterial({ color: 0x7f1d1d, emissive: 0xdc2626, emissiveIntensity: 0.2 }));
        lamp.position.set(x, 3.25, -7.62);
        group.add(lamp);
        return lamp;
      });
      const wash = new THREE.PointLight(0xff2020, 0, 14);
      wash.position.set(0, 3.0, -6.2);
      group.add(wash);
      const sign = makeLabel("🚨 1,000+ failed logins a minute", { bg: "rgba(185, 28, 28, 0.95)", height: 0.32 });
      sign.position.set(0, 2.75, -6.9);
      group.add(sign);
      return {
        object: group,
        animate: (t) => {
          const on = Math.sin(t * 9) > 0;
          for (const lamp of lamps) lamp.material.emissiveIntensity = on ? 1.6 : 0.15;
          wash.intensity = on ? 6 : 0;
        },
      };
    });
    api.place(SECURE_DOOR, -10.8, -4.5, HALF_PI);
    api.interact({ id: "secure-door", label: "secure door", verb: "Badge", x: -10.0, z: -4.5, radius: 1.6,
      data: { description: "Server room. Badge in — and never hold the door for someone without one." } });
    // #19: a delivery rider with a box waits by the door and follows you around.
    api.stageFollower("tailgater", { x: -8.6, z: -1.6, rotY: -HALF_PI, label: "📦 Delivery!" });
    workstation(api, 8.6, 5.6, Math.PI);
    api.interact({ id: "pc", label: "office PC", verb: "Use", x: 8.6, z: 4.6, radius: 1.8,
      data: { description: "Your workstation. Nothing urgent in the inbox." } });
    // #20: an incoming video call from "the CEO" rings on the office PC.
    api.stageCustom("pc-call", ({ THREE, makeLabel }) => {
      const group = new THREE.Group();
      const glow = new THREE.Mesh(new THREE.PlaneGeometry(0.62, 0.38), new THREE.MeshBasicMaterial({ color: 0x22c55e }));
      glow.position.set(0, 1.17, -0.06);
      glow.rotation.y = Math.PI;
      group.add(glow);
      const sign = makeLabel("📹 Incoming video call: CEO", { bg: "rgba(21, 128, 61, 0.95)", height: 0.3 });
      sign.position.set(0, 1.95, 0);
      group.add(sign);
      group.position.set(8.6, 0, 5.6);
      return { object: group, animate: (t) => glow.material.color.setHex(Math.sin(t * 6) > 0 ? 0x22c55e : 0x14532d) };
    });
    for (const z of [-7.0, -5.9]) api.place(SERVER_RACK, 10.3, z, -HALF_PI, { collide: [0.7, 2, 0.9] });
    api.place(PLANT, -10.2, 7.2);
    api.place(PLANT, 3.0, 7.2);
  },
};

export const HOSPITAL = {
  id: "hospital",
  size: { w: 22, d: 14, h: 3.6 },
  floor: 0xe2e8f0,
  wall: 0xf8fafc,
  trim: 0x0891b2,
  objective: "Check in at the records desk and walk the ward.",
  build(api) {
    api.place(COUNTER(5, 0x0891b2), -6.8, 3.6, 0, { collide: [5, 1.1, 0.8] });
    api.place(MONITOR, -6.8, 3.4, Math.PI, { y: 0.32 });
    api.place(PERSON, -6.8, 2.7, Math.PI);
    api.interact({ id: "records", label: "records desk", verb: "Use", x: -6.8, z: 4.6, radius: 1.8,
      data: { description: "Patient records. Who is allowed to see what, and why?" } });
    // #21: a colleague's request waits on the records screen.
    api.stage("records-request", { label: "📋 Record request waiting", labelBg: "rgba(190, 24, 93, 0.95)" }, -6.8, 2.05, 3.6);
    for (const x of [-7.5, -2.5, 2.5, 7.5]) {
      api.place(HOSPITAL_BED, x, -4.8, 0, { collide: [1, 1, 2] });
      api.place(INFUSION_PUMP, x + 0.95, -5.4);
      api.place(box([0.04, 2.2, 2.4], [0, 1.1, 0], 0x99f6e4), x - 2.4, -4.8);
    }
    api.interact({ id: "pump", label: "infusion pump", verb: "Inspect", x: 3.45, y: 1.1, z: -4.6, radius: 1.6,
      data: { description: "A networked infusion pump. Its admin page should never face the internet." } });
    api.place(WALL_SCREEN(2.6, 1.4, 0x0f766e), 10.78, -0.5, -HALF_PI, { y: 1.8 });
    api.interact({ id: "ward-screen", label: "ward screen", verb: "Read", x: 9.6, z: -0.5, radius: 1.9,
      data: { description: "Ward overview screen: bed status, alerts and the on-call rota." } });
    // #22: the bedside screens lock one after another, then the ward screen.
    api.stageCustom("ward-lockdown", ({ THREE, makeLabel }) => {
      const group = new THREE.Group();
      const screens = [-7.5, -2.5, 2.5, 7.5].map((x) => {
        const m = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.62), new THREE.MeshBasicMaterial({ color: 0x0f766e }));
        m.position.set(x, 2.1, -6.82);
        group.add(m);
        return m;
      });
      const ward = new THREE.Mesh(new THREE.PlaneGeometry(2.4, 1.25), new THREE.MeshBasicMaterial({ color: 0x0f766e }));
      ward.position.set(10.6, 1.8, -0.5);
      ward.rotation.y = -HALF_PI;
      group.add(ward);
      screens.push(ward);
      const sign = makeLabel("🔒 Screens locking…", { bg: "rgba(185, 28, 28, 0.95)", height: 0.32 });
      sign.position.set(9.9, 2.85, -0.5);
      sign.visible = false;
      group.add(sign);
      return {
        object: group,
        animate: (t) => {
          // One more screen turns red every 1.5 s; the last ones flicker.
          screens.forEach((m, i) => {
            const locked = t > 1 + i * 1.5;
            const flicker = locked && i >= screens.length - 2 && Math.sin(t * 14 + i) > 0.6;
            m.material.color.setHex(locked ? (flicker ? 0x450a0a : 0xdc2626) : 0x0f766e);
          });
          sign.visible = t > 1 + (screens.length - 1) * 1.5;
        },
      };
    });
    // #23: status labels on the pumps after the security notice (one staged group).
    api.stageCustom("pump-status", ({ THREE, makeLabel }) => {
      const group = new THREE.Group();
      [["⚠ Firmware out of date", -6.55], ["⚠ Factory password", -1.55], ["⚠ Firmware out of date", 3.45], ["✓ Patched last month", 8.45]].forEach(([text, x]) => {
        const sign = makeLabel(text, { bg: text.startsWith("✓") ? "rgba(21, 128, 61, 0.95)" : "rgba(217, 119, 6, 0.95)", height: 0.26 });
        sign.position.set(x, 1.6, -5.4);
        group.add(sign);
      });
      return { object: group };
    });
    api.place(PLANT, 10.2, 6.2);
  },
};

export const PLANT_LAYOUT = {
  id: "plant",
  size: { w: 30, d: 22, h: 8 },
  floor: 0x78716c,
  wall: 0xd6d3d1,
  trim: 0xca8a04,
  sky: 0x292524,
  objective: "Badge in, then tour the control room and the plant hall.",
  build(api) {
    api.place(BADGE_READER, 2.4, 8.4, -HALF_PI, { collide: [0.3, 1.4, 0.3] });
    api.interact({ id: "badge-reader", label: "gate badge reader", verb: "Badge", x: 1.6, z: 8.4, radius: 1.5,
      data: { description: "Gate badge reader. Tailgaters follow staff through right here." } });

    // Control room (left back): consoles facing wall screens, glass partition.
    for (const x of [-11, -6]) api.place(HMI_CONSOLE, x, -6.5, Math.PI, { collide: [2.4, 1.2, 0.9] });
    for (const x of [-11, -6]) api.place(WALL_SCREEN(4, 2.2, 0x0e7490), x, -10.78, 0, { y: 2.6 });
    api.solid(-8.5, 1.5, -2.8, 11, 3, 0.1, 0xbae6fd);
    api.interact({ id: "hmi", label: "control room HMI", verb: "Use", x: -8.5, z: -5.4, radius: 2.2,
      data: { description: "HMI screens for the turbines and valves. One setpoint changed overnight." } });

    // Plant hall (right): turbines, pipes and field gauges.
    for (const z of [-6, 1]) api.place(TURBINE, 8, z, 0, { collide: [6.4, 3.2, 3] });
    api.place(PIPE_RUN(26), 1.5, -10.2);
    api.place(PIPE_RUN(12), 8, 5.5, 0, { scale: 1 });
    for (const [x, z] of [[3.6, -6], [3.6, 1], [13.6, -2.5]]) api.place(GAUGE, x, z, -HALF_PI);
    api.interact({ id: "gauge", label: "field gauge", verb: "Read", x: 3.0, z: 1, radius: 1.7,
      data: { description: "The gauge reads normal — but does it match what the HMI shows?" } });
    api.place(box([0.12, 1.1, 10], [0, 0.55, 0], 0xfacc15), 3, -2.5); // yellow safety rail
    api.collider(3, 0.55, -2.5, 0.12, 1.1, 10);
  },
};
