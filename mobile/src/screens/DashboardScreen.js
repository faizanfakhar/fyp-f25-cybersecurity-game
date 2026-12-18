// ============================================================
// src/screens/DashboardScreen.js — Player dashboard: progress from
// the server and the button that opens CyberCity.
// ============================================================

import { View, Text, ScrollView, TouchableOpacity, StyleSheet, SafeAreaView, ActivityIndicator, RefreshControl } from "react-native";
import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { useServerProgress } from "../hooks/useServerProgress";

export default function DashboardScreen({ navigation }) {
  const { user, userData } = useAuth();
  const { progress, error, loading, refresh } = useServerProgress();
  const [refreshing, setRefreshing] = useState(false);
  const displayName = userData?.displayName || user?.displayName || "Player";

  const onRefresh = async () => {
    setRefreshing(true);
    await refresh();
    setRefreshing(false);
  };

  return (
    <SafeAreaView style={styles.container}>
      <ScrollView refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor="#06B6D4" />}>
        <View style={styles.header}>
          <View>
            <Text style={styles.headerTitle}>CyberCity</Text>
            <Text style={styles.headerSub}>Cybersecurity awareness game</Text>
          </View>
          <View style={styles.levelBadge}>
            <Text style={styles.levelText}>⚡ Level {progress?.level ?? 1}</Text>
          </View>
        </View>

        <View style={styles.content}>
          <Text style={styles.welcome}>Welcome back, {displayName.split(" ")[0]}! 👋</Text>
          <Text style={styles.welcomeSub}>Walk the city and stop the attacks before they land.</Text>

          <TouchableOpacity style={styles.playBtn} onPress={() => navigation.navigate("Game")}>
            <Text style={styles.playText}>▶  Play CyberCity</Text>
            <Text style={styles.playSub}>Turn your phone sideways</Text>
          </TouchableOpacity>

          {loading && <ActivityIndicator color="#06B6D4" style={{ marginVertical: 20 }} />}
          {error && <Text style={styles.error}>{error}</Text>}

          {progress && (
            <>
              <View style={styles.statsRow}>
                <Stat icon="⭐" value={progress.totalScore} label="XP" />
                <Stat icon="🛡️" value={`${progress.blocked}/${progress.total}`} label="Attacks stopped" />
                <Stat icon="🌟" value={progress.stars} label="Stars" />
              </View>

              <Text style={styles.sectionTitle}>Locations</Text>
              {progress.locations.map((loc) => (
                <View key={loc.id} style={[styles.locCard, !loc.unlocked && styles.locked]}>
                  <Text style={styles.locIcon}>{loc.unlocked ? (loc.completed >= loc.total ? "✅" : "📍") : "🔒"}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.locName}>{loc.name}</Text>
                    <View style={styles.bar}>
                      <View style={[styles.barFill, { width: `${loc.total ? (loc.completed / loc.total) * 100 : 0}%` }]} />
                    </View>
                  </View>
                  <Text style={styles.locCount}>{loc.completed}/{loc.total}</Text>
                </View>
              ))}
            </>
          )}
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Stat({ icon, value, label }) {
  return (
    <View style={styles.statCard}>
      <Text style={styles.statIcon}>{icon}</Text>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0D1117" },
  header: {
    flexDirection: "row", justifyContent: "space-between", alignItems: "center",
    backgroundColor: "#161B22", borderBottomWidth: 1, borderBottomColor: "#30363D",
    paddingHorizontal: 20, paddingVertical: 16,
  },
  headerTitle: { color: "#FFFFFF", fontWeight: "700", fontSize: 16 },
  headerSub: { color: "#8B949E", fontSize: 11 },
  levelBadge: {
    backgroundColor: "rgba(168,85,247,0.1)", borderWidth: 1, borderColor: "rgba(168,85,247,0.3)",
    borderRadius: 20, paddingHorizontal: 10, paddingVertical: 4,
  },
  levelText: { color: "#A855F7", fontSize: 12, fontWeight: "600" },
  content: { padding: 20 },
  welcome: { color: "#FFFFFF", fontSize: 18, fontWeight: "700", marginBottom: 4 },
  welcomeSub: { color: "#8B949E", fontSize: 13, marginBottom: 18 },
  playBtn: { backgroundColor: "#06B6D4", borderRadius: 14, paddingVertical: 16, alignItems: "center", marginBottom: 22 },
  playText: { color: "#020617", fontSize: 18, fontWeight: "800" },
  playSub: { color: "#083344", fontSize: 12, marginTop: 2 },
  error: { color: "#F87171", fontSize: 13, marginBottom: 12 },
  statsRow: { flexDirection: "row", gap: 12, marginBottom: 24 },
  statCard: { flex: 1, backgroundColor: "#161B22", borderRadius: 12, borderWidth: 1, borderColor: "#30363D", padding: 14, alignItems: "center" },
  statIcon: { fontSize: 20, marginBottom: 6 },
  statValue: { color: "#FFFFFF", fontSize: 20, fontWeight: "700" },
  statLabel: { color: "#8B949E", fontSize: 11, marginTop: 2, textAlign: "center" },
  sectionTitle: { color: "#FFFFFF", fontSize: 16, fontWeight: "600", marginBottom: 12 },
  locCard: {
    backgroundColor: "#161B22", borderRadius: 12, borderWidth: 1, borderColor: "#30363D",
    flexDirection: "row", alignItems: "center", padding: 12, marginBottom: 8, gap: 12,
  },
  locked: { opacity: 0.5 },
  locIcon: { fontSize: 22 },
  locName: { color: "#E6EDF3", fontSize: 14, fontWeight: "500", marginBottom: 6 },
  bar: { height: 6, backgroundColor: "#30363D", borderRadius: 3, overflow: "hidden" },
  barFill: { height: "100%", backgroundColor: "#06B6D4" },
  locCount: { color: "#06B6D4", fontSize: 13, fontWeight: "600" },
});
