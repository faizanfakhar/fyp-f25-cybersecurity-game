// ============================================================
// src/screens/HealthcareMissionScreen.js
// Mission 5 — Healthcare Data Breach (Mobile)
// Health Records Access Review — HIPAA permitted uses check karo
// ============================================================

import { useState, useRef, useEffect } from "react";
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, SafeAreaView, Modal,
} from "react-native";

import { useAuth } from "../context/AuthContext";
import { saveMissionScore } from "../services/scoreService";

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
function ResultModal({ visible, correct, request, isLast, onClose, onNext }) {
  if (!request) return null;

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <Text style={styles.modalIcon}>{correct ? "✅" : "❌"}</Text>
          <Text style={styles.modalTitle}>{correct ? "Correct! 🎉" : "Incorrect!"}</Text>
          {correct ? (
            <Text style={styles.modalPoints}>+100 points earned</Text>
          ) : (
            <Text style={styles.modalSub}>
              Ye request {request.approved ? "approve hoti" : "deny honi chahiye thi"}
            </Text>
          )}

          <View
            style={request.approved ? styles.approvedBox : styles.deniedBox}
          >
            <Text
              style={request.approved ? styles.approvedTitle : styles.deniedTitle}
            >
              {request.approved
                ? "✅ Approve karna sahi tha kyunki:"
                : "⛔ Deny karna sahi tha kyunki:"}
            </Text>
            {request.clues.map((clue, i) => (
              <Text key={i} style={styles.clueItem}>• {clue}</Text>
            ))}
          </View>

          <View style={styles.modalButtons}>
            <TouchableOpacity style={styles.modalBtnSecondary} onPress={onClose}>
              <Text style={styles.modalBtnSecondaryText}>Re-check Request</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.modalBtnPrimary} onPress={onNext}>
              <Text style={styles.modalBtnPrimaryText}>
                {isLast ? "View Results →" : "Next Request →"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ─── Mission Screen ───────────────────────────────────────────
export default function HealthcareMissionScreen({ navigation }) {
  const { user } = useAuth();

  const [expandedId, setExpandedId] = useState(null);
  // answers me har request ka user decision store hota hai — true = approved, false = denied
  const [answers, setAnswers] = useState({});
  const [score, setScore] = useState(0);
  const [result, setResult] = useState(null);
  const [complete, setComplete] = useState(false);
  const [savedResult, setSavedResult] = useState(null);

  // Score ek hi baar save ho — double save se bachne ke liye
  const savedRef = useRef(false);
  // Result modal padhne ka time milne ke baad complete screen
  const completeTimer = useRef(null);

  const totalRequests = REQUESTS.length;
  const answeredCount = Object.keys(answers).length;
  // Sahi tarah deny kiye gaye requests — kitne records bachaye
  const recordsProtected = REQUESTS.filter(r => !r.approved && answers[r.id] === false).length;
  const denyCount = REQUESTS.filter(r => !r.approved).length;

  useEffect(() => () => clearTimeout(completeTimer.current), []);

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

    // Last request review ho gayi — score save karo
    if (Object.keys(newAnswers).length >= totalRequests) {
      if (user && !savedRef.current) {
        savedRef.current = true;
        saveMissionScore(user.uid, newScore).then(res => {
          setSavedResult(res);
          console.log("Score saved:", res);
        });
      }
      // Result modal padhne ka time do, phir complete screen dikhao
      completeTimer.current = setTimeout(() => setComplete(true), 2500);
    }
  };

  const handleNext = () => {
    clearTimeout(completeTimer.current);
    setResult(null);
    const nextRequest = REQUESTS.find(r => !(r.id in answers));
    if (nextRequest) {
      setExpandedId(nextRequest.id);
    } else {
      setExpandedId(null);
      setComplete(true);
    }
  };

  // ─── Mission Complete ───────────────────────────────────────
  if (complete) {
    const pct = Math.round((score / (totalRequests * 100)) * 100);
    return (
      <SafeAreaView style={styles.completeContainer}>
        <Text style={styles.completeEmoji}>
          {pct >= 75 ? "🏆" : pct >= 50 ? "🥈" : "📚"}
        </Text>
        <Text style={styles.completeTitle}>Mission Complete!</Text>
        <Text style={styles.completeSub}>Healthcare Data Breach</Text>

        <View style={styles.scoreBox}>
          <Text style={styles.scoreValue}>{score}</Text>
          <Text style={styles.scoreLabel}>Points Earned This Mission</Text>
        </View>

        {savedResult?.success && (
          <Text style={styles.savedText}>
            ✅ +{savedResult.pointsEarned} points saved to your profile
          </Text>
        )}

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{pct}%</Text>
            <Text style={styles.statLbl}>Accuracy</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{totalRequests}</Text>
            <Text style={styles.statLbl}>Requests</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{recordsProtected}/{denyCount}</Text>
            <Text style={styles.statLbl}>Records Protected</Text>
          </View>
        </View>

        <View style={[styles.verdictBox, pct >= 75 ? styles.verdictGood : styles.verdictMid]}>
          <Text style={[styles.verdictText, { color: pct >= 75 ? "#22c55e" : "#f59e0b" }]}>
            {pct >= 75
              ? "Excellent! Aap ne HIPAA ke permitted uses aur minimum-necessary dono samajh liye."
              : "Keep practicing — permitted use, minimum-necessary aur authentication teeno check karo."}
          </Text>
        </View>

        <TouchableOpacity
          style={styles.backBtn}
          onPress={() => navigation.goBack()}
        >
          <Text style={styles.backBtnText}>Return to Dashboard</Text>
        </TouchableOpacity>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.container}>

      {/* Result Modal */}
      <ResultModal
        visible={!!result}
        correct={result?.correct}
        request={result?.request}
        isLast={answeredCount >= totalRequests}
        onClose={() => setResult(null)}
        onNext={handleNext}
      />

      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.exitBtn}>← Exit</Text>
        </TouchableOpacity>
        <View style={styles.topCenter}>
          <Text style={styles.topTitle}>🏥 Access Review — Mission 5</Text>
          <Text style={styles.topSub}>Healthcare Data Breach</Text>
        </View>
        <View style={styles.topRight}>
          <Text style={styles.scoreText}>{score} pts</Text>
          <Text style={styles.progressText}>{answeredCount}/{totalRequests}</Text>
        </View>
      </View>

      {/* Progress Bar */}
      <View style={styles.progressBar}>
        <View style={[styles.progressFill, { width: `${(answeredCount / totalRequests) * 100}%` }]} />
      </View>

      <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* Mission hint */}
        <View style={styles.hint}>
          <Text style={styles.hintTitle}>🎯 Aapka Mission</Text>
          <Text style={styles.hintText}>
            Aap hospital ki privacy/compliance officer hain. HIPAA ke sirf 3 permitted uses hain —
            Treatment, Payment aur Healthcare Operations. Har request approve ya deny karni hai,
            aur hamesha minimum-necessary rule yaad rakhna hai.
          </Text>
        </View>

        {/* Request counter */}
        <View style={styles.counterRow}>
          <Text style={styles.counterText}>
            Access Requests ({answeredCount}/{totalRequests} reviewed)
          </Text>
          <View style={styles.dots}>
            {REQUESTS.map(r => (
              <View
                key={r.id}
                style={[styles.dotIndicator,
                  r.id in answers
                    ? (answers[r.id] === r.approved ? styles.dotGood : styles.dotBad)
                    : styles.dotTodo]}
              />
            ))}
          </View>
        </View>

        {/* Request list */}
        {REQUESTS.map(request => {
          const isExpanded = expandedId === request.id;
          const isAnswered = request.id in answers;
          const wasCorrect = isAnswered && answers[request.id] === request.approved;

          return (
            <View
              key={request.id}
              style={[styles.requestCard, isExpanded ? styles.requestCardOpen : null]}
            >
              {/* Request header */}
              <View style={styles.requestHeader}>
                <View style={styles.requestTopRow}>
                  <View style={styles.pendingBadge}>
                    <Text style={styles.pendingText}>PENDING REVIEW</Text>
                  </View>
                  {isAnswered && (
                    <Text style={[styles.answerMark, { color: wasCorrect ? "#22c55e" : "#f87171" }]}>
                      {wasCorrect ? "✓" : "✗"}
                    </Text>
                  )}
                  <Text style={styles.requestTime}>🕒 {request.time}</Text>
                </View>

                <Text style={styles.requesterName}>{request.requester}</Text>
                <Text style={styles.requesterRole}>{request.role} · {request.dept}</Text>

                {/* Patient */}
                <View style={styles.patientBox}>
                  <Text style={styles.patientLabel}>Patient Record</Text>
                  <Text style={styles.patientText}>
                    {request.patient} — {request.patientName}
                  </Text>
                </View>

                {/* Record + reason */}
                <Text style={styles.fieldLabel}>Record Requested</Text>
                <Text style={styles.fieldValue}>{request.record}</Text>

                <Text style={[styles.fieldLabel, { marginTop: 8 }]}>Stated Reason</Text>
                <Text style={styles.fieldValue}>{request.reason}</Text>

                {/* Expand button */}
                {!isExpanded ? (
                  <TouchableOpacity
                    style={styles.expandBtn}
                    onPress={() => toggleExpand(request.id)}
                  >
                    <Text style={styles.expandBtnText}>Show Full Details ▾</Text>
                  </TouchableOpacity>
                ) : (
                  <View style={styles.detailWrap}>
                    {/* Source + auth */}
                    <View style={styles.metaBox}>
                      <Text style={styles.metaLabel}>🌐 Source</Text>
                      <Text style={styles.metaValue}>{request.source}</Text>
                    </View>
                    <View style={styles.metaBox}>
                      <Text style={styles.metaLabel}>🔐 Authentication</Text>
                      <Text style={styles.metaValue}>{request.auth}</Text>
                    </View>

                    {!isAnswered ? (
                      <>
                        <Text style={styles.judgeQuestion}>
                          🤔 Is access request approve ya deny karni hai?
                        </Text>
                        <View style={styles.judgeButtons}>
                          <TouchableOpacity
                            style={styles.approveBtn}
                            onPress={() => handleJudge(true)}
                          >
                            <Text style={styles.approveBtnText}>✓ Approve Access</Text>
                          </TouchableOpacity>
                          <TouchableOpacity
                            style={styles.denyBtn}
                            onPress={() => handleJudge(false)}
                          >
                            <Text style={styles.denyBtnText}>⛔ Deny Access</Text>
                          </TouchableOpacity>
                        </View>
                      </>
                    ) : (
                      <View>
                        <View style={[styles.judgeResult, wasCorrect ? styles.judgeResultGood : styles.judgeResultBad]}>
                          <Text style={[styles.judgeResultText, { color: wasCorrect ? "#22c55e" : "#f87171" }]}>
                            {wasCorrect
                              ? "✅ Sahi faisla! +100 points"
                              : `❌ Galat — ye request ${request.approved ? "approve honi chahiye thi" : "deny honi chahiye thi"}`}
                          </Text>
                        </View>
                        <TouchableOpacity style={styles.nextBtn} onPress={handleNext}>
                          <Text style={styles.nextBtnText}>
                            {answeredCount >= totalRequests ? "View Results →" : "Next Request →"}
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}
                  </View>
                )}
              </View>
            </View>
          );
        })}

        {/* Footer note */}
        <View style={styles.tipBox}>
          <Text style={styles.tipText}>
            💡 Tip: requester achha lage to bhi check karo — requester, device, timing aur patient
            ka link dekhna zaroori hai.
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container:          { flex: 1, backgroundColor: "#0D1117" },

  // Top Bar
  topBar: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: "#161B22", borderBottomWidth: 1,
    borderBottomColor: "#30363D", paddingHorizontal: 16, paddingVertical: 12,
  },
  exitBtn:            { color: "#8B949E", fontSize: 14, fontWeight: "500" },
  topCenter:          { flex: 1, alignItems: "center" },
  topTitle:           { color: "#FFFFFF", fontSize: 13, fontWeight: "700" },
  topSub:             { color: "#8B949E", fontSize: 11, marginTop: 1 },
  topRight:           { alignItems: "flex-end" },
  scoreText:          { color: "#06B6D4", fontSize: 13, fontWeight: "700" },
  progressText:       { color: "#8B949E", fontSize: 11 },

  // Progress Bar
  progressBar:        { height: 3, backgroundColor: "#30363D" },
  progressFill:       { height: 3, backgroundColor: "#06B6D4" },

  // Scroll
  scroll:             { flex: 1, paddingBottom: 24 },

  // Hint
  hint: {
    backgroundColor: "rgba(245,158,11,0.1)", borderWidth: 1,
    borderColor: "rgba(245,158,11,0.3)", borderRadius: 10,
    margin: 12, marginBottom: 8, padding: 12,
  },
  hintTitle:          { color: "#f59e0b", fontSize: 13, fontWeight: "600", marginBottom: 4 },
  hintText:           { color: "#8B949E", fontSize: 12, lineHeight: 18 },

  // Request counter
  counterRow: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    marginHorizontal: 12, marginBottom: 10,
  },
  counterText:        { color: "#FFFFFF", fontSize: 13, fontWeight: "600" },
  dots:               { flexDirection: "row", gap: 6 },
  dotIndicator:       { width: 8, height: 8, borderRadius: 4 },
  dotGood:            { backgroundColor: "#4ade80" },
  dotBad:             { backgroundColor: "#f87171" },
  dotTodo:            { backgroundColor: "#30363D" },

  // Request card
  requestCard: {
    backgroundColor: "#161B22", borderRadius: 12, borderWidth: 1,
    borderColor: "#30363D", marginHorizontal: 12, marginBottom: 10,
    overflow: "hidden",
  },
  requestCardOpen:    { borderColor: "#06B6D4" },
  requestHeader:      { padding: 12 },
  requestTopRow:      { flexDirection: "row", alignItems: "center", gap: 8 },
  pendingBadge: {
    borderWidth: 1, borderColor: "rgba(6,182,212,0.3)",
    backgroundColor: "rgba(6,182,212,0.1)", borderRadius: 4,
    paddingHorizontal: 6, paddingVertical: 2,
  },
  pendingText:        { color: "#06B6D4", fontSize: 9, fontWeight: "700", letterSpacing: 0.5 },
  answerMark:         { fontSize: 13, fontWeight: "700" },
  requestTime:        { color: "#8B949E", fontSize: 11, marginLeft: "auto" },

  requesterName:      { color: "#FFFFFF", fontSize: 14, fontWeight: "700", marginTop: 8 },
  requesterRole:      { color: "#8B949E", fontSize: 11, marginTop: 2 },

  patientBox: {
    backgroundColor: "#0D1117", borderWidth: 1, borderColor: "#30363D",
    borderRadius: 8, padding: 10, marginTop: 10,
  },
  patientLabel:       { color: "#8B949E", fontSize: 10, marginBottom: 3 },
  patientText:        { color: "#E6EDF3", fontSize: 13, fontWeight: "600" },

  fieldLabel:         { color: "#8B949E", fontSize: 10, marginTop: 10, marginBottom: 3 },
  fieldValue:         { color: "#E6EDF3", fontSize: 12, lineHeight: 17 },

  expandBtn: {
    marginTop: 12, backgroundColor: "#0D1117", borderWidth: 1,
    borderColor: "#30363D", borderRadius: 8,
    paddingVertical: 10, alignItems: "center",
  },
  expandBtnText:      { color: "#8B949E", fontSize: 12, fontWeight: "500" },

  // Expanded detail
  detailWrap: {
    marginTop: 12, paddingTop: 12, borderTopWidth: 1, borderTopColor: "#30363D",
  },
  metaBox: {
    backgroundColor: "#0D1117", borderRadius: 8,
    padding: 10, marginBottom: 8,
  },
  metaLabel:          { color: "#8B949E", fontSize: 10, marginBottom: 3 },
  metaValue:          { color: "#E6EDF3", fontSize: 12 },

  // Judge buttons
  judgeQuestion:      { color: "#FFFFFF", fontSize: 13, fontWeight: "600", textAlign: "center", marginTop: 10, marginBottom: 10 },
  judgeButtons:       { gap: 10 },
  approveBtn: {
    backgroundColor: "rgba(34,197,94,0.1)", borderWidth: 1,
    borderColor: "rgba(34,197,94,0.3)", borderRadius: 10,
    paddingVertical: 12, alignItems: "center",
  },
  approveBtnText:     { color: "#22C55E", fontSize: 13, fontWeight: "600" },
  denyBtn: {
    backgroundColor: "rgba(239,68,68,0.1)", borderWidth: 1,
    borderColor: "rgba(239,68,68,0.3)", borderRadius: 10,
    paddingVertical: 12, alignItems: "center",
  },
  denyBtnText:        { color: "#F87171", fontSize: 13, fontWeight: "600" },

  judgeResult: {
    borderWidth: 1, borderRadius: 10, padding: 10, marginTop: 10,
  },
  judgeResultGood:    { backgroundColor: "rgba(34,197,94,0.1)", borderColor: "rgba(34,197,94,0.3)" },
  judgeResultBad:     { backgroundColor: "rgba(239,68,68,0.1)", borderColor: "rgba(239,68,68,0.3)" },
  judgeResultText:    { fontSize: 12, lineHeight: 18, textAlign: "center", fontWeight: "500" },
  nextBtn: {
    marginTop: 10, backgroundColor: "#06B6D4",
    borderRadius: 10, paddingVertical: 11, alignItems: "center",
  },
  nextBtnText:        { color: "#000", fontSize: 13, fontWeight: "600" },

  // Tip box
  tipBox: {
    marginHorizontal: 12, marginBottom: 16, padding: 12,
    backgroundColor: "#161B22", borderRadius: 10,
    borderWidth: 1, borderColor: "#30363D",
  },
  tipText:            { color: "#8B949E", fontSize: 11, lineHeight: 17 },

  // Modal
  modalOverlay: {
    flex: 1, backgroundColor: "rgba(0,0,0,0.8)",
    justifyContent: "center", alignItems: "center", padding: 20,
  },
  modalCard: {
    backgroundColor: "#161B22", borderRadius: 20,
    borderWidth: 1, borderColor: "#30363D", padding: 22, width: "100%",
  },
  modalIcon:          { fontSize: 44, textAlign: "center", marginBottom: 8 },
  modalTitle:         { color: "#FFFFFF", fontSize: 19, fontWeight: "700", textAlign: "center" },
  modalSub:           { color: "#f87171", fontSize: 13, textAlign: "center", marginTop: 4 },
  modalPoints:        { color: "#22C55E", fontSize: 14, textAlign: "center", marginTop: 4 },
  approvedBox: {
    backgroundColor: "rgba(34,197,94,0.1)", borderWidth: 1,
    borderColor: "rgba(34,197,94,0.3)", borderRadius: 10,
    padding: 12, marginTop: 14,
  },
  approvedTitle:      { color: "#22C55E", fontSize: 13, fontWeight: "600", marginBottom: 6 },
  deniedBox: {
    backgroundColor: "rgba(239,68,68,0.1)", borderWidth: 1,
    borderColor: "rgba(239,68,68,0.3)", borderRadius: 10,
    padding: 12, marginTop: 14,
  },
  deniedTitle:        { color: "#F87171", fontSize: 13, fontWeight: "600", marginBottom: 6 },
  clueItem:           { color: "#E6EDF3", fontSize: 12, lineHeight: 19 },
  modalButtons:       { flexDirection: "row", gap: 10, marginTop: 16 },
  modalBtnSecondary: {
    flex: 1, borderWidth: 1, borderColor: "#30363D",
    borderRadius: 10, paddingVertical: 12, alignItems: "center",
  },
  modalBtnSecondaryText: { color: "#8B949E", fontSize: 12 },
  modalBtnPrimary: {
    flex: 1, backgroundColor: "#06B6D4",
    borderRadius: 10, paddingVertical: 12, alignItems: "center",
  },
  modalBtnPrimaryText: { color: "#000", fontSize: 12, fontWeight: "600" },

  // Complete screen
  completeContainer: {
    flex: 1, backgroundColor: "#0D1117",
    alignItems: "center", justifyContent: "center", padding: 24,
  },
  completeEmoji:      { fontSize: 64, marginBottom: 16 },
  completeTitle:      { color: "#FFFFFF", fontSize: 24, fontWeight: "700" },
  completeSub:        { color: "#8B949E", fontSize: 14, marginTop: 4, marginBottom: 24 },
  scoreBox: {
    backgroundColor: "#161B22", borderRadius: 16,
    borderWidth: 1, borderColor: "#30363D",
    padding: 24, alignItems: "center", width: "100%", marginBottom: 16,
  },
  scoreValue:         { color: "#06B6D4", fontSize: 48, fontWeight: "700" },
  scoreLabel:         { color: "#8B949E", fontSize: 13, marginTop: 4 },
  savedText:          { color: "#22c55e", fontSize: 13, marginBottom: 16 },
  statsRow:           { flexDirection: "row", gap: 12, marginBottom: 16, width: "100%" },
  statBox: {
    flex: 1, backgroundColor: "#161B22", borderRadius: 12,
    borderWidth: 1, borderColor: "#30363D",
    padding: 14, alignItems: "center",
  },
  statVal:            { color: "#FFFFFF", fontSize: 20, fontWeight: "700" },
  statLbl:            { color: "#8B949E", fontSize: 11, marginTop: 2 },
  verdictBox: {
    width: "100%", borderRadius: 10, borderWidth: 1,
    padding: 12, marginBottom: 16,
  },
  verdictGood:        { backgroundColor: "rgba(34,197,94,0.1)", borderColor: "rgba(34,197,94,0.3)" },
  verdictMid:         { backgroundColor: "rgba(245,158,11,0.1)", borderColor: "rgba(245,158,11,0.3)" },
  verdictText:        { fontSize: 12, lineHeight: 18, textAlign: "center" },
  backBtn: {
    width: "100%", backgroundColor: "#06B6D4",
    borderRadius: 12, paddingVertical: 16, alignItems: "center",
  },
  backBtnText:        { color: "#000", fontSize: 16, fontWeight: "600" },
});
