// ============================================================
// src/screens/BankingMissionScreen.js
// Mission 2 — Fake Banking Portal Detection (Mobile)
// Looks like a real browser showing a banking website
// ============================================================

import { useState, useRef, useEffect } from "react";
import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, SafeAreaView, TextInput, Modal,
  KeyboardAvoidingView, Platform,
} from "react-native";

import { useAuth } from "../context/AuthContext";
import { saveMissionScore } from "../services/scoreService";

// ─── Portal Scenarios ─────────────────────────────────────────
const SCENARIOS = [
  {
    id: 1, isFake: true,
    bankName: "Ravi Bank",
    url: "https://ravi-secure-login.xyz/account/signin",
    ssl: false, sslText: "Not Secure",
    pageTitle: "Ravi Bank Internet Banking - Secure Login",
    logoColor: "#006400",
    welcomeText: "Welcome to Ravi Bank Internet Banking",
    subText: "Please enter your credentials to access your account",
    fields: ["Customer ID", "Password", "PIN"],
    notice: "⚠️ Your account has been temporarily suspended. Login immediately to restore access.",
    footer: "© 2024 Ravi Bank Pakistan. All Rights Reserved.",
    clues: [
      "URL domain is 'ravi-secure-login.xyz' — not the official 'ravibank.pk'",
      "No SSL certificate — shows 'Not Secure' in browser",
      "Asks for PIN along with password — real banks don't do this",
      "Creates urgency with 'account suspended' message",
    ],
  },
  {
    id: 2, isFake: false,
    bankName: "Shalimar Bank",
    url: "https://www.shalimarbank.pk/internet-banking/login",
    ssl: true, sslText: "Secure",
    pageTitle: "Shalimar Bank - Internet Banking Login",
    logoColor: "#1B4F72",
    welcomeText: "Shalimar Bank Internet Banking",
    subText: "Secure login to your account",
    fields: ["User ID", "Password"],
    notice: null,
    footer: "© 2024 Shalimar Bank Limited. All Rights Reserved.",
    clues: [],
  },
  {
    id: 3, isFake: true,
    bankName: "Margalla Bank",
    url: "http://margalla-banking-secure.pk.net/login/verify",
    ssl: false, sslText: "Not Secure",
    pageTitle: "Margalla Bank - Urgent Account Verification Required",
    logoColor: "#8B0000",
    welcomeText: "Margalla Bank Internet Banking - Account Verification",
    subText: "Verify your account to avoid suspension",
    fields: ["Account Number", "Password", "CNIC Number", "OTP"],
    notice: "🔴 URGENT: Your account will be blocked in 24 hours. Verify now!",
    footer: "© Margalla Bank Verification Portal 2024",
    clues: [
      "URL uses HTTP not HTTPS — completely insecure",
      "Domain is 'margalla-banking-secure.pk.net' — not the official 'margallabank.pk'",
      "Asks for CNIC number — banks never ask for this online",
      "Extremely urgent language designed to panic users",
    ],
  },
  {
    id: 4, isFake: false,
    bankName: "Chenab Bank",
    url: "https://www.chenabbank.pk/internet-banking/login",
    ssl: true, sslText: "Secure",
    pageTitle: "Chenab Bank Limited - Internet Banking",
    logoColor: "#00008B",
    welcomeText: "Chenab Bank Internet Banking",
    subText: "Please enter your login credentials",
    fields: ["User ID", "Password"],
    notice: null,
    footer: "© 2024 Chenab Bank Limited.",
    clues: [],
  },
  {
    id: 5, isFake: true,
    bankName: "Kohsar Bank",
    url: "https://kohsar-account-verify.com/secure/login.php",
    ssl: true, sslText: "Secure",
    pageTitle: "Kohsar Bank - Account Security Update Required",
    logoColor: "#006400",
    welcomeText: "Kohsar Bank Internet Banking - Security Update",
    subText: "Update your security details to continue",
    fields: ["Username", "Password", "ATM Card Number", "Card PIN"],
    notice: "Your account security needs to be updated. Enter your card details below.",
    footer: "© Kohsar Bank Security Department 2024",
    clues: [
      "Domain is 'kohsar-account-verify.com' — not the official 'kohsarbank.pk'",
      "Asks for ATM card number and PIN — never give this online",
      "Even though SSL is present, the domain is wrong",
      "Requests card details that legitimate banks never ask for online",
    ],
  },
];

// ─── Browser Chrome ───────────────────────────────────────────
function BrowserBar({ scenario }) {
  return (
    <View style={styles.browserBar}>
      {/* Window controls */}
      <View style={styles.windowDots}>
        <View style={[styles.dot, { backgroundColor: "#ef4444" }]} />
        <View style={[styles.dot, { backgroundColor: "#f59e0b" }]} />
        <View style={[styles.dot, { backgroundColor: "#22c55e" }]} />
      </View>

      {/* URL bar */}
      <View style={styles.urlBar}>
        <Text style={styles.urlIcon}>{scenario.ssl ? "🔒" : "⚠️"}</Text>
        <Text style={[styles.sslText, { color: scenario.ssl ? "#4ade80" : "#f87171" }]}>
          {scenario.sslText}
        </Text>
        <Text style={styles.urlText} numberOfLines={1}>{scenario.url}</Text>
      </View>

      <Text style={styles.browserIcon}>🔄</Text>
    </View>
  );
}

// ─── Bank Portal ──────────────────────────────────────────────
function BankPortal({ scenario }) {
  const [showPass, setShowPass] = useState(false);
  const [values, setValues]     = useState({});

  const isSecret = (field) => {
    const f = field.toLowerCase();
    return f.includes("password") || f.includes("pin");
  };

  return (
    <View style={styles.portal}>
      {/* Bank header */}
      <View style={[styles.portalHeader, { backgroundColor: scenario.logoColor }]}>
        <View style={styles.portalLogo}>
          <Text style={styles.portalLogoText}>🏦</Text>
        </View>
        <View style={styles.portalHeaderText}>
          <Text style={styles.portalBankName} numberOfLines={1}>{scenario.bankName}</Text>
          <Text style={styles.portalHeaderSub}>Internet Banking</Text>
        </View>
        <Text style={[styles.portalSsl, { color: scenario.ssl ? "#86efac" : "#fca5a5" }]}>
          {scenario.ssl ? "🔒 Secured" : "⚠️ Not Secured"}
        </Text>
      </View>

      {/* Page title tab */}
      <View style={styles.tabBar}>
        <View style={styles.tab}>
          <Text style={styles.tabIcon}>🏦</Text>
          <Text style={styles.tabTitle} numberOfLines={1}>{scenario.pageTitle}</Text>
        </View>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={60}
      >
        {/* Urgent notice */}
        {scenario.notice && (
          <View style={styles.noticeBox}>
            <Text style={styles.noticeText}>{scenario.notice}</Text>
          </View>
        )}

        <Text style={styles.portalWelcome}>{scenario.welcomeText}</Text>
        <Text style={styles.portalSub}>{scenario.subText}</Text>

        {/* Form fields */}
        {scenario.fields.map((field, idx) => (
          <View key={idx} style={styles.fieldWrap}>
            <Text style={styles.fieldLabel}>{field}</Text>
            <View style={styles.fieldBox}>
              <TextInput
                style={styles.fieldInput}
                placeholder={`Enter your ${field}`}
                placeholderTextColor="#9ca3af"
                secureTextEntry={isSecret(field) && !showPass}
                autoCapitalize="none"
                autoCorrect={false}
                value={values[field] || ""}
                onChangeText={(text) => setValues(v => ({ ...v, [field]: text }))}
              />
              {isSecret(field) && (
                <TouchableOpacity
                  style={styles.eyeBtn}
                  onPress={() => setShowPass(!showPass)}
                >
                  <Text style={styles.eyeIcon}>{showPass ? "🙈" : "👁️"}</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>
        ))}

        {/* Login button */}
        <TouchableOpacity
          style={[styles.loginBtn, { backgroundColor: scenario.logoColor }]}
          onPress={() => {}}
          activeOpacity={0.8}
        >
          <Text style={styles.loginBtnText}>Login to Account</Text>
        </TouchableOpacity>

        <View style={styles.portalLinks}>
          <Text style={styles.portalLink}>Forgot Password?</Text>
          <Text style={styles.portalLink}>Register Now</Text>
        </View>
      </KeyboardAvoidingView>

      {/* Footer */}
      <View style={styles.portalFooter}>
        <Text style={styles.portalFooterText}>{scenario.footer}</Text>
      </View>
    </View>
  );
}

// ─── Result Modal ────────────────────────────────────────────
function ResultModal({ visible, correct, scenario, onClose, onNext }) {
  if (!scenario) return null;

  return (
    <Modal visible={visible} transparent animationType="fade">
      <View style={styles.modalOverlay}>
        <View style={styles.modalCard}>
          <Text style={styles.modalIcon}>{correct ? "✅" : "❌"}</Text>
          <Text style={styles.modalTitle}>{correct ? "Correct! 🎉" : "Incorrect!"}</Text>
          {!correct && (
            <Text style={styles.modalSub}>
              This was a {scenario.isFake ? "fake" : "legitimate"} banking portal
            </Text>
          )}
          {correct && <Text style={styles.modalPoints}>+100 points earned</Text>}

          {scenario.isFake ? (
            <View style={styles.cluesBox}>
              <Text style={styles.cluesTitle}>🚨 Red Flags:</Text>
              {scenario.clues.map((clue, i) => (
                <Text key={i} style={styles.clueItem}>• {clue}</Text>
              ))}
            </View>
          ) : (
            <View style={styles.legitimateBox}>
              <Text style={styles.legitimateTitle}>✅ Legitimate because:</Text>
              <Text style={styles.clueItem}>• Official bank domain</Text>
              <Text style={styles.clueItem}>• Valid SSL certificate</Text>
              <Text style={styles.clueItem}>• Only asks for User ID and Password</Text>
              <Text style={styles.clueItem}>• No urgency or pressure tactics</Text>
            </View>
          )}

          <View style={styles.modalButtons}>
            <TouchableOpacity style={styles.modalBtnSecondary} onPress={onClose}>
              <Text style={styles.modalBtnSecondaryText}>Inspect Again</Text>
            </TouchableOpacity>
            <TouchableOpacity style={styles.modalBtnPrimary} onPress={onNext}>
              <Text style={styles.modalBtnPrimaryText}>Next Portal →</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

// ─── Mission Screen ───────────────────────────────────────────
export default function BankingMissionScreen({ navigation }) {
  const { user } = useAuth();

  const [currentIdx, setCurrentIdx] = useState(0);
  const [answered,   setAnswered]   = useState([]);
  const [score,      setScore]      = useState(0);
  const [result,     setResult]     = useState(null);
  const [complete,   setComplete]   = useState(false);

  // Score ek hi baar save ho — double save se bachne ke liye
  const savedRef = useRef(false);
  // Result modal padhne ka time milne ke baad complete screen
  const completeTimer = useRef(null);

  const scenario = SCENARIOS[currentIdx];

  useEffect(() => () => clearTimeout(completeTimer.current), []);

  const handleJudge = (isFake) => {
    const correct   = isFake === scenario.isFake;
    const newScore  = correct ? score + 100 : score;
    if (correct) setScore(newScore);

    const newAnswered = [...answered, scenario.id];
    setAnswered(newAnswered);
    setResult({ correct, scenario });

    // Last portal judge ho gaya — score save karo
    if (newAnswered.length >= SCENARIOS.length) {
      if (user && !savedRef.current) {
        savedRef.current = true;
        saveMissionScore(user.uid, newScore).then(res => {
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
    if (currentIdx + 1 >= SCENARIOS.length) {
      setComplete(true);
    } else {
      setCurrentIdx(i => i + 1);
    }
  };

  // ─── Mission Complete ───────────────────────────────────────
  if (complete) {
    const pct = Math.round((score / (SCENARIOS.length * 100)) * 100);
    return (
      <SafeAreaView style={styles.completeContainer}>
        <Text style={styles.completeEmoji}>
          {pct >= 80 ? "🏆" : pct >= 60 ? "🥈" : "📚"}
        </Text>
        <Text style={styles.completeTitle}>Mission Complete!</Text>
        <Text style={styles.completeSub}>Fake Banking Portal Detection</Text>

        <View style={styles.scoreBox}>
          <Text style={styles.scoreValue}>{score}</Text>
          <Text style={styles.scoreLabel}>Points Earned This Mission</Text>
        </View>

        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{pct}%</Text>
            <Text style={styles.statLbl}>Accuracy</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{SCENARIOS.length}</Text>
            <Text style={styles.statLbl}>Portals</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statVal}>{SCENARIOS.filter(s => s.isFake).length}</Text>
            <Text style={styles.statLbl}>Fake Sites</Text>
          </View>
        </View>

        <View style={[styles.verdictBox, pct >= 80 ? styles.verdictGood : styles.verdictMid]}>
          <Text style={[styles.verdictText, { color: pct >= 80 ? "#22c55e" : "#f59e0b" }]}>
            {pct >= 80
              ? "Excellent! You can spot fake banking portals effectively."
              : "Keep practicing to improve your detection skills."}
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

  // ─── Inspection checks ─────────────────────────────────────
  const checks = [
    { label: "URL Domain",       value: scenario.url.split("/")[2],             suspicious: scenario.isFake },
    { label: "SSL Certificate",  value: scenario.sslText,                        suspicious: !scenario.ssl },
    { label: "Fields Requested", value: scenario.fields.join(", "),              suspicious: scenario.fields.length > 2 },
    { label: "Urgency Message",  value: scenario.notice ? "Yes ⚠️" : "None ✅", suspicious: !!scenario.notice },
  ];

  return (
    <SafeAreaView style={styles.container}>

      {/* Result Modal */}
      <ResultModal
        visible={!!result}
        correct={result?.correct}
        scenario={result?.scenario}
        onClose={() => setResult(null)}
        onNext={handleNext}
      />

      {/* Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => navigation.goBack()}>
          <Text style={styles.exitBtn}>← Exit</Text>
        </TouchableOpacity>
        <View style={styles.topCenter}>
          <Text style={styles.topTitle}>🏦 Banking Portal Check</Text>
          <Text style={styles.topSub}>Spot fake bank sites</Text>
        </View>
        <View style={styles.topRight}>
          <Text style={styles.scoreText}>{score} pts</Text>
          <Text style={styles.progressText}>{answered.length}/{SCENARIOS.length}</Text>
        </View>
      </View>

      {/* Progress Bar */}
      <View style={styles.progressBar}>
        <View style={[styles.progressFill, { width: `${(answered.length / SCENARIOS.length) * 100}%` }]} />
      </View>

      <ScrollView style={styles.scroll} keyboardShouldPersistTaps="handled">
        {/* Mission hint */}
        <View style={styles.hint}>
          <Text style={styles.hintTitle}>⚠️ Your Mission</Text>
          <Text style={styles.hintText}>
            Examine each banking portal carefully. Check the URL, SSL certificate, form fields, and any suspicious messages.
          </Text>
        </View>

        {/* Portal counter */}
        <View style={styles.counterRow}>
          <Text style={styles.counterText}>
            Portal {currentIdx + 1} of {SCENARIOS.length}
          </Text>
          <View style={styles.dots}>
            {SCENARIOS.map((_, idx) => (
              <View
                key={idx}
                style={[styles.dotIndicator,
                  idx < currentIdx ? styles.dotDone
                    : idx === currentIdx ? styles.dotCurrent
                    : styles.dotTodo]}
              />
            ))}
          </View>
        </View>

        {/* Browser + Portal */}
        <View style={styles.browserWrap}>
          <BrowserBar scenario={scenario} />
          <BankPortal scenario={scenario} />
        </View>

        {/* What to check */}
        <View style={styles.checkCard}>
          <Text style={styles.checkTitle}>🔍 What to Check:</Text>
          <View style={styles.checkGrid}>
            {checks.map((item, idx) => (
              <View key={idx} style={styles.checkItem}>
                <Text style={styles.checkLabel}>{item.label}</Text>
                <Text style={[styles.checkValue, { color: item.suspicious ? "#f87171" : "#4ade80" }]}>
                  {item.value}
                </Text>
              </View>
            ))}
          </View>
        </View>

        {/* Judge buttons */}
        {!answered.includes(scenario.id) ? (
          <View style={styles.judgeSection}>
            <Text style={styles.judgeQuestion}>
              🤔 Is this banking portal legitimate or fake?
            </Text>
            <View style={styles.judgeButtons}>
              <TouchableOpacity
                style={styles.legitimateBtn}
                onPress={() => handleJudge(false)}
              >
                <Text style={styles.legitimateBtnText}>✅ Legitimate</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.fakeBtn}
                onPress={() => handleJudge(true)}
              >
                <Text style={styles.fakeBtnText}>🚨 Fake Site</Text>
              </TouchableOpacity>
            </View>
          </View>
        ) : (
          <View style={styles.answeredBadge}>
            <Text style={styles.answeredText}>✅ You have judged this portal</Text>
            {answered.length >= SCENARIOS.length && (
              <TouchableOpacity
                style={styles.finishBtn}
                onPress={() => { clearTimeout(completeTimer.current); setComplete(true); }}
              >
                <Text style={styles.finishBtnText}>Finish Mission →</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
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
  topTitle:           { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  topSub:             { color: "#8B949E", fontSize: 11, marginTop: 1 },
  topRight:           { alignItems: "flex-end" },
  scoreText:          { color: "#06B6D4", fontSize: 13, fontWeight: "700" },
  progressText:       { color: "#8B949E", fontSize: 11 },

  // Progress Bar
  progressBar:        { height: 3, backgroundColor: "#30363D" },
  progressFill:       { height: 3, backgroundColor: "#06B6D4" },

  // Scroll
  scroll:             { flex: 1 },

  // Hint
  hint: {
    backgroundColor: "rgba(245,158,11,0.1)", borderWidth: 1,
    borderColor: "rgba(245,158,11,0.3)", borderRadius: 10,
    margin: 12, marginBottom: 8, padding: 12,
  },
  hintTitle:          { color: "#f59e0b", fontSize: 13, fontWeight: "600", marginBottom: 4 },
  hintText:           { color: "#8B949E", fontSize: 12, lineHeight: 18 },

  // Portal counter
  counterRow: {
    flexDirection: "row", alignItems: "center", justifyContent: "space-between",
    marginHorizontal: 12, marginBottom: 10,
  },
  counterText:        { color: "#FFFFFF", fontSize: 14, fontWeight: "600" },
  dots:               { flexDirection: "row", gap: 6 },
  dotIndicator:       { width: 8, height: 8, borderRadius: 4 },
  dotDone:            { backgroundColor: "#4ade80" },
  dotCurrent:         { backgroundColor: "#06B6D4" },
  dotTodo:            { backgroundColor: "#30363D" },

  // Browser chrome
  browserWrap:        { marginHorizontal: 12, marginBottom: 12 },
  browserBar: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: "#2D2D2D", borderTopLeftRadius: 12, borderTopRightRadius: 12,
    borderWidth: 1, borderBottomWidth: 0, borderColor: "#444",
    paddingHorizontal: 10, paddingVertical: 8,
  },
  windowDots:         { flexDirection: "row", gap: 4, marginRight: 8 },
  dot:                { width: 8, height: 8, borderRadius: 4 },
  urlBar: {
    flex: 1, flexDirection: "row", alignItems: "center",
    backgroundColor: "#1E1E1E", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 5,
  },
  urlIcon:            { fontSize: 10, marginRight: 4 },
  sslText:            { fontSize: 10, fontWeight: "600", marginRight: 5 },
  urlText:            { flex: 1, color: "#8B949E", fontSize: 10 },
  browserIcon:        { fontSize: 12, marginLeft: 8 },

  // Bank portal
  portal: {
    backgroundColor: "#ffffff", borderBottomLeftRadius: 12, borderBottomRightRadius: 12,
    borderWidth: 1, borderTopWidth: 0, borderColor: "#444", overflow: "hidden",
  },
  portalHeader: {
    flexDirection: "row", alignItems: "center",
    paddingHorizontal: 14, paddingVertical: 12,
  },
  portalLogo: {
    width: 36, height: 36, borderRadius: 8, backgroundColor: "#ffffff",
    alignItems: "center", justifyContent: "center", marginRight: 10,
  },
  portalLogoText:     { fontSize: 18 },
  portalHeaderText:   { flex: 1 },
  portalBankName:     { color: "#FFFFFF", fontSize: 15, fontWeight: "700" },
  portalHeaderSub:    { color: "rgba(255,255,255,0.7)", fontSize: 10, marginTop: 1 },
  portalSsl:          { fontSize: 10, fontWeight: "600" },

  tabBar: {
    flexDirection: "row", backgroundColor: "#2D2D2D", paddingHorizontal: 10, paddingTop: 6,
  },
  tab: {
    flexDirection: "row", alignItems: "center", gap: 6,
    backgroundColor: "#1E1E1E", borderTopLeftRadius: 8, borderTopRightRadius: 8,
    borderWidth: 1, borderBottomWidth: 0, borderColor: "#444",
    paddingHorizontal: 10, paddingVertical: 6, maxWidth: "85%",
  },
  tabIcon:             { fontSize: 11 },
  tabTitle:            { color: "#E6EDF3", fontSize: 11, flexShrink: 1 },

  noticeBox: {
    backgroundColor: "#fef2f2", borderWidth: 1, borderColor: "#fecaca",
    borderRadius: 8, marginHorizontal: 14, marginTop: 14, padding: 10,
  },
  noticeText:         { color: "#b91c1c", fontSize: 12, lineHeight: 18, fontWeight: "500" },

  portalWelcome:      { color: "#1f2937", fontSize: 17, fontWeight: "700", marginHorizontal: 14, marginTop: 14 },
  portalSub:          { color: "#6b7280", fontSize: 12, marginHorizontal: 14, marginTop: 2, marginBottom: 14 },

  fieldWrap:          { marginHorizontal: 14, marginBottom: 12 },
  fieldLabel:         { color: "#374151", fontSize: 12, fontWeight: "500", marginBottom: 4 },
  fieldBox: {
    flexDirection: "row", alignItems: "center",
    borderWidth: 1, borderColor: "#d1d5db", borderRadius: 8,
    paddingHorizontal: 10, backgroundColor: "#ffffff",
  },
  fieldInput:         { flex: 1, color: "#1f2937", fontSize: 13, paddingVertical: 9 },
  eyeBtn:             { paddingLeft: 8 },
  eyeIcon:            { fontSize: 13 },

  loginBtn:           { marginHorizontal: 14, marginTop: 4, borderRadius: 8, paddingVertical: 11, alignItems: "center" },
  loginBtnText:       { color: "#FFFFFF", fontSize: 13, fontWeight: "600" },

  portalLinks:        { flexDirection: "row", justifyContent: "space-between", marginHorizontal: 14, marginTop: 12 },
  portalLink:         { color: "#2563eb", fontSize: 11 },

  portalFooter:       { backgroundColor: "#f9fafb", borderTopWidth: 1, borderTopColor: "#e5e7eb", marginTop: 14, paddingVertical: 10, alignItems: "center" },
  portalFooterText:   { color: "#9ca3af", fontSize: 10 },

  // What to check
  checkCard: {
    backgroundColor: "#161B22", borderRadius: 12, borderWidth: 1, borderColor: "#30363D",
    marginHorizontal: 12, marginBottom: 12, padding: 14,
  },
  checkTitle:         { color: "#FFFFFF", fontSize: 13, fontWeight: "600", marginBottom: 10 },
  checkGrid:          { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  checkItem: {
    width: "47.5%", backgroundColor: "#0D1117", borderRadius: 8, padding: 10,
  },
  checkLabel:         { color: "#8B949E", fontSize: 10, marginBottom: 3 },
  checkValue:         { fontSize: 11, fontWeight: "600" },

  // Judge section
  judgeSection: {
    marginHorizontal: 12, marginBottom: 24, backgroundColor: "#161B22",
    borderRadius: 12, borderWidth: 1, borderColor: "#30363D", padding: 14,
  },
  judgeQuestion:      { color: "#FFFFFF", fontSize: 13, fontWeight: "600", textAlign: "center", marginBottom: 12 },
  judgeButtons:       { flexDirection: "row", gap: 10 },
  legitimateBtn: {
    flex: 1, backgroundColor: "rgba(34,197,94,0.1)",
    borderWidth: 1, borderColor: "rgba(34,197,94,0.3)",
    borderRadius: 10, paddingVertical: 12, alignItems: "center",
  },
  legitimateBtnText:  { color: "#22C55E", fontSize: 13, fontWeight: "600" },
  fakeBtn: {
    flex: 1, backgroundColor: "rgba(239,68,68,0.1)",
    borderWidth: 1, borderColor: "rgba(239,68,68,0.3)",
    borderRadius: 10, paddingVertical: 12, alignItems: "center",
  },
  fakeBtnText:        { color: "#F87171", fontSize: 13, fontWeight: "600" },
  answeredBadge: {
    marginHorizontal: 12, marginBottom: 24, padding: 12,
    backgroundColor: "rgba(34,197,94,0.1)", borderRadius: 10, alignItems: "center",
  },
  answeredText:       { color: "#22C55E", fontSize: 13 },
  finishBtn: {
    marginTop: 10, backgroundColor: "#06B6D4",
    borderRadius: 10, paddingHorizontal: 20, paddingVertical: 10, alignItems: "center",
  },
  finishBtnText:      { color: "#000", fontSize: 13, fontWeight: "600" },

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
