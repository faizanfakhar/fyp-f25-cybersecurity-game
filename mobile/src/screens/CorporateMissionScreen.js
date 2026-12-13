// ============================================================
// src/screens/CorporateMissionScreen.js
// Mission 3 — Corporate Network Breach (Mobile)
// Dark SIEM console — analyst breached network ke log events triage karta hai
// ============================================================

import { useState, useRef, useEffect } from "react";
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, SafeAreaView, Modal,
} from "react-native";

import { useAuth } from "../context/AuthContext";
import { saveMissionScore } from "../services/scoreService";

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
  info:     { label: "INFO",     text: "#60a5fa", bg: "rgba(59,130,246,0.1)",  border: "rgba(59,130,246,0.3)" },
  warning:  { label: "WARNING",  text: "#f59e0b", bg: "rgba(245,158,11,0.1)",  border: "rgba(245,158,11,0.3)" },
  critical: { label: "CRITICAL", text: "#f87171", bg: "rgba(239,68,68,0.1)",   border: "rgba(239,68,68,0.3)" },
};

// ─── Event Type Icons ─────────────────────────────────────────
const TYPE_ICONS = {
  "DNS Query": "🌐",
  "Auth Failure": "🔑",
  "Auth Success": "🔑",
  "Firewall Allow": "🛡️",
  "Firewall Block": "🚧",
  "Endpoint Process": "⚡",
  "File System": "📁",
};

// ─── Result Modal ────────────────────────────────────────────
function ResultModal({ visible, correct, event, isLast, onClose, onNext }) {
  if (!event) return null;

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
              Ye event {event.suspicious ? "suspicious tha" : "bilkul normal tha"}
            </Text>
          )}

          {event.suspicious ? (
            <View style={styles.cluesBox}>
              <Text style={styles.cluesTitle}>🚨 Is event me kya galat tha:</Text>
              {event.clues.map((clue, i) => (
                <Text key={i} style={styles.clueItem}>• {clue}</Text>
              ))}
            </View>
          ) : (
            <View style={styles.legitimateBox}>
              <Text style={styles.legitimateTitle}>✅ Ye event benign tha kyunki:</Text>
              <Text style={styles.clueItem}>• {event.reason}</Text>
            </View>
          )}

          <View style={styles.modalButtons}>
            <TouchableOpacity style={styles.modalBtnSecondary} onPress={onClose}>
              <Text style={styles.modalBtnSecondaryText}>Re-check Event</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.modalBtnPrimary} onPress={onNext}>
              <Text style={styles.modalBtnPrimaryText}>
                {isLast ? "View Results →" : "Next Event →"}
              </Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ─── Mission Screen ───────────────────────────────────────────
export default function CorporateMissionScreen({ navigation }) {
  const { user } = useAuth();

  const [expandedId, setExpandedId] = useState(null);
  // answers me har event ka user decision store hota hai — true = flagged, false = benign
  const [answers, setAnswers] = useState({});
  const [score, setScore] = useState(0);
  const [result, setResult] = useState(null);
  const [complete, setComplete] = useState(false);
  const [savedResult, setSavedResult] = useState(null);

  // Score ek hi baar save ho — double save se bachne ke liye
  const savedRef = useRef(false);
  // Result modal padhne ka time milne ke baad complete screen
  const completeTimer = useRef(null);

  const totalEvents = EVENTS.length;
  const answeredCount = Object.keys(answers).length;
  const threatCount = EVENTS.filter(e => e.suspicious).length;
  // Real threats jo user ne flag nahi kiye — kitne chhoot gaye
  const threatsMissed = EVENTS.filter(e => e.suspicious && !answers[e.id]).length;
  // Benign events jo user ne ghalat se flag kar diye
  const falseAlarms = EVENTS.filter(e => !e.suspicious && answers[e.id]).length;
  // Jo real threats user ne sahi flag kiye
  const threatsFound = EVENTS.filter(e => e.suspicious && answers[e.id]).length;

  useEffect(() => () => clearTimeout(completeTimer.current), []);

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

    // Last event judge ho gaya — score save karo
    if (Object.keys(newAnswers).length >= totalEvents) {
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
    const nextEvent = EVENTS.find(e => !(e.id in answers));
    if (nextEvent) {
      setExpandedId(nextEvent.id);
    } else {
      setExpandedId(null);
      setComplete(true);
    }
  };

  // ─── Mission Complete ───────────────────────────────────────
  if (complete) {
    const pct = Math.round((score / (totalEvents * 100)) * 100);
    return (
      <SafeAreaView style={styles.completeContainer}>
        <Text style={styles.completeEmoji}>
          {pct >= 75 ? "🏆" : pct >= 50 ? "🥈" : "📚"}
        </Text>
        <Text style={styles.completeTitle}>Mission Complete!</Text>
        <Text style={styles.completeSub}>Corporate Network Breach</Text>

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
            <Text style={styles.statVal}>{totalEvents}</Text>
            <Text style={styles.statLbl}>Events</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{threatsFound}/{threatCount}</Text>
            <Text style={styles.statLbl}>Threats Found</Text>
          </View>
        </View>

        <View style={styles.statsRow}>
          <View style={[styles.statBox, styles.statBoxRed]}>
            <Text style={[styles.statVal, { color: "#f87171" }]}>{threatsMissed}</Text>
            <Text style={styles.statLbl}>Threats Missed</Text>
          </View>
          <View style={[styles.statBox, styles.statBoxYellow]}>
            <Text style={[styles.statVal, { color: "#f59e0b" }]}>{falseAlarms}</Text>
            <Text style={styles.statLbl}>False Alarms</Text>
          </View>
        </View>

        <View style={[styles.verdictBox, pct >= 75 ? styles.verdictGood : styles.verdictMid]}>
          <Text style={[styles.verdictText, { color: pct >= 75 ? "#22c55e" : "#f59e0b" }]}>
            {pct >= 75
              ? "Excellent! You triaged the SIEM alerts like a senior SOC analyst."
              : "Keep practicing — alert timeline patterns se hi asli threat pehchan aati hai."}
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
        event={result?.event}
        isLast={answeredCount >= totalEvents}
        onClose={() => setResult(null)}
        onNext={handleNext}
      />

      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.exitBtn}>← Exit</Text>
        </TouchableOpacity>
        <View style={styles.topCenter}>
          <Text style={styles.topTitle}>🛰️ SOC Triage — Mission 3</Text>
          <Text style={styles.topSub}>Corporate Network Breach</Text>
        </View>
        <View style={styles.topRight}>
          <Text style={styles.scoreText}>{score} pts</Text>
          <Text style={styles.progressText}>{answeredCount}/{totalEvents}</Text>
        </View>
      </View>

      {/* Progress Bar */}
      <View style={styles.progressBar}>
        <View style={[styles.progressFill, { width: `${(answeredCount / totalEvents) * 100}%` }]} />
      </View>

      <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* Mission hint */}
        <View style={styles.hint}>
          <Text style={styles.hintTitle}>🎯 Aapka Mission</Text>
          <Text style={styles.hintText}>
            You are the SOC analyst. Har log event kholo aur decide karo — 🚩 Flag as Suspicious
            ya ✓ Mark as Benign. Har sahi faislay ke 100 points milte hain. Timeline aur source IP
            dekhna sabse zaroori hai.
          </Text>
        </View>

        {/* Event counter */}
        <View style={styles.counterRow}>
          <Text style={styles.counterText}>
            Log Events ({answeredCount}/{totalEvents} triaged)
          </Text>
          <View style={styles.dots}>
            {EVENTS.map(e => (
              <View
                key={e.id}
                style={[styles.dotIndicator,
                  e.id in answers
                    ? (answers[e.id] === e.suspicious ? styles.dotGood : styles.dotBad)
                    : styles.dotTodo]}
              />
            ))}
          </View>
        </View>

        {/* Event list */}
        {EVENTS.map(event => {
          const sev = SEVERITY[event.severity] || SEVERITY.info;
          const isExpanded = expandedId === event.id;
          const isAnswered = event.id in answers;
          const wasCorrect = isAnswered && answers[event.id] === event.suspicious;

          return (
            <View
              key={event.id}
              style={[styles.eventCard, isExpanded ? styles.eventCardOpen : null]}
            >
              {/* Card header — tap to expand */}
              <TouchableOpacity style={styles.eventHeader} onPress={() => toggleExpand(event.id)}>
                <View style={styles.eventHeaderTop}>
                  <View style={[styles.sevBadge, { backgroundColor: sev.bg, borderColor: sev.border }]}>
                    <Text style={[styles.sevText, { color: sev.text }]}>{sev.label}</Text>
                  </View>
                  <Text style={styles.eventIcon}>{TYPE_ICONS[event.type] || "⚙️"}</Text>
                  <Text style={styles.eventType}>{event.type}</Text>
                  <Text style={styles.eventTime}>{event.time}</Text>
                </View>

                <Text style={styles.eventSummary}>{event.summary}</Text>

                <View style={styles.eventMeta}>
                  <Text style={styles.eventMetaText}>🌐 {event.source}</Text>
                  <Text style={styles.eventMetaText}>👤 {event.user}</Text>
                  {isAnswered && (
                    <Text style={[styles.eventMetaText, { color: wasCorrect ? "#22c55e" : "#f87171" }]}>
                      {wasCorrect ? "✓ Sahi" : "✗ Galat"}
                    </Text>
                  )}
                </View>
              </TouchableOpacity>

              {/* Expanded detail */}
              {isExpanded && (
                <View style={styles.eventDetail}>
                  <Text style={styles.eventDetailText}>{event.detail}</Text>

                  {!isAnswered ? (
                    <>
                      <Text style={styles.judgeQuestion}>
                        🚨 Kya ye event suspicious hai?
                      </Text>
                      <View style={styles.judgeButtons}>
                        <TouchableOpacity
                          style={styles.flagBtn}
                          onPress={() => handleJudge(true)}
                        >
                          <Text style={styles.flagBtnText}>🚩 Flag as Suspicious</Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={styles.benignBtn}
                          onPress={() => handleJudge(false)}
                        >
                          <Text style={styles.benignBtnText}>✓ Mark as Benign</Text>
                        </TouchableOpacity>
                      </View>
                    </>
                  ) : (
                    <View>
                      <View style={[styles.judgeResult, wasCorrect ? styles.judgeResultGood : styles.judgeResultBad]}>
                        <Text style={[styles.judgeResultText, { color: wasCorrect ? "#22c55e" : "#f87171" }]}>
                          {wasCorrect
                            ? "✅ Sahi faisla! +100 points"
                            : `❌ Galat — ye event ${event.suspicious ? "suspicious tha" : "benign tha"}`}
                        </Text>
                      </View>
                      <TouchableOpacity style={styles.nextBtn} onPress={handleNext}>
                        <Text style={styles.nextBtnText}>
                          {answeredCount >= totalEvents ? "View Results →" : "Next Event →"}
                        </Text>
                      </TouchableOpacity>
                    </View>
                  )}
                </View>
              )}
            </View>
          );
        })}

        {/* Footer note */}
        <View style={styles.tipBox}>
          <Text style={styles.tipText}>
            💡 Tip: same source IP ya same host multiple events me dikhe to pattern banata hai —
            wahi asli attack ka nishani hai.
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

  // Event counter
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

  // Event card
  eventCard: {
    backgroundColor: "#161B22", borderRadius: 12, borderWidth: 1,
    borderColor: "#30363D", marginHorizontal: 12, marginBottom: 10,
    overflow: "hidden",
  },
  eventCardOpen:      { borderColor: "#06B6D4" },
  eventHeader:        { padding: 12 },
  eventHeaderTop:     { flexDirection: "row", alignItems: "center", gap: 6 },
  sevBadge: {
    borderWidth: 1, borderRadius: 4, paddingHorizontal: 6,
    paddingVertical: 2,
  },
  sevText:            { fontSize: 9, fontWeight: "700", letterSpacing: 0.5 },
  eventIcon:          { fontSize: 13 },
  eventType:          { color: "#FFFFFF", fontSize: 13, fontWeight: "600", flex: 1 },
  eventTime:          { color: "#8B949E", fontSize: 11, fontVariant: ["tabular-nums"] },
  eventSummary:       { color: "#E6EDF3", fontSize: 12, marginTop: 6, lineHeight: 17 },
  eventMeta:          { flexDirection: "row", gap: 12, marginTop: 6 },
  eventMetaText:      { color: "#8B949E", fontSize: 10 },

  // Event detail
  eventDetail: {
    borderTopWidth: 1, borderTopColor: "#30363D",
    paddingHorizontal: 12, paddingTop: 12, paddingBottom: 12,
  },
  eventDetailText:    { color: "#E6EDF3", fontSize: 12, lineHeight: 19 },

  // Judge buttons
  judgeQuestion:      { color: "#FFFFFF", fontSize: 13, fontWeight: "600", textAlign: "center", marginTop: 12, marginBottom: 10 },
  judgeButtons:       { gap: 10 },
  flagBtn: {
    backgroundColor: "rgba(239,68,68,0.1)", borderWidth: 1,
    borderColor: "rgba(239,68,68,0.3)", borderRadius: 10,
    paddingVertical: 12, alignItems: "center",
  },
  flagBtnText:        { color: "#F87171", fontSize: 13, fontWeight: "600" },
  benignBtn: {
    backgroundColor: "rgba(34,197,94,0.1)", borderWidth: 1,
    borderColor: "rgba(34,197,94,0.3)", borderRadius: 10,
    paddingVertical: 12, alignItems: "center",
  },
  benignBtnText:      { color: "#22C55E", fontSize: 13, fontWeight: "600" },

  judgeResult: {
    borderWidth: 1, borderRadius: 10, padding: 10, marginTop: 12,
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
  cluesBox: {
    backgroundColor: "rgba(239,68,68,0.1)", borderWidth: 1,
    borderColor: "rgba(239,68,68,0.3)", borderRadius: 10,
    padding: 12, marginTop: 14,
  },
  cluesTitle:         { color: "#F87171", fontSize: 13, fontWeight: "600", marginBottom: 6 },
  clueItem:           { color: "#E6EDF3", fontSize: 12, lineHeight: 19 },
  legitimateBox: {
    backgroundColor: "rgba(34,197,94,0.1)", borderWidth: 1,
    borderColor: "rgba(34,197,94,0.3)", borderRadius: 10,
    padding: 12, marginTop: 14,
  },
  legitimateTitle:    { color: "#22C55E", fontSize: 13, fontWeight: "600", marginBottom: 6 },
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
  statsRow:           { flexDirection: "row", gap: 12, marginBottom: 12, width: "100%" },
  statBox: {
    flex: 1, backgroundColor: "#161B22", borderRadius: 12,
    borderWidth: 1, borderColor: "#30363D",
    padding: 14, alignItems: "center",
  },
  statBoxRed:         { backgroundColor: "rgba(239,68,68,0.1)", borderColor: "rgba(239,68,68,0.3)" },
  statBoxYellow:      { backgroundColor: "rgba(245,158,11,0.1)", borderColor: "rgba(245,158,11,0.3)" },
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
