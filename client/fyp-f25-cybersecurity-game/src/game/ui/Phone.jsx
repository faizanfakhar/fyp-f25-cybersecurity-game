// ============================================================
// Phone.jsx — the in-game phone (GAME_PLAN §5). App grid with
// unread badges; Messages, Calls and Mail list notifications; the
// Authenticator shows sign-in pushes with Approve / Deny (#14); Map
// and Wi-Fi from Phase 2/4; Cyber Buddy (AI chat) from Phase 8.
// Closing (P, Esc or the button) re-locks the pointer.
// ============================================================

import { useEffect, useState } from "react";
import EventBus from "../engine/EventBus";
import { EVENTS } from "../engine/events";
import { usePhoneStore, PHONE_APPS, unreadCount } from "../store/phoneStore";
import { useWorldStore } from "../store/worldStore";
import { usePlayerStore } from "../store/playerStore";
import { useEncounterStore } from "../store/encounterStore";
import BuddyApp from "./BuddyApp";

const close = () => EventBus.emit(EVENTS.PHONE_TOGGLE);

/** Open / Answer on an attack that is still armed; starts the encounter. */
function EncounterAction({ n, label }) {
  const armedId = useEncounterStore((s) => s.armed?.id);
  if (!n.encounterId || n.handled || n.encounterId !== armedId) return null;
  return (
    <button
      onClick={() => EventBus.emit(EVENTS.ENCOUNTER_BEGIN_REQUEST, { id: n.encounterId })}
      className="mt-2 rounded-lg bg-sky-500 px-3 py-1.5 text-xs font-semibold text-slate-950 hover:bg-sky-400"
    >
      {label}
    </button>
  );
}

function Feed({ app, empty, action }) {
  const all = usePhoneStore((s) => s.notifications);
  const notifications = all.filter((n) => n.app === app);
  if (!notifications.length) return <Empty text={empty} />;
  return (
    <ul className="space-y-2">
      {notifications.map((n) => (
        <li key={n.id} className="rounded-xl bg-slate-800 p-3">
          <div className="text-xs font-semibold text-sky-300">{n.from}</div>
          <p className="mt-1 text-sm leading-snug text-slate-100">{n.text}</p>
          <EncounterAction n={n} label={action} />
        </li>
      ))}
    </ul>
  );
}

const MAP_ORDER = [
  ["home", "Home"],
  ["street", "The Street"],
  ["mail", "Mail Centre"],
  ["bank", "SecureBank"],
  ["office", "Nexus Corp"],
  ["hospital", "City Hospital"],
  ["plant", "Power Plant"],
];

function MapApp() {
  const unlocked = useWorldStore((s) => s.unlocked);
  const here = usePlayerStore((s) => s.location);
  return (
    <ol className="space-y-1.5">
      {MAP_ORDER.map(([id, name], i) => {
        const open = unlocked.includes(id);
        return (
          <li key={id} className="flex items-center justify-between rounded-lg bg-slate-800 px-3 py-2 text-sm">
            <span className={open ? "text-slate-100" : "text-slate-500"}>
              {i + 1}. {name}
            </span>
            <span className="text-xs">{id === here ? "📍 You" : open ? "Open" : "🔒"}</span>
          </li>
        );
      })}
    </ol>
  );
}

/**
 * Wi-Fi settings: the networks nearby. While an attack that stages a
 * network list (#7 evil twin) is armed, it shows those networks and
 * tapping one starts the encounter.
 */
function WifiApp() {
  const armed = useEncounterStore((s) => s.armed);
  const networks = armed?.staging?.networks;
  if (!networks?.length) {
    return (
      <ul className="space-y-2">
        <li className="flex items-center justify-between rounded-lg bg-slate-800 px-3 py-2 text-sm">
          <span>📱 Mobile data</span>
          <span className="text-xs text-emerald-300">Connected</span>
        </li>
        <Empty text="No Wi-Fi networks in range." />
      </ul>
    );
  }
  const join = () => EventBus.emit(EVENTS.ENCOUNTER_BEGIN_REQUEST, { id: armed.id });
  return (
    <ul className="space-y-2">
      <li className="text-xs text-slate-400">Networks nearby: tap one to connect</li>
      {networks.map((n) => (
        <li key={n.ssid}>
          <button onClick={join} className="flex w-full items-center justify-between rounded-lg bg-slate-800 px-3 py-2 text-left text-sm hover:bg-slate-700">
            <span>
              {n.secure ? "🔒" : "📶"} {n.ssid}
            </span>
            <span className="text-xs text-slate-400">{n.secure ? "Password" : "Open"}</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

/**
 * Authenticator: sign-in pushes. While a push attack is live the
 * request count keeps climbing (MFA fatigue). Approve answers the
 * attack at once; Deny opens it with "Deny" ticked so the player can
 * add what else they would do.
 */
function PushCount({ start }) {
  const [n, setN] = useState(start);
  useEffect(() => {
    const id = setInterval(() => setN((x) => x + 1), 2500);
    return () => clearInterval(id);
  }, []);
  return <span className="tabular-nums">{n}</span>;
}

function AuthenticatorApp() {
  const all = usePhoneStore((s) => s.notifications);
  const armedId = useEncounterStore((s) => s.armed?.id);
  const pushes = all.filter((n) => n.app === "authenticator");
  if (!pushes.length) return <Empty text="No sign-in requests. Approve only the sign-ins you started yourself." />;
  const answer = (n, approve) =>
    EventBus.emit(EVENTS.ENCOUNTER_BEGIN_REQUEST, { id: n.encounterId, preset: [approve ? "approve" : "deny"], submit: approve });
  return (
    <ul className="space-y-3">
      {pushes.map((n) => {
        const live = n.encounterId && !n.handled && n.encounterId === armedId;
        return (
          <li key={n.id} className={`rounded-2xl p-4 ${live ? "bg-slate-800 ring-2 ring-amber-400/70" : "bg-slate-800/60"}`}>
            <div className="text-xs font-semibold uppercase tracking-wide text-amber-300">
              {live ? (
                <>
                  Sign-in requests: <PushCount start={3} />
                </>
              ) : (
                "Sign-in request"
              )}
            </div>
            <div className="mt-1 text-sm font-semibold">{n.from}</div>
            <p className="mt-1 text-sm text-slate-200">{n.text}</p>
            {live ? (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <button onClick={() => answer(n, false)} className="rounded-lg bg-slate-700 py-2 text-sm font-semibold hover:bg-slate-600">
                  Deny
                </button>
                <button onClick={() => answer(n, true)} className="rounded-lg bg-emerald-500 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400">
                  Approve
                </button>
              </div>
            ) : (
              <p className="mt-2 text-xs text-slate-500">Answered</p>
            )}
          </li>
        );
      })}
    </ul>
  );
}

function Empty({ text }) {
  return <p className="mt-8 text-center text-sm text-slate-400">{text}</p>;
}

const APP_BODY = {
  messages: <Feed app="messages" empty="No messages yet." action="Open message" />,
  calls: <Feed app="calls" empty="No recent calls." action="📞 Answer" />,
  authenticator: <AuthenticatorApp />,
  mail: <Feed app="mail" empty="Inbox empty." action="Open email" />,
  map: <MapApp />,
  wifi: <WifiApp />,
  buddy: <BuddyApp />,
};

/** App icon tiles: a gradient per app, like a real home screen. */
const APP_TINT = {
  messages: "from-emerald-500 to-green-700",
  calls: "from-lime-500 to-emerald-700",
  authenticator: "from-amber-400 to-orange-600",
  mail: "from-sky-400 to-blue-700",
  map: "from-teal-400 to-cyan-700",
  wifi: "from-indigo-400 to-violet-700",
  buddy: "from-fuchsia-500 to-purple-700",
};

export default function Phone() {
  const open = usePhoneStore((s) => s.open);
  const app = usePhoneStore((s) => s.app);
  const notifications = usePhoneStore((s) => s.notifications);
  const { openApp, closeApp } = usePhoneStore.getState();

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.code === "Escape") {
        e.preventDefault();
        if (usePhoneStore.getState().app) closeApp();
        else close();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, closeApp]);

  if (!open) return null;
  const current = PHONE_APPS.find((a) => a.id === app);

  return (
    <div className="pointer-events-auto absolute inset-0 flex items-end justify-end bg-slate-950/30 p-4 sm:items-center sm:pr-10">
      <div
        role="dialog"
        aria-label="Phone"
        className="relative flex h-[min(86vh,620px)] w-[min(92vw,320px)] flex-col overflow-hidden rounded-[2.4rem] border-[6px] border-slate-950 bg-gradient-to-br from-slate-900 via-[#101a2e] to-[#0b2530] text-slate-100 shadow-[0_25px_60px_rgba(0,0,0,0.55)] ring-1 ring-slate-500/60"
      >
        <div className="relative flex items-center justify-between px-6 pb-2 pt-3 text-[11px] font-semibold text-slate-200">
          <span className="tabular-nums">{new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</span>
          <span aria-hidden className="absolute left-1/2 top-2 h-5 w-20 -translate-x-1/2 rounded-full bg-black" />
          <span aria-hidden className="flex items-center gap-1.5 text-slate-300">
            <span className="tracking-tighter">▂▄▆</span>
            <span>CityNet 4G</span>
            <span className="inline-flex h-2.5 w-5 items-center rounded-[3px] border border-slate-300 p-px">
              <span className="h-full w-3/4 rounded-[1px] bg-emerald-400" />
            </span>
          </span>
        </div>

        {current ? (
          <>
            <div className="flex items-center gap-2 border-b border-slate-800 px-4 pb-3">
              <button onClick={closeApp} className="rounded-md px-2 py-1 text-sky-300 hover:bg-slate-800" aria-label="Back">
                ‹
              </button>
              <span className="font-semibold">
                {current.icon} {current.name}
              </span>
            </div>
            <div className={`flex-1 p-4 ${current.id === "buddy" ? "min-h-0" : "overflow-y-auto"}`}>{APP_BODY[current.id]}</div>
          </>
        ) : (
          // Phones in landscape (360–412 px tall): 4 columns of smaller icons.
          <div className="grid min-h-0 flex-1 grid-cols-3 content-start gap-4 overflow-y-auto p-5 [@media(max-height:480px)]:grid-cols-4 [@media(max-height:480px)]:gap-2 [@media(max-height:480px)]:p-3">
            {PHONE_APPS.map((a) => {
              const n = unreadCount(notifications, a.id);
              return (
                <button key={a.id} onClick={() => openApp(a.id)} className="group flex flex-col items-center gap-1.5">
                  <span className={`relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br ${APP_TINT[a.id] ?? "from-slate-600 to-slate-800"} text-2xl shadow-lg ring-1 ring-white/15 transition group-hover:scale-105 group-hover:brightness-110 [@media(max-height:480px)]:h-12 [@media(max-height:480px)]:w-12 [@media(max-height:480px)]:text-xl`}>
                    {a.icon}
                    {n > 0 && (
                      <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[11px] font-bold">
                        {n}
                      </span>
                    )}
                  </span>
                  <span className="text-[11px] text-slate-300">{a.name}</span>
                </button>
              );
            })}
          </div>
        )}

        <button onClick={close} className="mx-auto mb-3 mt-1 h-1.5 w-28 rounded-full bg-slate-600 hover:bg-slate-400" aria-label="Close phone (P)" />
      </div>
    </div>
  );
}
