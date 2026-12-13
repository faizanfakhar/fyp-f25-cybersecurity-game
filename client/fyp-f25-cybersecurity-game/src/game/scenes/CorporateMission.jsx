// ============================================================
// src/game/scenes/CorporateMission.jsx
// Mission 3 — Corporate Network Breach
// Dark SIEM console — analyst ko breached network ke log events triage karne hote hain
// ============================================================

import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { saveMissionScore } from "../../services/scoreService";
import {
  ChevronLeft, ChevronDown, ChevronUp, Shield, CheckCircle, XCircle,
  AlertTriangle, Flag, Terminal, FileText, Globe, KeyRound,
  ShieldOff, RadioTower,
} from "lucide-react";

// ─── Event Data ───────────────────────────────────────────────
const EVENTS = [
  {
    id: 1, time: "09:14:22", severity: "info", type: "DNS Query",
    source: "10.0.5.24", user: "j.ahmad",
    summary: "DNS lookup for 'github.com'",
    detail: "Query resolved to 140.82.121.4 (GitHub, US). Standard outbound traffic from a managed workstation.",
    suspicious: false, clues: [],
    reason: "Routine lookup to a well-known domain from a normal managed workstation.",
  },
  {
    id: 2, time: "11:02:47", severity: "warning", type: "Auth Failure",
    source: "185.220.101.42", user: "s.admin",
    summary: "3 failed password attempts for 's.admin'",
    detail: "Failed logons at 11:02:41, 11:02:44 and 11:02:47. The account was locked automatically after 3 attempts.",
    suspicious: true,
    clues: [
      "Three consecutive failed logons seconds apart — password spray / brute force",
      "Source IP 185.220.101.42 is external, not a corporate 10.x.x.x range",
      "The target is a privileged account ('s.admin')",
    ],
    reason: "",
  },
  {
    id: 3, time: "11:03:10", severity: "critical", type: "Auth Success",
    source: "185.220.101.42", user: "s.admin",
    summary: "Successful login as 's.admin' right after 3 failures",
    detail: "Authentication succeeded with a password from a device that has never been seen on this network.",
    suspicious: true,
    clues: [
      "Success immediately after 3 failed attempts — the credentials were brute-forced",
      "Same external IP 185.220.101.42 that appeared in the auth failures",
      "Login from an unrecognized device, not the known corporate workstation",
    ],
    reason: "",
  },
  {
    id: 4, time: "11:19:03", severity: "info", type: "Firewall Allow",
    source: "10.0.5.31", user: "m.ali",
    summary: "Outbound TCP 443 to 104.18.32.47",
    detail: "Destination is the Cloudflare-fronted 'cdn.jsdelivr.net' package CDN. Session lasted 4 minutes.",
    suspicious: false, clues: [],
    reason: "Standard HTTPS to a public CDN — very common for developer tooling and documentation sites.",
  },
  {
    id: 5, time: "11:24:55", severity: "critical", type: "Endpoint Process",
    source: "10.0.5.24", user: "j.ahmad",
    summary: "powershell.exe spawned with -EncodedCommand",
    detail: "Parent process: winword.exe (Microsoft Word). The encoded payload decoded to a remote download cradle.",
    suspicious: true,
    clues: [
      "An Office application spawned PowerShell — the classic macro-malware chain",
      "-EncodedCommand is used specifically to hide the real command line from reviewers",
      "The decoded payload was a remote download cradle",
    ],
    reason: "",
  },
  {
    id: 6, time: "11:26:12", severity: "critical", type: "DNS Query",
    source: "10.0.5.24", user: "j.ahmad",
    summary: "DNS lookup for 'update-service.download'",
    detail: "Domain was registered 2 days ago and is hosted on a bulletproof provider in Amsterdam.",
    suspicious: true,
    clues: [
      "The domain was registered only 2 days ago",
      "It impersonates a Windows service name ('update-service')",
      "Queried by the same host that had just run encoded PowerShell",
    ],
    reason: "",
  },
  {
    id: 7, time: "11:31:40", severity: "info", type: "Firewall Block",
    source: "10.0.5.24", user: "j.ahmad",
    summary: "Blocked outbound TCP 4444 to 185.220.101.42",
    detail: "The perimeter firewall dropped the connection before a single byte left the network.",
    suspicious: false, clues: [],
    reason: "The perimeter firewall blocked it — nothing left the network, so this is a control working, not a threat.",
  },
  {
    id: 8, time: "11:38:05", severity: "critical", type: "File System",
    source: "10.0.5.24", user: "j.ahmad",
    summary: "1,284 files renamed with the '.encrypted' extension",
    detail: "Pattern: invoice_2024_001.pdf -> invoice_2024_001.pdf.encrypted. All on the Finance SMB share.",
    suspicious: true,
    clues: [
      "Mass rename with a ransomware-style extension",
      "The files sit on the Finance share — a high-value target for extortion",
      "It happened minutes after the malware command line was seen on the same host",
    ],
    reason: "",
  },
];

// ─── Severity Badges ──────────────────────────────────────────
const SEVERITY = {
  info: {
    label: "INFO",
    text: "text-blue-400",
    bg: "bg-blue-500/10",
    border: "border-blue-500/30",
  },
  warning: {
    label: "WARNING",
    text: "text-yellow-400",
    bg: "bg-yellow-500/10",
    border: "border-yellow-500/30",
  },
  critical: {
    label: "CRITICAL",
    text: "text-red-400",
    bg: "bg-red-500/10",
    border: "border-red-500/30",
  },
};

// ─── Event Type Icons ─────────────────────────────────────────
const TYPE_ICONS = {
  "DNS Query": Globe,
  "Auth Failure": KeyRound,
  "Auth Success": KeyRound,
  "Firewall Allow": Shield,
  "Firewall Block": ShieldOff,
  "Endpoint Process": Terminal,
  "File System": FileText,
};

// ─── Result Modal ────────────────────────────────────────────
function ResultModal({ correct, event, onClose, onNext, isLast }) {
  return (
    <div className="fixed inset-0 bg-black/70 flex items-center justify-center z-50 p-4">
      <div className="bg-[#161B22] border border-[#30363D] rounded-2xl max-w-lg w-full p-6">
        <div className="text-center mb-6">
          {correct ? (
            <>
              <CheckCircle className="text-green-400 mx-auto mb-3" size={48} />
              <h2 className="text-xl font-bold text-white">Correct! 🎉</h2>
              <p className="text-green-400 mt-1">+100 points earned</p>
            </>
          ) : (
            <>
              <XCircle className="text-red-400 mx-auto mb-3" size={48} />
              <h2 className="text-xl font-bold text-white">Incorrect!</h2>
              <p className="text-red-400 mt-1">
                Ye event {event.suspicious ? "suspicious tha" : "bilkul normal tha"}
              </p>
            </>
          )}
        </div>

        {event.suspicious ? (
          <div className="bg-red-500/10 border border-red-500/30 rounded-xl p-4 mb-4">
            <p className="text-red-400 font-semibold text-sm mb-2">
              🚨 Is event me kya galat tha:
            </p>
            <ul className="space-y-1.5">
              {event.clues.map((clue, i) => (
                <li key={i} className="text-[#E6EDF3] text-sm flex items-start gap-2">
                  <span className="text-red-400 mt-0.5">•</span>
                  {clue}
                </li>
              ))}
            </ul>
          </div>
        ) : (
          <div className="bg-green-500/10 border border-green-500/30 rounded-xl p-4 mb-4">
            <p className="text-green-400 font-semibold text-sm mb-2">
              ✅ Ye event benign tha kyunki:
            </p>
            <ul className="space-y-1.5 text-[#E6EDF3] text-sm">
              <li className="flex items-start gap-2">
                <span className="text-green-400 mt-0.5">•</span>
                {event.reason}
              </li>
            </ul>
          </div>
        )}

        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 border border-[#30363D] text-[#8B949E] py-2.5
                       rounded-lg text-sm hover:text-white transition-colors"
          >
            Re-check Event
          </button>
          <button
            onClick={onNext}
            className="flex-1 bg-cyan-500 hover:bg-cyan-400 text-black
                       font-semibold py-2.5 rounded-lg text-sm transition-colors"
          >
            {isLast ? "View Results →" : "Next Event →"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────
export default function CorporateMission() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [expandedId, setExpandedId] = useState(null);
  // answers me har event ka user decision store hota hai — true = flagged, false = benign
  const [answers, setAnswers] = useState({});
  const [score, setScore] = useState(0);
  const [result, setResult] = useState(null);
  const [missionComplete, setMissionComplete] = useState(false);
  const [savedResult, setSavedResult] = useState(null);

  // Score ek hi baar save ho — double save se bachne ke liye
  const savedRef = useRef(false);

  const totalEvents = EVENTS.length;
  const answeredCount = Object.keys(answers).length;
  const threatCount = EVENTS.filter(e => e.suspicious).length;
  // Real threats jo user ne flag nahi kiye — kitne chhoot gaye
  const threatsMissed = EVENTS.filter(e => e.suspicious && !answers[e.id]).length;
  // Benign events jo user ne ghalat se flag kar diye
  const falseAlarms = EVENTS.filter(e => !e.suspicious && answers[e.id]).length;
  // Jo real threats user ne sahi flag kiye
  const threatsFound = EVENTS.filter(e => e.suspicious && answers[e.id]).length;

  const toggleExpand = (id) => {
    setExpandedId(prev => (prev === id ? null : id));
  };

  const handleJudge = (flagged) => {
    const event = EVENTS.find(e => e.id === expandedId);
    if (!event) return;

    const correct = flagged === event.suspicious;
    const newScore = correct ? score + 100 : score;
    if (correct) setScore(newScore);

    const newAnswers = { ...answers, [event.id]: flagged };
    setAnswers(newAnswers);
    setResult({ correct, event, flagged });

    // Saare events judge ho gaye — score Firebase me save karo
    if (Object.keys(newAnswers).length >= totalEvents && user && !savedRef.current) {
      savedRef.current = true;
      saveMissionScore(user.uid, newScore).then(res => {
        setSavedResult(res);
        console.log("Score saved:", res);
      });
    }
  };

  const handleNext = () => {
    setResult(null);
    const nextEvent = EVENTS.find(e => !(e.id in answers));
    if (nextEvent) {
      setExpandedId(nextEvent.id);
    } else {
      setExpandedId(null);
      setMissionComplete(true);
    }
  };

  // ─── Mission Complete Screen ─────────────────────────────────
  if (missionComplete) {
    const percentage = Math.round((score / (totalEvents * 100)) * 100);
    return (
      <div className="min-h-screen bg-[#0D1117] flex items-center justify-center p-4">
        <div className="bg-[#161B22] border border-[#30363D] rounded-2xl max-w-md w-full p-8 text-center">
          <div className="text-6xl mb-4">
            {percentage >= 75 ? "🏆" : percentage >= 50 ? "🥈" : "📚"}
          </div>
          <h1 className="text-2xl font-bold text-white mb-2">Mission Complete!</h1>
          <p className="text-[#8B949E] mb-6">Corporate Network Breach</p>

          <div className="bg-[#0D1117] rounded-xl p-4 mb-6">
            <p className="text-4xl font-bold text-cyan-400">{score}</p>
            <p className="text-[#8B949E] text-sm mt-1">Points Earned This Mission</p>
          </div>

          {savedResult?.success && (
            <p className="text-green-400 text-sm mb-6">
              ✅ +{savedResult.pointsEarned} points saved to your profile
            </p>
          )}

          <div className="grid grid-cols-3 gap-3 mb-3">
            <div className="bg-[#0D1117] rounded-lg p-3">
              <p className="text-xl font-bold text-white">{percentage}%</p>
              <p className="text-[#8B949E] text-xs">Accuracy</p>
            </div>
            <div className="bg-[#0D1117] rounded-lg p-3">
              <p className="text-xl font-bold text-white">{totalEvents}</p>
              <p className="text-[#8B949E] text-xs">Events</p>
            </div>
            <div className="bg-[#0D1117] rounded-lg p-3">
              <p className="text-xl font-bold text-white">{threatsFound}/{threatCount}</p>
              <p className="text-[#8B949E] text-xs">Threats Found</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 mb-6">
            <div className="bg-red-500/10 border border-red-500/30 rounded-lg p-3">
              <p className="text-xl font-bold text-red-400">{threatsMissed}</p>
              <p className="text-[#8B949E] text-xs">Threats Missed</p>
            </div>
            <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-lg p-3">
              <p className="text-xl font-bold text-yellow-400">{falseAlarms}</p>
              <p className="text-[#8B949E] text-xs">False Alarms</p>
            </div>
          </div>

          <div className={`p-3 rounded-lg mb-6 text-sm ${
            percentage >= 75
              ? "bg-green-500/10 text-green-400 border border-green-500/30"
              : "bg-yellow-500/10 text-yellow-400 border border-yellow-500/30"
          }`}>
            {percentage >= 75
              ? "Excellent! You triaged the SIEM alerts like a senior SOC analyst."
              : "Keep practicing — alert timeline patterns se hi asli threat pehchan aati hai."}
          </div>

          <button
            onClick={() => navigate("/dashboard")}
            className="w-full bg-cyan-500 hover:bg-cyan-400 text-black
                       font-semibold py-3 rounded-lg transition-colors"
          >
            Return to Dashboard
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0D1117] flex flex-col">

      {/* Result Modal */}
      {result && (
        <ResultModal
          correct={result.correct}
          event={result.event}
          isLast={Object.keys(answers).length >= totalEvents}
          onClose={() => setResult(null)}
          onNext={handleNext}
        />
      )}

      {/* Top Bar */}
      <div className="bg-[#161B22] border-b border-[#30363D] px-6 py-3
                      flex items-center gap-4 sticky top-0 z-40">
        <button
          onClick={() => navigate("/missions")}
          className="text-[#8B949E] hover:text-white transition-colors flex items-center gap-1"
        >
          <ChevronLeft size={18} />
          <span className="text-sm">Exit Mission</span>
        </button>

        <div className="flex-1 flex items-center gap-3">
          <RadioTower className="text-cyan-400" size={20} />
          <div>
            <p className="text-white font-semibold text-sm leading-none">
              Mission 3 — Corporate Network Breach
            </p>
            <p className="text-[#8B949E] text-xs mt-0.5">
              SIEM alerts triage karo — threat flag karo ya noise clear karo
            </p>
          </div>
        </div>

        {/* Score + Progress */}
        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="text-cyan-400 font-bold text-sm">{score} pts</p>
            <p className="text-[#8B949E] text-xs">{answeredCount}/{totalEvents} done</p>
          </div>
          <div className="w-24 h-1.5 bg-[#30363D] rounded-full overflow-hidden">
            <div
              className="h-full bg-cyan-500 rounded-full transition-all"
              style={{ width: `${(answeredCount / totalEvents) * 100}%` }}
            />
          </div>
        </div>
      </div>

      <div className="flex-1 p-6 max-w-4xl mx-auto w-full">

        {/* Mission hint */}
        <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-4 mb-6 flex items-start gap-3">
          <AlertTriangle className="text-yellow-400 flex-shrink-0 mt-0.5" size={18} />
          <div>
            <p className="text-yellow-400 font-semibold text-sm">🎯 Aapka Mission</p>
            <p className="text-[#8B949E] text-sm mt-1">
              You are the SOC analyst. Har log event kholo aur decide karo — 🚩 Flag as Suspicious
              ya ✓ Mark as Benign. Har sahi faislay ke 100 points milte hain. Timeline aur source IP
              dekhna sabse zaroori hai.
            </p>
          </div>
        </div>

        {/* Event counter */}
        <div className="flex items-center justify-between mb-4">
          <p className="text-white font-semibold">
            Log Events <span className="text-[#8B949E] font-normal">({answeredCount}/{totalEvents} triaged)</span>
          </p>
          <div className="flex items-center gap-1.5">
            {EVENTS.map(e => (
              <div
                key={e.id}
                className={`w-2 h-2 rounded-full ${
                  e.id in answers
                    ? (answers[e.id] === e.suspicious ? "bg-green-400" : "bg-red-400")
                    : "bg-[#30363D]"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Event list */}
        <div className="space-y-3 mb-6">
          {EVENTS.map(event => {
            const sev = SEVERITY[event.severity] || SEVERITY.info;
            const TypeIcon = TYPE_ICONS[event.type] || Terminal;
            const isExpanded = expandedId === event.id;
            const isAnswered = event.id in answers;
            const wasCorrect = isAnswered && answers[event.id] === event.suspicious;

            return (
              <div
                key={event.id}
                className={`bg-[#161B22] border rounded-xl overflow-hidden transition-colors ${
                  isExpanded ? "border-cyan-500/50" : "border-[#30363D] hover:border-[#484f58]"
                }`}
              >
                {/* Card header — tap to expand */}
                <button
                  onClick={() => toggleExpand(event.id)}
                  className="w-full text-left px-4 py-3 flex items-start gap-3"
                >
                  {/* Severity badge */}
                  <span className={`px-2 py-0.5 rounded border text-[10px] font-bold tracking-wide flex-shrink-0 mt-0.5 ${sev.bg} ${sev.text} ${sev.border}`}>
                    {sev.label}
                  </span>

                  {/* Event type icon */}
                  <div className="w-8 h-8 rounded-lg bg-[#0D1117] border border-[#30363D] flex items-center justify-center flex-shrink-0">
                    <TypeIcon size={15} className="text-[#8B949E]" />
                  </div>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-white font-semibold text-sm">{event.type}</p>
                      <span className="text-[#8B949E] text-xs font-mono flex-shrink-0">{event.time}</span>
                    </div>
                    <p className="text-[#E6EDF3] text-xs mt-0.5">{event.summary}</p>
                    <div className="flex items-center gap-4 mt-1.5 text-[11px] text-[#8B949E]">
                      <span>🌐 {event.source}</span>
                      <span>👤 {event.user}</span>
                    </div>
                  </div>

                  {/* Status */}
                  <div className="flex items-center gap-2 flex-shrink-0 mt-1">
                    {isAnswered && (
                      wasCorrect
                        ? <CheckCircle size={16} className="text-green-400" />
                        : <XCircle size={16} className="text-red-400" />
                    )}
                    {isExpanded
                      ? <ChevronUp size={16} className="text-[#8B949E]" />
                      : <ChevronDown size={16} className="text-[#8B949E]" />}
                  </div>
                </button>

                {/* Expanded detail */}
                {isExpanded && (
                  <div className="px-4 pb-4 border-t border-[#30363D]">
                    <p className="text-[#E6EDF3] text-sm leading-relaxed mt-3">
                      {event.detail}
                    </p>

                    {!isAnswered ? (
                      <>
                        <p className="text-white font-semibold text-sm text-center mt-4 mb-3">
                          🚨 Kya ye event suspicious hai?
                        </p>
                        <div className="flex flex-col sm:flex-row gap-3">
                          <button
                            onClick={() => handleJudge(true)}
                            className="flex-1 bg-red-500/10 border border-red-500/30
                                       hover:bg-red-500/20 text-red-400 font-semibold
                                       py-3 rounded-xl text-sm transition-colors flex
                                       items-center justify-center gap-2"
                          >
                            <Flag size={16} />
                            🚩 Flag as Suspicious
                          </button>
                          <button
                            onClick={() => handleJudge(false)}
                            className="flex-1 bg-green-500/10 border border-green-500/30
                                       hover:bg-green-500/20 text-green-400 font-semibold
                                       py-3 rounded-xl text-sm transition-colors flex
                                       items-center justify-center gap-2"
                          >
                            <CheckCircle size={16} />
                            ✓ Mark as Benign
                          </button>
                        </div>
                      </>
                    ) : (
                      <div className="mt-4">
                        <div className={`rounded-xl border p-3 text-sm ${
                          wasCorrect
                            ? "bg-green-500/10 border-green-500/30 text-green-400"
                            : "bg-red-500/10 border-red-500/30 text-red-400"
                        }`}>
                          {wasCorrect
                            ? "✅ Sahi faisla! +100 points"
                            : `❌ Galat — ye event ${event.suspicious ? "suspicious tha" : "benign tha"}`}
                        </div>
                        <button
                          onClick={handleNext}
                          className="w-full mt-3 bg-cyan-500 hover:bg-cyan-400 text-black
                                     font-semibold py-3 rounded-lg text-sm transition-colors"
                        >
                          {answeredCount >= totalEvents ? "View Results →" : "Next Event →"}
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Footer note */}
        <div className="bg-[#161B22] border border-[#30363D] rounded-xl p-4 text-center">
          <p className="text-[#8B949E] text-xs">
            💡 Tip: same source IP ya same host multiple events me dikhe to pattern banata hai —
            wahi asli attack ka nishani hai.
          </p>
        </div>
      </div>
    </div>
  );
}
