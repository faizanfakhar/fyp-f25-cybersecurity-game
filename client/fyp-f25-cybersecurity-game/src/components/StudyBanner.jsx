// ============================================================
// StudyBanner.jsx — the awareness study on the dashboard and
// profile: "post-test ready", progress towards it, or (profile)
// a withdraw button. Renders nothing for non-participants.
// ============================================================

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ClipboardCheck } from "lucide-react";
import { fetchStudyStatus, withdrawFromStudy } from "../services/apiService";

export default function StudyBanner({ withWithdraw = false }) {
  const [status, setStatus] = useState(null);
  const [confirming, setConfirming] = useState(false);
  const navigate = useNavigate();

  useEffect(() => {
    let cancelled = false;
    fetchStudyStatus()
      .then((s) => !cancelled && setStatus(s))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  if (!status || status.consent !== "agreed") {
    if (status?.consent === "withdrawn" && withWithdraw) {
      return <p className="text-xs text-[#8B949E]">You withdrew from the awareness study. Your answers are left out of every result.</p>;
    }
    return null;
  }

  const withdraw = async () => {
    try {
      setStatus(await withdrawFromStudy());
    } catch {
      /* keep the button */
    }
    setConfirming(false);
  };

  const p = status.postStatus;
  return (
    <div className="flex flex-wrap items-center gap-4 rounded-xl border border-amber-400/30 bg-amber-400/5 p-4">
      <ClipboardCheck className="text-amber-300" size={22} aria-hidden />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold text-white">Awareness study</p>
        <p className="text-[#8B949E]">
          {status.next === "post" && "The second set of questions is ready: about 5 minutes."}
          {status.next === "play" &&
            `Keep playing: the second set of questions opens ${p.minutesLeft > 0 ? `in about ${p.minutesLeft} min` : "soon"}, after ${p.attacksNeeded} attacks (${Math.min(p.attacksSincePre, p.attacksNeeded)} done).`}
          {status.next === "done" && `Finished: ${status.pre.score}/15 before, ${status.post.score}/15 after. Thank you!`}
          {status.next === "pre" && "Answer the first set of questions before you play."}
        </p>
      </div>
      {["post", "pre"].includes(status.next) && (
        <button onClick={() => navigate("/study")} className="rounded-lg bg-amber-300 px-4 py-2 text-sm font-semibold text-slate-950 hover:bg-amber-200">
          Answer now
        </button>
      )}
      {withWithdraw &&
        status.next !== "done" &&
        (confirming ? (
          <span className="flex gap-2 text-xs">
            <button onClick={withdraw} className="rounded-md border border-red-400/50 px-2 py-1 text-red-300">
              Yes, withdraw
            </button>
            <button onClick={() => setConfirming(false)} className="px-2 py-1 text-[#8B949E]">
              Cancel
            </button>
          </span>
        ) : (
          <button onClick={() => setConfirming(true)} className="text-xs text-[#8B949E] underline hover:text-white">
            Withdraw from the study
          </button>
        ))}
    </div>
  );
}
