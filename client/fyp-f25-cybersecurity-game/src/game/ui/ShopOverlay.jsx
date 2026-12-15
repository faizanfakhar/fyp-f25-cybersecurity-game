// ============================================================
// ShopOverlay.jsx — the upgrades shop at SecureBank's counter
// (GAME_PLAN §4). Opened by using the upgrades kiosk. Prices,
// balance and ownership come from the server, which also does the
// buying; this only shows the catalogue and sends the upgrade id.
// ============================================================

import { useCallback, useEffect, useState } from "react";
import EventBus from "../engine/EventBus";
import { EVENTS } from "../engine/events";
import { fetchShop, buyUpgrade } from "../../services/apiService";
import { usePlayerStore } from "../store/playerStore";
import { usePhoneStore } from "../store/phoneStore";
import { useSessionStore, SESSION_STATUS } from "../store/sessionStore";
import { useWorldStore } from "../store/worldStore";
import { meterView, effectLine } from "../systems/scenarioRuntime";

const rupees = (n) => `Rs ${Math.round(n).toLocaleString("en-PK")}`;

export default function ShopOverlay() {
  const [open, setOpen] = useState(false);
  const [shop, setShop] = useState(null);
  const [busy, setBusy] = useState(null);
  const [error, setError] = useState(null);

  const close = useCallback(() => {
    setOpen(false);
    useSessionStore.getState().setStatus(SESSION_STATUS.PAUSED);
    EventBus.emit(EVENTS.ENCOUNTER_UI_CLOSED); // inside the click: the scene may re-lock
  }, []);

  useEffect(
    () =>
      EventBus.on(EVENTS.SHOP_OPEN, () => {
        usePhoneStore.getState().setOpen(false);
        useSessionStore.getState().setStatus(SESSION_STATUS.ENCOUNTER);
        EventBus.emit(EVENTS.ENCOUNTER_UI_OPENED);
        setOpen(true);
        setError(null);
        fetchShop()
          .then(setShop)
          .catch((err) => setError(err.message));
      }),
    []
  );

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.code === "Escape" && close();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, close]);

  if (!open) return null;

  const buy = async (item) => {
    setBusy(item.id);
    setError(null);
    try {
      const out = await buyUpgrade(item.id);
      setShop(out);
      usePlayerStore.getState().setMeters(meterView(out.meters));
      useWorldStore.getState().showToast(`${item.icon} ${item.name} installed`);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="pointer-events-auto absolute inset-0 flex items-center justify-center bg-slate-950/60 p-4">
      <div role="dialog" aria-label="Upgrades shop" className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-700 bg-slate-900 p-5 text-slate-100 shadow-2xl">
        <header className="flex items-start justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-400">SecureBank</p>
            <h2 className="text-lg font-bold">Upgrades shop</h2>
            <p className="mt-1 text-sm text-slate-300">Upgrades protect you in the attacks they name. The debrief tells you when one helped.</p>
          </div>
          <div className="rounded-xl bg-slate-800 px-3 py-2 text-right">
            <div className="text-[11px] text-slate-400">Bank Balance</div>
            <div className="whitespace-nowrap font-semibold tabular-nums text-emerald-300">{shop ? rupees(shop.money) : "…"}</div>
          </div>
        </header>

        {shop && !shop.open && <p className="mt-4 rounded-lg bg-amber-500/10 p-3 text-sm text-amber-200">The shop opens once SecureBank is unlocked.</p>}

        <ul className="mt-4 grid gap-3 sm:grid-cols-2">
          {(shop?.items ?? []).map((item) => (
            <li key={item.id} className={`flex flex-col rounded-xl p-4 ring-1 ${item.owned ? "bg-emerald-500/10 ring-emerald-600/50" : "bg-slate-800 ring-slate-700"}`}>
              <div className="flex items-center justify-between">
                <span className="font-semibold">
                  <span aria-hidden>{item.icon}</span> {item.name}
                </span>
                <span className="text-sm tabular-nums text-slate-300">{rupees(item.price)}</span>
              </div>
              <p className="mt-1.5 text-xs leading-relaxed text-slate-300">{item.blurb}</p>
              {item.effects.length > 0 && (
                <ul className="mt-2 space-y-0.5 text-[11px] text-sky-300">
                  {item.effects.map((e) => (
                    <li key={e.scenarioId}>🛡️ {effectLine(e)}</li>
                  ))}
                </ul>
              )}
              <div className="mt-auto pt-3">
                {item.owned ? (
                  <p className="text-center text-sm font-semibold text-emerald-300">✓ Installed</p>
                ) : (
                  <button
                    type="button"
                    disabled={!shop.open || !item.affordable || busy !== null}
                    onClick={() => buy(item)}
                    className="w-full rounded-lg bg-emerald-500 py-2 text-sm font-semibold text-slate-950 hover:bg-emerald-400 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {busy === item.id ? "Buying…" : item.affordable ? "Buy" : "Not enough money"}
                  </button>
                )}
              </div>
            </li>
          ))}
        </ul>

        {error && <p className="mt-3 text-sm text-red-400" role="alert">{error}</p>}
        <button type="button" onClick={close} className="mt-4 w-full rounded-lg bg-slate-800 py-2.5 text-sm font-semibold hover:bg-slate-700">
          Close (Esc)
        </button>
      </div>
    </div>
  );
}
