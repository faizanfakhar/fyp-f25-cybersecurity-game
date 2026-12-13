// ============================================================
// src/game/scenes/HealthcareMission.jsx
// Mission 5 — Healthcare Data Breach
// Health Records Access Review console — HIPAA ke permitted uses check karo
// ============================================================

import { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../../hooks/useAuth";
import { saveMissionScore } from "../../services/scoreService";
import {
  ChevronLeft, ChevronDown, ChevronUp, CheckCircle, XCircle,
  ClipboardList, Stethoscope, Clock, Lock, User, Activity,
} from "lucide-react";

// ─── Request Data ─────────────────────────────────────────────
const REQUESTS = [
  {
    id: 1, time: "09:15", requester: "Dr. Ayesha Khan", role: "Attending Physician", dept: "Cardiology",
    patient: "P-1042", patientName: "Ali Raza, 54, Male",
    record: "Full medical history + ECG results",
    reason: "Post-operative follow-up review — patient is in ward 3B",
    source: "10.2.1.31 · Ward 3B workstation", auth: "Smartcard + PIN",
    approved: true,
    clues: [
      "Treating physician accessing the record of a patient currently under their care",
      "This is a treatment use — the core permitted use under HIPAA",
    ],
  },
  {
    id: 2, time: "09:22", requester: "HealthMetrics Inc.", role: "Marketing Analytics Vendor", dept: "External",
    patient: "P-1042", patientName: "Ali Raza, 54, Male",
    record: "Demographics + diagnosis codes",
    reason: "Building a regional disease-market segmentation dataset for a client campaign",
    source: "203.0.113.45 · External, unknown device", auth: "Stale API key from 2022",
    approved: false,
    clues: [
      "Marketing use is not one of the three permitted uses (treatment, payment, operations)",
      "External party using a 2022 API key, with no Business Associate Agreement on file",
      "Asks for a whole demographic slice, not one patient's care",
    ],
  },
  {
    id: 3, time: "03:12", requester: "Sister Fatima Noor", role: "Charge Nurse", dept: "Emergency",
    patient: "P-2210", patientName: "Sana Yousaf, 27, Female",
    record: "Allergies + current medication + vitals",
    reason: "Active patient in the resuscitation bay — preparing the medication chart",
    source: "10.2.4.88 · ER nurse station", auth: "Smartcard + PIN",
    approved: true,
    clues: [
      "Active treatment in progress — off-hours access is completely legitimate for care",
    ],
  },
  {
    id: 4, time: "11:58", requester: "Adeel Nadeem", role: "IT Support Contractor", dept: "External (3rd party)",
    patient: "P-1042", patientName: "Ali Raza, 54, Male",
    record: "Full record (view, print, export)",
    reason: "Troubleshooting a password-reset ticket raised for this account",
    source: "198.51.100.22 · External, personal VPN", auth: "Shared helpdesk account",
    approved: false,
    clues: [
      "A password-reset ticket never requires access to the patient's clinical record",
      "A shared account destroys attribution and violates minimum-necessary",
      "External personal VPN with no facility agreement on file",
    ],
  },
  {
    id: 5, time: "13:40", requester: "Mariam Iqbal", role: "Health Information Management", dept: "Health Records",
    patient: "P-4501", patientName: "Bilal Ahmed, 71, Male",
    record: "Discharge summary + coding worksheet",
    reason: "Chart correction and coding audit for billing accuracy",
    source: "10.2.9.14 · HIM office workstation", auth: "Smartcard + PIN",
    approved: true,
    clues: [
      "Healthcare operations use — legitimate for record integrity and billing work",
    ],
  },
  {
    id: 6, time: "14:05", requester: "Usman Tariq", role: "Insurance Claims Clerk", dept: "Revenue Cycle",
    patient: "P-3301", patientName: "Zainab Ali, 45, Female",
    record: "Diagnosis + procedure codes + invoice",
    reason: "Adjudicating claim CLM-9920 for this patient",
    source: "10.2.7.60 · Revenue cycle office", auth: "Smartcard + PIN",
    approved: true,
    clues: [
      "Payment use — claims adjudication is an explicitly permitted use",
    ],
  },
  {
    id: 7, time: "16:20", requester: "Dr. Hamza Siddiqui", role: "Visiting Physician (other hospital)", dept: "External",
    patient: "P-3301", patientName: "Zainab Ali, 45, Female",
    record: "Full record + discharge summary",
    reason: "Requested for a family consultation at the referring hospital",
    source: "203.0.113.90 · External", auth: "Forwarded email request via a nurse",
    approved: false,
    clues: [
      "No provider-to-provider agreement or patient authorisation on file",
      "The request arrived as forwarded email — not a verified request channel",
      "The patient is not under this physician's care",
    ],
  },
  {
    id: 8, time: "18:45", requester: "Imran Shah", role: "Former IT Employee (badge deactivated)", dept: "None — left 3 months ago",
    patient: "P-1042", patientName: "Ali Raza, 54, Male",
    record: "Full record",
    reason: "Stated: 'checking on a file I used to work on'",
    source: "10.2.3.77 · Internal, after hours", auth: "Credentials still valid (never revoked)",
    approved: false,
    clues: [
      "Access was never revoked at termination — that is a separate failure you must fix",
      "No treatment, payment or operations reason was given",
      "After-hours access to a record the person has no role to view",
    ],
  },
  {
    id: 9, time: "02:47", requester: "Unknown (badge scan failed)", role: "Not identified", dept: "Unknown",
    patient: "P-2210", patientName: "Sana Yousaf, 27, Female",
    record: "Entire patient file export",
    reason: "Stated: 'IT audit'",
    source: "45.83.12.9 · External, never seen before", auth: "None",
    approved: false,
    clues: [
      "Unauthenticated external IP, at 02:47, requesting a bulk file export",
      "No identity, no department, no valid reason",
      "This pattern is a data breach in progress, not an audit",
    ],
  },
  {
    id: 10, time: "10:33", requester: "Dr. Ayesha Khan", role: "Attending Physician", dept: "Cardiology",
    patient: "P-6602", patientName: "Kiran Aslam, 61, Female",
    record: "Full medical history",
    reason: "Requested for a 'second opinion' in a weekly MDT meeting",
    source: "10.2.1.31 · Ward 3B workstation", auth: "Smartcard + PIN",
    approved: false,
    clues: [
      "Same requester and device as request 1 — the pattern is the red flag, not the person",
      "Patient P-6602 is not in this ward and is not under this physician's care",
      "Bulk access to unrelated patients' full records is never justified by an MDT meeting",
    ],
  },
];

// ─── Result Modal ────────────────────────────────────────────
function ResultModal({ correct, request, onClose, onNext, isLast }) {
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
                Ye request {request.approved ? "approve hoti" : "deny honi chahiye thi"}
              </p>
            </>
          )}
        </div>

        <div className={`rounded-xl border p-4 mb-4 ${
          request.approved
            ? "bg-green-500/10 border-green-500/30"
            : "bg-red-500/10 border-red-500/30"
        }`}>
          <p className={`font-semibold text-sm mb-2 ${
            request.approved ? "text-green-400" : "text-red-400"
          }`}>
            {request.approved
              ? "✅ Approve karna sahi tha kyunki:"
              : "⛔ Deny karna sahi tha kyunki:"}
          </p>
          <ul className="space-y-1.5">
            {request.clues.map((clue, i) => (
              <li key={i} className="text-[#E6EDF3] text-sm flex items-start gap-2">
                <span className={`mt-0.5 ${request.approved ? "text-green-400" : "text-red-400"}`}>•</span>
                {clue}
              </li>
            ))}
          </ul>
        </div>

        <div className="flex gap-3">
          <button
            onClick={onClose}
            className="flex-1 border border-[#30363D] text-[#8B949E] py-2.5
                       rounded-lg text-sm hover:text-white transition-colors"
          >
            Re-check Request
          </button>
          <button
            onClick={onNext}
            className="flex-1 bg-cyan-500 hover:bg-cyan-400 text-black
                       font-semibold py-2.5 rounded-lg text-sm transition-colors"
          >
            {isLast ? "View Results →" : "Next Request →"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Main Component ───────────────────────────────────────────
export default function HealthcareMission() {
  const navigate = useNavigate();
  const { user } = useAuth();

  const [expandedId, setExpandedId] = useState(null);
  // answers me har request ka user decision store hota hai — true = approved, false = denied
  const [answers, setAnswers] = useState({});
  const [score, setScore] = useState(0);
  const [result, setResult] = useState(null);
  const [missionComplete, setMissionComplete] = useState(false);
  const [savedResult, setSavedResult] = useState(null);

  // Score ek hi baar save ho — double save se bachne ke liye
  const savedRef = useRef(false);

  const totalRequests = REQUESTS.length;
  const answeredCount = Object.keys(answers).length;
  // Sahi tarah deny kiye gaye requests — kitne records bachaye
  const recordsProtected = REQUESTS.filter(r => !r.approved && answers[r.id] === false).length;
  const denyCount = REQUESTS.filter(r => !r.approved).length;

  const toggleExpand = (id) => {
    setExpandedId(prev => (prev === id ? null : id));
  };

  const handleJudge = (approved) => {
    const request = REQUESTS.find(r => r.id === expandedId);
    if (!request) return;

    const correct = approved === request.approved;
    const newScore = correct ? score + 100 : score;
    if (correct) setScore(newScore);

    const newAnswers = { ...answers, [request.id]: approved };
    setAnswers(newAnswers);
    setResult({ correct, request, approved });

    // Saari requests review ho gayi — score Firebase me save karo
    if (Object.keys(newAnswers).length >= totalRequests && user && !savedRef.current) {
      savedRef.current = true;
      saveMissionScore(user.uid, newScore).then(res => {
        setSavedResult(res);
        console.log("Score saved:", res);
      });
    }
  };

  const handleNext = () => {
    setResult(null);
    const nextRequest = REQUESTS.find(r => !(r.id in answers));
    if (nextRequest) {
      setExpandedId(nextRequest.id);
    } else {
      setExpandedId(null);
      setMissionComplete(true);
    }
  };

  // ─── Mission Complete Screen ─────────────────────────────────
  if (missionComplete) {
    const percentage = Math.round((score / (totalRequests * 100)) * 100);
    return (
      <div className="min-h-screen bg-[#0D1117] flex items-center justify-center p-4">
        <div className="bg-[#161B22] border border-[#30363D] rounded-2xl max-w-md w-full p-8 text-center">
          <div className="text-6xl mb-4">
            {percentage >= 75 ? "🏆" : percentage >= 50 ? "🥈" : "📚"}
          </div>
          <h1 className="text-2xl font-bold text-white mb-2">Mission Complete!</h1>
          <p className="text-[#8B949E] mb-6">Healthcare Data Breach</p>

          <div className="bg-[#0D1117] rounded-xl p-4 mb-6">
            <p className="text-4xl font-bold text-cyan-400">{score}</p>
            <p className="text-[#8B949E] text-sm mt-1">Points Earned This Mission</p>
          </div>

          {savedResult?.success && (
            <p className="text-green-400 text-sm mb-6">
              ✅ +{savedResult.pointsEarned} points saved to your profile
            </p>
          )}

          <div className="grid grid-cols-3 gap-3 mb-6">
            <div className="bg-[#0D1117] rounded-lg p-3">
              <p className="text-xl font-bold text-white">{percentage}%</p>
              <p className="text-[#8B949E] text-xs">Accuracy</p>
            </div>
            <div className="bg-[#0D1117] rounded-lg p-3">
              <p className="text-xl font-bold text-white">{totalRequests}</p>
              <p className="text-[#8B949E] text-xs">Requests</p>
            </div>
            <div className="bg-[#0D1117] rounded-lg p-3">
              <p className="text-xl font-bold text-white">{recordsProtected}/{denyCount}</p>
              <p className="text-[#8B949E] text-xs">Records Protected</p>
            </div>
          </div>

          <div className={`p-3 rounded-lg mb-6 text-sm ${
            percentage >= 75
              ? "bg-green-500/10 text-green-400 border border-green-500/30"
              : "bg-yellow-500/10 text-yellow-400 border border-yellow-500/30"
          }`}>
            {percentage >= 75
              ? "Excellent! Aap ne HIPAA ke permitted uses aur minimum-necessary dono samajh liye."
              : "Keep practicing — permitted use, minimum-necessary aur authentication teeno check karo."}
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
          request={result.request}
          isLast={Object.keys(answers).length >= totalRequests}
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
          <Stethoscope className="text-cyan-400" size={20} />
          <div>
            <p className="text-white font-semibold text-sm leading-none">
              Mission 5 — Healthcare Data Breach
            </p>
            <p className="text-[#8B949E] text-xs mt-0.5">
              Health Records Access Review — har request approve ya deny karni hai
            </p>
          </div>
        </div>

        {/* Score + Progress */}
        <div className="flex items-center gap-3">
          <div className="text-right">
            <p className="text-cyan-400 font-bold text-sm">{score} pts</p>
            <p className="text-[#8B949E] text-xs">{answeredCount}/{totalRequests} done</p>
          </div>
          <div className="w-24 h-1.5 bg-[#30363D] rounded-full overflow-hidden">
            <div
              className="h-full bg-cyan-500 rounded-full transition-all"
              style={{ width: `${(answeredCount / totalRequests) * 100}%` }}
            />
          </div>
        </div>
      </div>

      <div className="flex-1 p-6 max-w-4xl mx-auto w-full">

        {/* Mission hint */}
        <div className="bg-yellow-500/10 border border-yellow-500/30 rounded-xl p-4 mb-6 flex items-start gap-3">
          <ClipboardList className="text-yellow-400 flex-shrink-0 mt-0.5" size={18} />
          <div>
            <p className="text-yellow-400 font-semibold text-sm">🎯 Aapka Mission</p>
            <p className="text-[#8B949E] text-sm mt-1">
              Aap hospital ki privacy/compliance officer hain. HIPAA ke sirf 3 permitted uses hain —
              <span className="text-[#E6EDF3]"> Treatment, Payment aur Healthcare Operations</span>.
              Har request approve ya deny karni hai, aur hamesha
              <span className="text-[#E6EDF3]"> minimum-necessary</span> rule yaad rakhna hai.
            </p>
          </div>
        </div>

        {/* Request counter */}
        <div className="flex items-center justify-between mb-4">
          <p className="text-white font-semibold">
            Access Requests{" "}
            <span className="text-[#8B949E] font-normal">({answeredCount}/{totalRequests} reviewed)</span>
          </p>
          <div className="flex items-center gap-1.5">
            {REQUESTS.map(r => (
              <div
                key={r.id}
                className={`w-2 h-2 rounded-full ${
                  r.id in answers
                    ? (answers[r.id] === r.approved ? "bg-green-400" : "bg-red-400")
                    : "bg-[#30363D]"
                }`}
              />
            ))}
          </div>
        </div>

        {/* Request list */}
        <div className="space-y-3 mb-6">
          {REQUESTS.map(request => {
            const isExpanded = expandedId === request.id;
            const isAnswered = request.id in answers;
            const wasCorrect = isAnswered && answers[request.id] === request.approved;

            return (
              <div
                key={request.id}
                className={`bg-[#161B22] border rounded-xl overflow-hidden transition-colors ${
                  isExpanded ? "border-cyan-500/50" : "border-[#30363D] hover:border-[#484f58]"
                }`}
              >
                {/* Request header */}
                <div className="px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="px-2 py-0.5 rounded border border-cyan-500/30 bg-cyan-500/10 text-cyan-400 text-[10px] font-bold tracking-wide">
                        PENDING REVIEW
                      </span>
                      {isAnswered && (
                        wasCorrect
                          ? <CheckCircle size={15} className="text-green-400" />
                          : <XCircle size={15} className="text-red-400" />
                      )}
                    </div>
                    <div className="flex items-center gap-1 text-[#8B949E] text-xs flex-shrink-0">
                      <Clock size={13} />
                      {request.time}
                      {isExpanded
                        ? <ChevronUp size={15} className="ml-1" />
                        : <ChevronDown size={15} className="ml-1" />}
                    </div>
                  </div>

                  {/* Requester + patient */}
                  <div className="flex items-center gap-2 mt-2">
                    <User size={14} className="text-[#8B949E]" />
                    <p className="text-white font-semibold text-sm">{request.requester}</p>
                  </div>
                  <p className="text-[#8B949E] text-xs mt-0.5 ml-[22px]">
                    {request.role} · {request.dept}
                  </p>

                  <div className="bg-[#0D1117] border border-[#30363D] rounded-lg px-3 py-2 mt-3">
                    <p className="text-[11px] text-[#8B949E] mb-0.5">Patient Record</p>
                    <p className="text-[#E6EDF3] text-sm font-medium">
                      {request.patient} — {request.patientName}
                    </p>
                  </div>

                  {/* Record + reason */}
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <p className="text-[11px] text-[#8B949E] mb-1">Record Requested</p>
                      <p className="text-[#E6EDF3] text-xs">{request.record}</p>
                    </div>
                    <div>
                      <p className="text-[11px] text-[#8B949E] mb-1">Stated Reason</p>
                      <p className="text-[#E6EDF3] text-xs">{request.reason}</p>
                    </div>
                  </div>

                  {/* Expand / judge */}
                  {!isExpanded ? (
                    <button
                      onClick={() => toggleExpand(request.id)}
                      className="w-full mt-3 bg-[#0D1117] border border-[#30363D] hover:border-cyan-500/40
                                 text-[#8B949E] hover:text-white text-xs font-medium py-2.5 rounded-lg transition-colors"
                    >
                      Show Full Details ▾
                    </button>
                  ) : (
                    <div className="mt-3 pt-3 border-t border-[#30363D]">
                      {/* Source + auth */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-4">
                        <div className="bg-[#0D1117] rounded-lg p-3">
                          <p className="text-[11px] text-[#8B949E] mb-1 flex items-center gap-1">
                            <Activity size={11} /> Source
                          </p>
                          <p className="text-[#E6EDF3] text-xs">{request.source}</p>
                        </div>
                        <div className="bg-[#0D1117] rounded-lg p-3">
                          <p className="text-[11px] text-[#8B949E] mb-1 flex items-center gap-1">
                            <Lock size={11} /> Authentication
                          </p>
                          <p className="text-[#E6EDF3] text-xs">{request.auth}</p>
                        </div>
                      </div>

                      {!isAnswered ? (
                        <>
                          <p className="text-white font-semibold text-sm text-center mb-3">
                            🤔 Is access request approve ya deny karni hai?
                          </p>
                          <div className="flex flex-col sm:flex-row gap-3">
                            <button
                              onClick={() => handleJudge(true)}
                              className="flex-1 bg-green-500/10 border border-green-500/30
                                         hover:bg-green-500/20 text-green-400 font-semibold
                                         py-3 rounded-xl text-sm transition-colors flex
                                         items-center justify-center gap-2"
                            >
                              <CheckCircle size={16} />
                              ✓ Approve Access
                            </button>
                            <button
                              onClick={() => handleJudge(false)}
                              className="flex-1 bg-red-500/10 border border-red-500/30
                                         hover:bg-red-500/20 text-red-400 font-semibold
                                         py-3 rounded-xl text-sm transition-colors flex
                                         items-center justify-center gap-2"
                            >
                              <XCircle size={16} />
                              ⛔ Deny Access
                            </button>
                          </div>
                        </>
                      ) : (
                        <div className="mt-1">
                          <div className={`rounded-xl border p-3 text-sm ${
                            wasCorrect
                              ? "bg-green-500/10 border-green-500/30 text-green-400"
                              : "bg-red-500/10 border-red-500/30 text-red-400"
                          }`}>
                            {wasCorrect
                              ? "✅ Sahi faisla! +100 points"
                              : `❌ Galat — ye request ${request.approved ? "approve honi chahiye thi" : "deny honi chahiye thi"}`}
                          </div>
                          <button
                            onClick={handleNext}
                            className="w-full mt-3 bg-cyan-500 hover:bg-cyan-400 text-black
                                       font-semibold py-3 rounded-lg text-sm transition-colors"
                          >
                            {answeredCount >= totalRequests ? "View Results →" : "Next Request →"}
                          </button>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        {/* Footer note */}
        <div className="bg-[#161B22] border border-[#30363D] rounded-xl p-4 text-center">
          <p className="text-[#8B949E] text-xs">
            💡 Tip: requester achha lage to bhi check karo — requester, device, timing aur patient
            ka link dekhna zaroori hai.
          </p>
        </div>
      </div>
    </div>
  );
}
