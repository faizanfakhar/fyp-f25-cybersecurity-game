// ============================================================
// src/game/MissionRunner.jsx
//
// One component runs every mission. The server supplies the
// briefing, items and options; `mission.kind` picks the viewer.
// Flow: briefing -> items (answer, feedback) -> result.
// ============================================================

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import {
  AlertTriangle, ChevronLeft, CheckCircle, Loader2, Lock, RotateCcw,
  Shield, Trophy, XCircle, Zap,
} from "lucide-react";
import {
  completeMissionAttempt,
  fetchMission,
  startMissionAttempt,
  submitMissionResponse,
} from "../services/apiService";
import AIChatWidget from "../components/AIChatWidget";
import { VIEWERS, describeItem } from "./viewers";
import WorldStage, { webglSupported } from "./legacy-stage/WorldStage";

const FAST_SECONDS = 8; // keep in step with FAST_MS in server/services/scoring.js

const TONE = {
  danger: "bg-red-500/10 border-red-500/40 text-red-300 hover:bg-red-500/20",
  safe: "bg-green-500/10 border-green-500/40 text-green-300 hover:bg-green-500/20",
};

const Screen = ({ children, world = false }) => (
  <div className={`min-h-screen ${world ? "relative z-10 bg-black/30" : "bg-[#0D1117]"} flex items-center justify-center p-4`}>{children}</div>
);

// ─── Pieces ──────────────────────────────────────────────────
function ProgressBar({ index, total, score }) {
  return (
    <div className="flex items-center gap-4">
      <div className="flex-1 h-2 bg-[#30363D] rounded-full overflow-hidden" role="progressbar"
        aria-valuenow={index} aria-valuemin={0} aria-valuemax={total}>
        <div className="h-full bg-cyan-500 transition-all duration-300" style={{ width: `${(index / total) * 100}%` }} />
      </div>
      <span className="text-[#8B949E] text-xs whitespace-nowrap">{Math.min(index + 1, total)} / {total}</span>
      <span className="text-cyan-400 text-sm font-bold whitespace-nowrap">{score} pts</span>
    </div>
  );
}

function Feedback({ feedback, options, isLast, onNext }) {
  const { correct, pointsEarned, bonus, correctOptionId, clues, explanation } = feedback;
  const answer = options.find((option) => option.id === correctOptionId)?.label || correctOptionId;
  return (
    <div className={`rounded-xl border p-5 ${correct ? "bg-green-500/5 border-green-500/30" : "bg-red-500/5 border-red-500/30"}`}
      role="status">
      <div className="flex items-center gap-3 mb-3">
        {correct ? <CheckCircle className="text-green-400" size={28} /> : <XCircle className="text-red-400" size={28} />}
        <div>
          <p className="text-white font-bold">{correct ? "Correct!" : "Not quite"}</p>
          <p className={`text-sm ${correct ? "text-green-400" : "text-red-400"}`}>
            {correct ? `+${pointsEarned} points` : `The right call was: ${answer}`}
            {correct && bonus > 0 && (
              <span className="ml-2 inline-flex items-center gap-1 text-yellow-400"><Zap size={13} /> speed +{bonus}</span>
            )}
          </p>
        </div>
      </div>
      {explanation && <p className="text-[#C9D1D9] text-sm mb-3">{explanation}</p>}
      {clues.length > 0 && (
        <ul className="space-y-1.5 mb-4">
          {clues.map((clue) => (
            <li key={clue} className="text-[#E6EDF3] text-sm flex gap-2">
              <span className="text-red-400">•</span>{clue}
            </li>
          ))}
        </ul>
      )}
      <button onClick={onNext}
        className="bg-cyan-500 hover:bg-cyan-400 text-black font-semibold px-5 py-2.5 rounded-lg text-sm transition-colors">
        {isLast ? "Finish mission →" : "Next →"}
      </button>
    </div>
  );
}

function Result({ mission, result, onRetry, onBack, onNext }) {
  const { passed, percentage, score, maxScore, bonusPoints, pointsEarned, correctCount, totalItems, passPercent, leveledUp, level } = result;
  return (
    <Screen>
      <div className="bg-[#161B22] border border-[#30363D] rounded-2xl max-w-md w-full p-8 text-center">
        <div className="text-6xl mb-3">{passed ? (percentage === 100 ? "🏆" : "✅") : "📚"}</div>
        <h1 className="text-2xl font-bold text-white mb-1">{passed ? "Mission passed!" : "Not passed yet"}</h1>
        <p className="text-[#8B949E] mb-6">{mission.title}</p>

        <div className="bg-[#0D1117] rounded-xl p-4 mb-4">
          <p className="text-4xl font-bold text-cyan-400">{score}</p>
          <p className="text-[#8B949E] text-xs mt-1">of {maxScore} possible points</p>
        </div>

        <div className="grid grid-cols-3 gap-3 mb-4">
          <div className="bg-[#0D1117] rounded-lg p-3">
            <p className="text-lg font-bold text-white">{percentage}%</p>
            <p className="text-[#8B949E] text-xs">Accuracy</p>
          </div>
          <div className="bg-[#0D1117] rounded-lg p-3">
            <p className="text-lg font-bold text-white">{correctCount}/{totalItems}</p>
            <p className="text-[#8B949E] text-xs">Correct</p>
          </div>
          <div className="bg-[#0D1117] rounded-lg p-3">
            <p className="text-lg font-bold text-yellow-400">+{bonusPoints}</p>
            <p className="text-[#8B949E] text-xs">Speed bonus</p>
          </div>
        </div>

        {!passed && (
          <p className="text-yellow-400 text-sm mb-4">You need {passPercent}% accuracy to pass. Review the clues and try again.</p>
        )}
        <p className={`text-sm mb-4 ${pointsEarned > 0 ? "text-green-400" : "text-[#8B949E]"}`}>
          {pointsEarned > 0 ? `+${pointsEarned} points added to your profile` : "No new points — beat your best score to earn more."}
        </p>
        {leveledUp && (
          <p className="flex items-center justify-center gap-2 text-yellow-400 font-semibold text-sm mb-4">
            <Trophy size={16} /> Level up! You are now level {level}
          </p>
        )}

        {result.newBadges?.length > 0 && (
          <div className="mb-4 space-y-2" aria-label="New badges">
            {result.newBadges.map((badge) => (
              <div key={badge.id} className="flex items-center gap-3 bg-yellow-500/10 border border-yellow-500/30 rounded-xl px-4 py-3 text-left">
                <span className="text-2xl">{badge.icon}</span>
                <div>
                  <p className="text-yellow-300 text-sm font-semibold">Badge unlocked: {badge.title}</p>
                  <p className="text-[#8B949E] text-xs">{badge.description}</p>
                </div>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-col gap-2">
          {result.unlockedMissionId && (
            <button onClick={() => onNext(result.unlockedMissionId)}
              className="bg-cyan-500 hover:bg-cyan-400 text-black font-semibold py-2.5 rounded-lg text-sm">
              Next mission unlocked →
            </button>
          )}
          <button onClick={onRetry}
            className="border border-[#30363D] text-[#E6EDF3] hover:border-cyan-500/50 py-2.5 rounded-lg text-sm flex items-center justify-center gap-2">
            <RotateCcw size={14} /> Play again
          </button>
          <button onClick={onBack} className="text-[#8B949E] hover:text-white py-2 text-sm">Back to missions</button>
        </div>
      </div>
    </Screen>
  );
}

// ─── Runner ──────────────────────────────────────────────────
export default function MissionRunner({ world: worldRequested = false }) {
  const { missionId } = useParams();
  const navigate = useNavigate();
  // 3D needs WebGL; fall back to the 2D screens if it is missing.
  const world = worldRequested && webglSupported();
  const base = world ? "/world" : "/mission";
  const [phase, setPhase] = useState("loading"); // loading | error | briefing | playing | submitting | result
  const [error, setError] = useState({ message: "", locked: false });
  const [mission, setMission] = useState(null);
  const [bestScore, setBestScore] = useState(null);
  const [attemptId, setAttemptId] = useState(null);
  const [feedbacks, setFeedbacks] = useState({}); // itemId -> server feedback
  const [score, setScore] = useState(0);
  const [index, setIndex] = useState(0);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState("");
  const [result, setResult] = useState(null);
  const [seconds, setSeconds] = useState(0);
  const shownAt = useRef(Date.now());

  const loadMission = useCallback(async () => {
    setPhase("loading");
    try {
      const data = await fetchMission(missionId);
      setMission(data.mission);
      setBestScore(data.bestScore);
      setFeedbacks({});
      setScore(0);
      setIndex(0);
      setResult(null);
      setAttemptId(null);
      setPhase("briefing");
    } catch (err) {
      const locked = /unlock/i.test(err.message);
      setError({ message: err.message, locked });
      setPhase("error");
    }
  }, [missionId]);

  useEffect(() => {
    loadMission();
  }, [loadMission]);

  const item = mission?.items[index];
  const feedback = item ? feedbacks[item.id] : null;
  const Viewer = mission ? VIEWERS[mission.kind] : null;

  // Per-item stopwatch, used to show the speed-bonus window. The server
  // measures real time itself; this is display-only.
  useEffect(() => {
    if (phase !== "playing" || feedback) return undefined;
    shownAt.current = Date.now();
    setSeconds(0);
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - shownAt.current) / 1000)), 500);
    return () => clearInterval(timer);
  }, [phase, index, feedback]);

  const begin = async () => {
    setBusy(true);
    setActionError("");
    try {
      const started = await startMissionAttempt(mission.id);
      const answered = Object.fromEntries(started.answered.map((entry) => [entry.itemId, entry]));
      const firstOpen = mission.items.findIndex((entry) => !answered[entry.id]);
      setAttemptId(started.attemptId);
      setFeedbacks(answered);
      setScore(started.score);
      setIndex(firstOpen === -1 ? mission.items.length - 1 : firstOpen);
      setPhase("playing");
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const answer = async (optionId) => {
    if (busy || feedback) return;
    setBusy(true);
    setActionError("");
    try {
      const res = await submitMissionResponse(attemptId, item.id, optionId, Date.now() - shownAt.current);
      setFeedbacks((prev) => ({ ...prev, [item.id]: res }));
      setScore(res.score);
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const finish = async () => {
    setBusy(true);
    setActionError("");
    try {
      setResult(await completeMissionAttempt(attemptId));
      setPhase("result");
    } catch (err) {
      setActionError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const next = () => {
    if (index + 1 >= mission.items.length) finish();
    else setIndex(index + 1);
  };

  const chatContext = useMemo(
    () => ({
      module: mission?.module || "general",
      missionTitle: mission?.title || "",
      stage: feedback ? "Reviewing the explanation" : "Examining an item",
      scenarioText: item ? describeItem(mission.kind, item.view) : "",
      answerLabels: mission?.options.map((option) => option.id) || [],
    }),
    [mission, item, feedback]
  );

  // ─── Screens ───────────────────────────────────────────────
  if (phase === "loading") {
    return <Screen><Loader2 className="text-cyan-400 animate-spin" size={32} aria-label="Loading mission" /></Screen>;
  }

  if (phase === "error") {
    return (
      <Screen>
        <div className="bg-[#161B22] border border-[#30363D] rounded-2xl max-w-md w-full p-8 text-center">
          {error.locked ? <Lock className="text-yellow-400 mx-auto mb-3" size={40} /> : <AlertTriangle className="text-red-400 mx-auto mb-3" size={40} />}
          <h1 className="text-white text-xl font-bold mb-2">{error.locked ? "Mission locked" : "Could not load mission"}</h1>
          <p className="text-[#8B949E] text-sm mb-6">{error.message}</p>
          <div className="flex gap-2 justify-center">
            {!error.locked && (
              <button onClick={loadMission} className="border border-[#30363D] text-white px-4 py-2 rounded-lg text-sm">Retry</button>
            )}
            <button onClick={() => navigate("/missions")} className="bg-cyan-500 text-black font-semibold px-4 py-2 rounded-lg text-sm">
              Back to missions
            </button>
          </div>
        </div>
      </Screen>
    );
  }

  if (phase === "result" && result) {
    return (
      <Result
        mission={mission}
        result={result}
        onRetry={loadMission}
        onBack={() => navigate("/missions")}
        onNext={(id) => navigate(`${base}/${id}`)}
      />
    );
  }

  if (phase === "briefing") {
    const { briefing } = mission;
    return (
      <>
        {world && <WorldStage module={mission.module} kind={mission.kind} phase="briefing" />}
      <Screen world={world}>
        <div className="bg-[#161B22] border border-[#30363D] rounded-2xl max-w-xl w-full p-8">
          <button onClick={() => navigate("/missions")} className="flex items-center gap-1 text-[#8B949E] hover:text-white text-sm mb-6">
            <ChevronLeft size={16} /> Missions
          </button>
          <div className="flex items-center gap-3 mb-1">
            <span className="text-3xl">{mission.icon}</span>
            <div>
              <p className="text-cyan-400 text-xs font-semibold uppercase tracking-wider">{mission.module} · {mission.difficulty}</p>
              <h1 className="text-white text-2xl font-bold">{briefing.headline}</h1>
            </div>
          </div>
          <p className="text-[#C9D1D9] text-sm leading-relaxed my-5">{briefing.story}</p>

          <h2 className="text-white text-sm font-semibold mb-2">Your objectives</h2>
          <ul className="space-y-1.5 mb-5">
            {briefing.objectives.map((objective) => (
              <li key={objective} className="text-[#C9D1D9] text-sm flex gap-2"><Shield size={14} className="text-cyan-400 mt-0.5 flex-shrink-0" />{objective}</li>
            ))}
          </ul>
          {briefing.tips?.length > 0 && (
            <div className="bg-cyan-500/5 border border-cyan-500/20 rounded-lg p-3 mb-5">
              {briefing.tips.map((tip) => <p key={tip} className="text-cyan-200 text-xs leading-relaxed">💡 {tip}</p>)}
            </div>
          )}

          <div className="grid grid-cols-3 gap-3 text-center mb-6">
            {[
              [mission.totalItems, "Scenarios"],
              [`${mission.passPercent}%`, "To pass"],
              [bestScore ?? "—", "Best score"],
            ].map(([value, label]) => (
              <div key={label} className="bg-[#0D1117] rounded-lg p-3">
                <p className="text-white font-bold">{value}</p>
                <p className="text-[#8B949E] text-xs">{label}</p>
              </div>
            ))}
          </div>

          {actionError && <p className="text-red-400 text-sm mb-3" role="alert">{actionError}</p>}
          <button onClick={begin} disabled={busy}
            className="w-full bg-cyan-500 hover:bg-cyan-400 disabled:opacity-60 text-black font-semibold py-3 rounded-lg transition-colors flex items-center justify-center gap-2">
            {busy && <Loader2 className="animate-spin" size={16} />} Begin mission
          </button>
        </div>
      </Screen>
      </>
    );
  }

  // playing | submitting
  const isLast = index + 1 >= mission.items.length;
  const bonusLive = mission.speedBonusMax > 0 && !feedback && seconds < FAST_SECONDS;
  return (
    <div className={`min-h-screen ${world ? "" : "bg-[#0D1117]"}`}>
      {world && (
        <WorldStage module={mission.module} kind={mission.kind} phase="playing" itemIndex={index}
          outcome={feedback ? (feedback.correct ? "correct" : "wrong") : null} />
      )}
      <header className="sticky top-0 z-30 bg-[#161B22]/95 border-b border-[#30363D] px-4 py-3">
        <div className={`${world ? "" : "max-w-3xl mx-auto"} flex items-center gap-4`}>
          <button onClick={() => navigate("/missions")} aria-label="Leave mission" className="text-[#8B949E] hover:text-white">
            <ChevronLeft size={20} />
          </button>
          <div className="flex-1 min-w-0">
            <p className="text-white text-sm font-semibold truncate">{mission.title}</p>
            <ProgressBar index={index} total={mission.items.length} score={score} />
          </div>
          {world && (
            <button onClick={() => navigate(`/mission/${mission.id}`)}
              className="text-xs text-[#8B949E] hover:text-white border border-[#30363D] rounded-md px-2 py-1">
              2D mode
            </button>
          )}
        </div>
      </header>

      <main className={`relative z-10 p-4 space-y-4 ${world ? "md:ml-auto md:max-w-xl md:bg-[#0D1117]/80 md:backdrop-blur-sm md:min-h-[calc(100vh-64px)]" : "max-w-3xl mx-auto"}`}>
        <div className="flex items-center justify-between">
          <p className="text-[#8B949E] text-sm">{mission.prompt}</p>
          {mission.speedBonusMax > 0 && !feedback && (
            <span className={`text-xs flex items-center gap-1 ${bonusLive ? "text-yellow-400" : "text-[#8B949E]"}`}>
              <Zap size={13} /> {bonusLive ? "Speed bonus active" : `${seconds}s`}
            </span>
          )}
        </div>

        {mission.guided && !feedback && mission.briefing.tips?.length > 0 && (
          <p className="text-cyan-200 text-xs bg-cyan-500/5 border border-cyan-500/20 rounded-lg px-3 py-2">
            💡 {mission.briefing.tips[index % mission.briefing.tips.length]}
          </p>
        )}

        {Viewer && <Viewer key={item.id} view={item.view} />}

        {actionError && <p className="text-red-400 text-sm" role="alert">{actionError}</p>}

        {feedback ? (
          <Feedback feedback={feedback} options={mission.options} isLast={isLast} onNext={next} />
        ) : (
          <div className="grid grid-cols-2 gap-3">
            {mission.options.map((option) => (
              <button key={option.id} disabled={busy} onClick={() => answer(option.id)}
                className={`min-h-12 px-4 py-3 rounded-xl border font-semibold text-sm transition-colors disabled:opacity-50 ${TONE[option.tone] || TONE.safe}`}>
                {option.label}
              </button>
            ))}
          </div>
        )}
        {busy && phase === "playing" && feedback && <Loader2 className="animate-spin text-cyan-400" size={20} />}
      </main>

      <AIChatWidget context={chatContext} />
    </div>
  );
}
