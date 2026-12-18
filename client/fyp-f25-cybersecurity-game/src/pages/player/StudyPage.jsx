// ============================================================
// StudyPage.jsx — /study: the awareness study (Phase 10).
//   consent  → pre-test (15 questions, before the first attack)
//   play for 30 minutes (3+ attacks) → post-test → your results
// Questions come shuffled from the server without answers and are
// scored there. One question per screen, fully keyboard operable.
// Never shown inside the game.
// ============================================================

import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  fetchStudyStatus,
  sendStudyConsent,
  fetchStudyQuiz,
  submitStudyQuiz,
  isApiUnreachable,
} from "../../services/apiService";
import { LoadingScreen } from "../../components/LoadingScreen";
import ServiceError from "../../components/ServiceError";
import { isNativeApp, postToNative } from "../../services/nativeBridge";

const shell = "flex min-h-screen items-center justify-center bg-[#0D1117] p-4 text-slate-200";
const card = "w-[min(94vw,640px)] rounded-2xl border border-[#30363D] bg-[#161B22] p-6";
const primary = "rounded-lg bg-sky-500 px-5 py-2.5 font-semibold text-slate-950 hover:bg-sky-400 disabled:opacity-50";
const secondary = "rounded-lg border border-[#30363D] px-5 py-2.5 text-slate-300 hover:text-white disabled:opacity-40";

function Consent({ onAnswer, busy }) {
  return (
    <section className={card} aria-labelledby="consent-title">
      <p className="text-xs font-semibold uppercase tracking-widest text-sky-300">Before you play</p>
      <h1 id="consent-title" className="mt-1 text-xl font-bold text-white">
        Help us measure what CyberCity teaches
      </h1>
      <div className="mt-4 space-y-2 text-sm leading-relaxed text-slate-300">
        <p>
          This game is part of a Final Year Project at The University of Lahore. We would like to check whether playing it improves cyber-security
          awareness.
        </p>
        <ul className="list-disc space-y-1 pl-5">
          <li>You answer 15 short questions now (about 5 minutes), play for at least 30 minutes, then answer the same 15 questions again.</li>
          <li>We store your answers, scores and timings. Exports for the report use codes like P001: no name, e-mail or account id.</li>
          <li>Taking part is voluntary. Saying no changes nothing in the game, and you can withdraw at any time from your profile.</li>
          <li>The data is used only for the project's evaluation.</li>
        </ul>
      </div>
      <div className="mt-6 flex flex-wrap gap-3">
        <button className={primary} disabled={busy} onClick={() => onAnswer(true)} autoFocus>
          I agree, start the questions
        </button>
        <button className={secondary} disabled={busy} onClick={() => onAnswer(false)}>
          No thanks, just play
        </button>
      </div>
    </section>
  );
}

function Quiz({ quiz, onSubmit, busy }) {
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState({});
  const started = useRef(Date.now());
  const legend = useRef(null);
  const q = quiz.questions[index];
  const last = index === quiz.questions.length - 1;
  const answered = Object.keys(answers).length;

  // Move focus to the new question so screen readers and keyboards follow.
  useEffect(() => legend.current?.focus(), [index]);

  return (
    <section className={card} aria-labelledby="quiz-title">
      <div className="flex items-baseline justify-between gap-3">
        <h1 id="quiz-title" className="text-sm font-semibold text-sky-300">
          {quiz.phase === "pre" ? "Before playing" : "After playing"}: awareness check
        </h1>
        <p className="text-xs tabular-nums text-slate-400">
          Question {index + 1} of {quiz.questions.length}
        </p>
      </div>
      <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-700" aria-hidden>
        <div className="h-full bg-sky-400" style={{ width: `${(answered / quiz.questions.length) * 100}%` }} />
      </div>

      <fieldset className="mt-5">
        <legend ref={legend} tabIndex={-1} className="text-base font-medium leading-relaxed text-white outline-none">
          {q.prompt}
        </legend>
        <div className="mt-4 space-y-2">
          {q.options.map((o) => {
            const checked = answers[q.id] === o.id;
            return (
              <label
                key={o.id}
                className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm ${checked ? "border-sky-400 bg-sky-400/10" : "border-[#30363D] hover:border-slate-500"}`}
              >
                <input
                  type="radio"
                  name={q.id}
                  value={o.id}
                  checked={checked}
                  onChange={() => setAnswers((a) => ({ ...a, [q.id]: o.id }))}
                  className="mt-0.5 h-4 w-4 accent-sky-400"
                />
                <span>{o.text}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      <p className="mt-3 text-xs text-slate-500">There is no time limit, and you will not see the right answers until the end of the study.</p>

      <div className="mt-5 flex justify-between gap-3">
        <button className={secondary} disabled={index === 0 || busy} onClick={() => setIndex(index - 1)}>
          Back
        </button>
        {last ? (
          <button
            className={primary}
            disabled={busy || answered < quiz.questions.length}
            onClick={() => onSubmit(answers, Date.now() - started.current)}
            title={answered < quiz.questions.length ? "Answer every question first" : undefined}
          >
            {busy ? "Sending…" : answered < quiz.questions.length ? `Answer all (${answered}/${quiz.questions.length})` : "Submit answers"}
          </button>
        ) : (
          <button className={primary} disabled={!answers[q.id]} onClick={() => setIndex(index + 1)}>
            Next
          </button>
        )}
      </div>
    </section>
  );
}

function Review({ result }) {
  const gain = result.score - result.preScore;
  return (
    <section className={card} aria-labelledby="review-title">
      <h1 id="review-title" className="text-xl font-bold text-white">
        Thank you for taking part!
      </h1>
      <p className="mt-2 text-sm text-slate-300">
        Before playing: <strong className="text-white">{result.preScore}/15</strong> · After playing:{" "}
        <strong className="text-white">{result.score}/15</strong>{" "}
        {gain > 0 ? `(+${gain}, well done)` : gain === 0 ? "(no change)" : `(${gain})`}
      </p>
      <h2 className="mt-5 text-sm font-semibold text-slate-200">The answers</h2>
      <ol className="mt-2 max-h-[50vh] space-y-3 overflow-y-auto pr-1 text-sm">
        {result.review.map((r) => (
          <li key={r.id} className="rounded-lg border border-[#30363D] p-3">
            <p className="text-slate-200">{r.prompt}</p>
            <p className={`mt-1 font-medium ${r.correct ? "text-emerald-300" : "text-amber-300"}`}>
              {r.correct ? "✓ You got it: " : "✗ Right answer: "}
              {r.answer}
            </p>
            <p className="mt-1 text-xs text-slate-400">{r.explanation}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

export default function StudyPage() {
  const navigate = useNavigate();
  const returnTo = useLocation().state?.returnTo ?? "/dashboard";
  const [state, setState] = useState({ step: "loading" });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const leave = (to = returnTo) => (isNativeApp() && to === "/dashboard" ? postToNative("exit") : navigate(to, { replace: true }));

  const fail = useCallback((err) => (isApiUnreachable(err) ? setState({ step: "down", message: err.message }) : setError(err.message)), []);

  const load = useCallback(async () => {
    setError("");
    setState({ step: "loading" });
    try {
      const status = await fetchStudyStatus();
      if (status.next === "consent") setState({ step: "consent" });
      else if (status.next === "pre" || status.next === "post") setState({ step: "quiz", quiz: await fetchStudyQuiz(status.next) });
      else setState({ step: "info", status });
    } catch (err) {
      fail(err);
      setState((s) => (s.step === "loading" ? { step: "error" } : s));
    }
  }, [fail]);

  useEffect(() => {
    load();
  }, [load]);

  const consent = async (agree) => {
    setBusy(true);
    try {
      await sendStudyConsent(agree);
      if (agree) await load();
      else leave();
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  const submit = async (answers, durationMs) => {
    setBusy(true);
    try {
      const result = await submitStudyQuiz(state.quiz.phase, answers, durationMs);
      setState(result.phase === "post" ? { step: "review", result } : { step: "preDone", result });
    } catch (err) {
      fail(err);
    } finally {
      setBusy(false);
    }
  };

  if (state.step === "loading") return <LoadingScreen />;
  if (state.step === "down") return <ServiceError message={state.message} onRetry={load} onBack={() => leave("/dashboard")} />;

  return (
    <main className={shell}>
      <div className="w-full max-w-[640px] space-y-3">
        {error && (
          <p role="alert" className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-2 text-sm text-red-300">
            {error}
          </p>
        )}
        {state.step === "consent" && <Consent onAnswer={consent} busy={busy} />}
        {state.step === "quiz" && <Quiz key={state.quiz.phase} quiz={state.quiz} onSubmit={submit} busy={busy} />}
        {state.step === "preDone" && (
          <section className={card}>
            <h1 className="text-xl font-bold text-white">Thanks, that's part one done</h1>
            <p className="mt-2 text-sm text-slate-300">
              Now play CyberCity for at least 30 minutes. The second set of questions unlocks on your dashboard after that, and then you'll see your
              scores and the answers.
            </p>
            <button className={`${primary} mt-5`} onClick={() => leave(returnTo === "/dashboard" ? "/play" : returnTo)} autoFocus>
              Play CyberCity
            </button>
          </section>
        )}
        {state.step === "review" && (
          <>
            <Review result={state.result} />
            <button className={primary} onClick={() => leave("/dashboard")}>
              Back to the dashboard
            </button>
          </>
        )}
        {(state.step === "info" || state.step === "error") && (
          <section className={card}>
            <h1 className="text-lg font-bold text-white">Awareness study</h1>
            <p className="mt-2 text-sm text-slate-300">
              {state.status?.next === "play"
                ? `The second set of questions opens ${state.status.postStatus.minutesLeft > 0 ? `in about ${state.status.postStatus.minutesLeft} min` : "soon"}, after ${state.status.postStatus.attacksNeeded} attacks (${Math.min(state.status.postStatus.attacksSincePre, state.status.postStatus.attacksNeeded)} done so far).`
                : state.status?.next === "done"
                  ? "You have finished the study. Thank you!"
                  : "There is nothing to do here right now."}
            </p>
            <button className={`${primary} mt-5`} onClick={() => leave("/dashboard")} autoFocus>
              Back
            </button>
          </section>
        )}
      </div>
    </main>
  );
}
