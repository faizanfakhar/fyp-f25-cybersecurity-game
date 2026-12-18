// ============================================================
// src/screens/ProfileScreen.js — Profile: name from the account,
// score, stars and upgrades from the server (GET /api/world/state).
// ============================================================

import {
  View, Text, ScrollView, TouchableOpacity,
  StyleSheet, SafeAreaView,
} from "react-native";
import { signOut } from "firebase/auth";
import { auth } from "../services/firebase";
import { useAuth } from "../context/AuthContext";
import { useServerProgress } from "../hooks/useServerProgress";

const UPGRADE_NAMES = {
  "password-manager": "🔑 Password manager",
  vpn: "🛡️ VPN",
  "security-key": "🗝️ Hardware security key",
};

export default function ProfileScreen() {
  const { user, userData } = useAuth();
  const { progress, error } = useServerProgress();

  const displayName = userData?.displayName || user?.displayName || "Player";
  const email       = userData?.email        || user?.email       || "";
  const level       = progress?.level ?? 1;
  const totalScore  = progress?.totalScore ?? 0;

  // The root stack swaps to the login screens when the user signs out.
  const handleLogout = () => signOut(auth);

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView>

        {/* Profile Header */}
        <View style={styles.profileHeader}>
          <View style={styles.avatarLarge}>
            <Text style={styles.avatarText}>
              {displayName.charAt(0).toUpperCase()}
            </Text>
          </View>
          <Text style={styles.name}>{displayName}</Text>
          <Text style={styles.email}>{email}</Text>
          <View style={styles.levelBadge}>
            <Text style={styles.levelText}>⚡ Level {level} Cyber Defender</Text>
          </View>
        </View>

        {/* Stats */}
        <View style={styles.statsRow}>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{totalScore.toLocaleString()}</Text>
            <Text style={styles.statLabel}>Total Score</Text>
          </View>
          <View style={[styles.statBox, styles.statBorder]}>
            <Text style={styles.statValue}>{progress ? `${progress.blocked}/${progress.total}` : "–"}</Text>
            <Text style={styles.statLabel}>Attacks Stopped</Text>
          </View>
          <View style={styles.statBox}>
            <Text style={styles.statValue}>{progress?.stars ?? "–"}</Text>
            <Text style={styles.statLabel}>Stars</Text>
          </View>
        </View>

        {error && <Text style={styles.errorText}>{error}</Text>}

        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Upgrades owned</Text>
          {progress && progress.upgrades.length === 0 && (
            <Text style={styles.xpText}>None yet: buy them at SecureBank's counter in the game.</Text>
          )}
          {progress?.upgrades.map((id) => (
            <View key={id} style={styles.achievementRow}>
              <Text style={styles.achievementTitle}>{UPGRADE_NAMES[id] ?? id}</Text>
            </View>
          ))}
          {progress?.gameComplete && <Text style={styles.done}>🏁 Story complete: the city is safe.</Text>}
        </View>

        {/* Sign Out */}
        <TouchableOpacity style={styles.logoutBtn} onPress={handleLogout}>
          <Text style={styles.logoutText}>Sign Out</Text>
        </TouchableOpacity>

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container:        { flex: 1, backgroundColor: "#0D1117" },
  profileHeader: {
    backgroundColor: "#161B22", borderBottomWidth: 1,
    borderBottomColor: "#30363D", padding: 24, alignItems: "center",
  },
  avatarLarge: {
    width: 80, height: 80, borderRadius: 40,
    backgroundColor: "rgba(6,182,212,0.15)",
    borderWidth: 2, borderColor: "#06B6D4",
    alignItems: "center", justifyContent: "center", marginBottom: 12,
  },
  avatarText:       { color: "#06B6D4", fontSize: 32, fontWeight: "700" },
  name:             { color: "#FFFFFF", fontSize: 20, fontWeight: "700" },
  email:            { color: "#8B949E", fontSize: 13, marginTop: 4 },
  levelBadge: {
    marginTop: 10, backgroundColor: "rgba(168,85,247,0.1)",
    borderWidth: 1, borderColor: "rgba(168,85,247,0.3)",
    borderRadius: 20, paddingHorizontal: 14, paddingVertical: 4,
  },
  levelText:        { color: "#A855F7", fontSize: 13, fontWeight: "600" },
  statsRow: {
    flexDirection: "row", backgroundColor: "#161B22",
    borderBottomWidth: 1, borderBottomColor: "#30363D",
  },
  statBox:          { flex: 1, padding: 16, alignItems: "center" },
  statBorder:       { borderLeftWidth: 1, borderRightWidth: 1, borderColor: "#30363D" },
  statValue:        { color: "#FFFFFF", fontSize: 22, fontWeight: "700" },
  statLabel:        { color: "#8B949E", fontSize: 11, marginTop: 2 },
  section:          { padding: 20 },
  sectionTitle:     { color: "#FFFFFF", fontSize: 16, fontWeight: "600", marginBottom: 12 },
  xpBar: {
    height: 8, backgroundColor: "#30363D",
    borderRadius: 4, overflow: "hidden", marginBottom: 6,
  },
  xpFill:           { height: "100%", backgroundColor: "#A855F7", borderRadius: 4 },
  xpText:           { color: "#8B949E", fontSize: 12 },
  achievementRow: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: "#161B22", borderRadius: 10,
    borderWidth: 1, borderColor: "#30363D",
    padding: 12, marginBottom: 8, gap: 12,
  },
  achievementLocked: { opacity: 0.4 },
  achievementIcon:   { fontSize: 24 },
  achievementInfo:   { flex: 1 },
  achievementTitle:  { color: "#E6EDF3", fontSize: 14, fontWeight: "500" },
  achievementDesc:   { color: "#8B949E", fontSize: 12, marginTop: 2 },
  earned:            { fontSize: 16 },
  errorText:         { color: "#F87171", fontSize: 13, paddingHorizontal: 20, paddingTop: 12 },
  done:              { color: "#22C55E", fontSize: 14, marginTop: 8 },
  logoutBtn: {
    margin: 20, borderWidth: 1, borderColor: "#30363D",
    borderRadius: 8, paddingVertical: 14, alignItems: "center",
  },
  logoutText:        { color: "#F87171", fontSize: 14, fontWeight: "500" },
});
