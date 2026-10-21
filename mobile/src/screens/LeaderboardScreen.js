// ============================================================
// src/screens/LeaderboardScreen.js — Top Players Leaderboard
// Live Firestore data — users collection se top 20 players
// ============================================================

import { useState, useCallback } from "react";
import {
  View, Text, ScrollView, StyleSheet, SafeAreaView,
  ActivityIndicator, TouchableOpacity, RefreshControl,
} from "react-native";
import { collection, getDocs, orderBy, query, limit } from "firebase/firestore";
import { useFocusEffect } from "@react-navigation/native";

import { db } from "../services/firebase";
import { useAuth } from "../context/AuthContext";

const TOP_LIMIT = 20;

const RANK_COLORS = {
  1: "#FFD700",
  2: "#C0C0C0",
  3: "#CD7F32",
};

// ─── Helpers ─────────────────────────────────────────────────
const nameOf      = (p) => p.displayName || "Player";
const firstNameOf = (p) => nameOf(p).split(" ")[0];
const initialOf   = (p) => (nameOf(p).charAt(0) || "?").toUpperCase();

export default function LeaderboardScreen() {
  const { user } = useAuth();

  const [players,   setPlayers]   = useState([]);
  const [loading,   setLoading]   = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error,     setError]     = useState(null);

  const fetchPlayers = useCallback(async () => {
    try {
      const q = query(
        collection(db, "users"),
        orderBy("totalScore", "desc"),
        limit(TOP_LIMIT)
      );
      const snapshot = await getDocs(q);
      const data = snapshot.docs.map((d, idx) => ({
        rank: idx + 1,
        ...d.data(),
      }));
      setPlayers(data);
      setError(null);
    } catch (err) {
      console.error("Leaderboard fetch error:", err);
      setError("Leaderboard load nahi ho saka. Connection check karein.");
    }
  }, []);

  // Screen par wapas aane par refresh — mission complete karne ke baad score turant dikhe
  useFocusEffect(
    useCallback(() => {
      fetchPlayers().finally(() => setLoading(false));
    }, [fetchPlayers])
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    await fetchPlayers();
    setRefreshing(false);
  };

  // ─── Loading ────────────────────────────────────────────────
  if (loading) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>🏆 Leaderboard</Text>
          <Text style={styles.headerSub}>Top cybersecurity defenders</Text>
        </View>
        <View style={styles.centerBox}>
          <ActivityIndicator color="#06B6D4" size="large" />
          <Text style={styles.centerText}>Leaderboard load ho raha hai…</Text>
        </View>
      </SafeAreaView>
    );
  }

  // ─── Error ──────────────────────────────────────────────────
  if (error) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>🏆 Leaderboard</Text>
          <Text style={styles.headerSub}>Top cybersecurity defenders</Text>
        </View>
        <View style={styles.centerBox}>
          <Text style={styles.errorIcon}>⚠️</Text>
          <Text style={styles.centerText}>{error}</Text>
          <TouchableOpacity style={styles.retryBtn} onPress={handleRefresh}>
            <Text style={styles.retryBtnText}>↻ Retry</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  // ─── Empty ──────────────────────────────────────────────────
  if (players.length === 0) {
    return (
      <SafeAreaView style={styles.container}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>🏆 Leaderboard</Text>
          <Text style={styles.headerSub}>Top cybersecurity defenders</Text>
        </View>
        <View style={styles.centerBox}>
          <Text style={styles.errorIcon}>🏅</Text>
          <Text style={styles.centerText}>
            Abhi koi player leaderboard me nahi hai. Pehla mission complete karo!
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  // ─── Podium (top 3) ─────────────────────────────────────────
  const top3 = players.slice(0, 3);
  const podiumSlots = [
    { player: top3[1], rank: 2, height: 60, color: RANK_COLORS[2] },
    { player: top3[0], rank: 1, height: 80, color: RANK_COLORS[1] },
    { player: top3[2], rank: 3, height: 45, color: RANK_COLORS[3] },
  ].filter((slot) => slot.player);

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>🏆 Leaderboard</Text>
        <Text style={styles.headerSub}>Top cybersecurity defenders</Text>
      </View>

      {/* Top 3 Podium */}
      {podiumSlots.length > 0 && (
        <View style={styles.podium}>
          {podiumSlots.map(({ player, rank, height, color }) => (
            <View key={rank} style={styles.podiumItem}>
              {rank === 1 && <Text style={styles.crown}>👑</Text>}
              <View style={[
                styles.podiumAvatar,
                { borderColor: color },
                rank === 1 && { width: 56, height: 56 },
              ]}>
                <Text style={[
                  styles.podiumAvatarText,
                  rank === 1 && { fontSize: 22 },
                ]}>
                  {initialOf(player)}
                </Text>
              </View>
              <Text style={styles.podiumName} numberOfLines={1}>
                {firstNameOf(player)}
              </Text>
              <View style={[styles.podiumBase, { height, backgroundColor: color }]}>
                <Text style={styles.podiumRank}>{rank}</Text>
              </View>
            </View>
          ))}
        </View>
      )}

      {/* Full List */}
      <ScrollView
        style={styles.list}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={handleRefresh}
            tintColor="#06B6D4"
            colors={["#06B6D4"]}
          />
        }
      >
        {players.map((player) => {
          const isMe = player.uid === user?.uid;
          return (
            <View key={player.uid || player.rank} style={[styles.row, isMe && styles.rowMe]}>
              <Text style={[styles.rank, { color: RANK_COLORS[player.rank] || "#8B949E" }]}>
                #{player.rank}
              </Text>
              <View style={[styles.avatar, { borderColor: RANK_COLORS[player.rank] || "#30363D" }]}>
                <Text style={styles.avatarText}>{initialOf(player)}</Text>
              </View>
              <View style={styles.playerInfo}>
                <Text style={[styles.playerName, isMe && styles.playerNameMe]}>
                  {nameOf(player)}{isMe ? " (You)" : ""}
                </Text>
                <Text style={styles.playerStats}>
                  Level {player.level || 1} • {player.missionsCompleted || 0} missions
                </Text>
              </View>
              <Text style={styles.score}>{(player.totalScore || 0).toLocaleString()} pts</Text>
            </View>
          );
        })}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container:      { flex: 1, backgroundColor: "#0D1117" },
  header: {
    backgroundColor: "#161B22", borderBottomWidth: 1,
    borderBottomColor: "#30363D", padding: 20,
  },
  headerTitle:    { color: "#FFFFFF", fontSize: 20, fontWeight: "700" },
  headerSub:      { color: "#8B949E", fontSize: 13, marginTop: 2 },

  // Loading / error / empty
  centerBox: {
    flex: 1, alignItems: "center", justifyContent: "center", padding: 32, gap: 12,
  },
  centerText:     { color: "#8B949E", fontSize: 14, textAlign: "center", lineHeight: 20 },
  errorIcon:      { fontSize: 44 },
  retryBtn: {
    backgroundColor: "#06B6D4", borderRadius: 10,
    paddingHorizontal: 24, paddingVertical: 10, marginTop: 8,
  },
  retryBtnText:   { color: "#000", fontSize: 14, fontWeight: "600" },

  // Podium
  podium: {
    flexDirection: "row", justifyContent: "center",
    alignItems: "flex-end", padding: 20, gap: 8,
    backgroundColor: "#161B22", borderBottomWidth: 1, borderBottomColor: "#30363D",
  },
  podiumItem:     { alignItems: "center", width: 90 },
  crown:          { fontSize: 20, marginBottom: 4 },
  podiumAvatar: {
    width: 44, height: 44, borderRadius: 22,
    borderWidth: 2, backgroundColor: "#0D1117",
    alignItems: "center", justifyContent: "center", marginBottom: 4,
  },
  podiumAvatarText: { color: "#FFFFFF", fontWeight: "700", fontSize: 18 },
  podiumName:     { color: "#E6EDF3", fontSize: 11, fontWeight: "600", marginBottom: 4 },
  podiumBase: {
    width: "100%", borderRadius: 6,
    alignItems: "center", justifyContent: "center",
  },
  podiumRank:     { color: "#000", fontWeight: "800", fontSize: 16 },

  // List
  list:           { flex: 1, padding: 16 },
  row: {
    flexDirection: "row", alignItems: "center",
    backgroundColor: "#161B22", borderRadius: 10,
    borderWidth: 1, borderColor: "#30363D",
    padding: 12, marginBottom: 8, gap: 10,
  },
  rowMe:          { borderColor: "#06B6D4", backgroundColor: "rgba(6,182,212,0.06)" },
  rank:           { width: 28, fontSize: 13, fontWeight: "700" },
  avatar: {
    width: 36, height: 36, borderRadius: 18,
    borderWidth: 1, backgroundColor: "#0D1117",
    alignItems: "center", justifyContent: "center",
  },
  avatarText:     { color: "#06B6D4", fontWeight: "700", fontSize: 14 },
  playerInfo:     { flex: 1 },
  playerName:     { color: "#E6EDF3", fontSize: 14, fontWeight: "500" },
  playerNameMe:   { color: "#06B6D4" },
  playerStats:    { color: "#8B949E", fontSize: 11, marginTop: 2 },
  score:          { color: "#06B6D4", fontSize: 13, fontWeight: "700" },
});
