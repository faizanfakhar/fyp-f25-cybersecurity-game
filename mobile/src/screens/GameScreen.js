// ============================================================
// GameScreen.js — CyberCity in a full-screen landscape WebView
// (Phase 9). The game is the web build: nothing is re-written for
// mobile. This screen:
//   - loads GAME_URL with a native loading state, and an error
//     state with Retry (load error, HTTP error, crashed renderer)
//   - hands the Firebase ID token over the bridge after the page
//     says "ready" (never in the URL), and a fresh one on request
//   - pauses the game when the app goes to the background and
//     resumes it on return; Android back goes to the game first
//   - logs the game's fps for on-device measurements
// ============================================================

import { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, AppState, BackHandler, Linking, Pressable, StatusBar, StyleSheet, Text, View } from "react-native";
import { WebView } from "react-native-webview";
import * as ScreenOrientation from "expo-screen-orientation";
import { useFocusEffect } from "@react-navigation/native";
import { onIdTokenChanged } from "firebase/auth";

import { auth } from "../services/firebase";
import { GAME_URL } from "../config";
import { authMessage, commandMessage, isGameUrl, nonceMatches, originOf, parseWebMessage, summarizeFps } from "../bridge/protocol";

const LOAD_TIMEOUT_MS = 45000;

export default function GameScreen({ navigation }) {
  const webview = useRef(null);
  const nonce = useRef(null); // set by the page's "ready"
  const fpsSamples = useRef([]);
  const [status, setStatus] = useState("loading"); // loading | ready | error
  const [error, setError] = useState(null);
  const [attempt, setAttempt] = useState(0);

  const post = useCallback((message) => webview.current?.postMessage(message), []);

  const sendToken = useCallback(
    async (forceRefresh) => {
      const user = auth.currentUser;
      if (!nonce.current) return;
      if (!user) {
        post(commandMessage(nonce.current, "signed-out"));
        return;
      }
      try {
        const token = await user.getIdToken(forceRefresh);
        post(authMessage(nonce.current, token, user));
      } catch (err) {
        console.warn("[game] could not get an ID token:", err?.message);
      }
    },
    [post]
  );

  // Landscape while the game is on screen, portrait for the rest of the app.
  useFocusEffect(
    useCallback(() => {
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.LANDSCAPE).catch(() => {});
      return () => {
        ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
      };
    }, [])
  );

  // Background → pause; foreground → resume.
  useEffect(() => {
    const sub = AppState.addEventListener("change", (state) => {
      if (!nonce.current) return;
      if (state === "active") post(commandMessage(nonce.current, "resume"));
      else if (state === "background" || state === "inactive") post(commandMessage(nonce.current, "pause"));
    });
    return () => sub.remove();
  }, [post]);

  // Android back: the game decides (close the phone, pause, or ask to exit).
  useFocusEffect(
    useCallback(() => {
      const sub = BackHandler.addEventListener("hardwareBackPress", () => {
        if (status !== "ready" || !nonce.current) return false; // loading or error: leave the screen
        post(commandMessage(nonce.current, "back"));
        return true;
      });
      return () => sub.remove();
    }, [post, status])
  );

  // Signing out elsewhere in the app reaches the game too; a refreshed
  // token is pushed without waiting to be asked.
  useEffect(
    () =>
      onIdTokenChanged(auth, (user) => {
        if (!nonce.current) return;
        if (user) sendToken(false);
        else post(commandMessage(nonce.current, "signed-out"));
      }),
    [post, sendToken]
  );

  // A page that never says "ready" counts as a failed load.
  useEffect(() => {
    if (status !== "loading") return undefined;
    const t = setTimeout(() => {
      setError("The game took too long to start. Check that the game server is reachable.");
      setStatus("error");
    }, LOAD_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [status, attempt]);

  // Log fps when leaving, for the sprint's measurements.
  useEffect(
    () => () => {
      const summary = summarizeFps(fpsSamples.current);
      if (summary) console.log(`[game] fps over the session: ${JSON.stringify(summary)}`);
    },
    []
  );

  const onMessage = (event) => {
    const parsed = parseWebMessage(event.nativeEvent.data);
    if (!parsed.ok) return;
    const { message } = parsed;
    switch (message.type) {
      case "ready":
        nonce.current = message.nonce;
        setStatus("ready");
        sendToken(false);
        break;
      case "token-request":
        if (nonceMatches(nonce.current, message)) sendToken(message.reason === "rejected");
        break;
      case "exit":
        navigation.goBack();
        break;
      case "stats":
        if (message.fps !== null) {
          fpsSamples.current.push(message.fps);
          console.log(`[game] ${message.fps} fps · ${message.drawCalls} calls · ${message.triangles} tris · ${message.scene} · ${message.quality}`);
        }
        break;
      default:
        break;
    }
  };

  const fail = (message) => {
    nonce.current = null;
    setError(message);
    setStatus("error");
  };

  const retry = () => {
    nonce.current = null;
    setError(null);
    setStatus("loading");
    setAttempt((n) => n + 1); // a new key remounts the WebView
  };

  return (
    <View style={styles.container}>
      <StatusBar hidden />
      {status !== "error" && (
        <WebView
          key={attempt}
          ref={webview}
          source={{ uri: GAME_URL }}
          style={styles.webview}
          onMessage={onMessage}
          originWhitelist={[originOf(GAME_URL)]}
          onShouldStartLoadWithRequest={(req) => {
            if (isGameUrl(req.url, GAME_URL)) return true;
            if (/^https?:/.test(req.url)) Linking.openURL(req.url).catch(() => {});
            return false;
          }}
          onError={(e) => fail(`Could not reach the game (${e.nativeEvent.description || "network error"}).`)}
          onHttpError={(e) => e.nativeEvent.url?.startsWith(GAME_URL) && fail(`The game server answered ${e.nativeEvent.statusCode}.`)}
          onRenderProcessGone={() => fail("The game stopped unexpectedly (the phone may be low on memory).")}
          onContentProcessDidTerminate={() => fail("The game stopped unexpectedly.")}
          javaScriptEnabled
          domStorageEnabled
          allowsInlineMediaPlayback
          mediaPlaybackRequiresUserAction={false}
          setSupportMultipleWindows={false}
          overScrollMode="never"
          bounces={false}
          scrollEnabled={false}
          androidLayerType="hardware"
          webviewDebuggingEnabled={__DEV__}
        />
      )}

      {status === "loading" && (
        <View style={styles.overlay}>
          <ActivityIndicator color="#06B6D4" size="large" />
          <Text style={styles.title}>Loading CyberCity…</Text>
          <Text style={styles.hint}>The first load downloads the city (about 10 MB).</Text>
          <Pressable onPress={() => navigation.goBack()} style={styles.linkBtn}>
            <Text style={styles.linkText}>Cancel</Text>
          </Pressable>
        </View>
      )}

      {status === "error" && (
        <View style={styles.overlay}>
          <Text style={styles.errorIcon}>⚠️</Text>
          <Text style={styles.title}>The game could not start</Text>
          <Text style={styles.hint}>{error}</Text>
          <Pressable onPress={retry} style={styles.retryBtn}>
            <Text style={styles.retryText}>↻ Retry</Text>
          </Pressable>
          <Pressable onPress={() => navigation.goBack()} style={styles.linkBtn}>
            <Text style={styles.linkText}>Back</Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#020617" },
  webview: { flex: 1, backgroundColor: "#020617" },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: "#020617",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
    gap: 10,
  },
  title: { color: "#E6EDF3", fontSize: 18, fontWeight: "700" },
  hint: { color: "#8B949E", fontSize: 13, textAlign: "center", maxWidth: 420 },
  errorIcon: { fontSize: 36 },
  retryBtn: { backgroundColor: "#06B6D4", borderRadius: 10, paddingHorizontal: 24, paddingVertical: 10, marginTop: 6 },
  retryText: { color: "#000", fontSize: 15, fontWeight: "700" },
  linkBtn: { padding: 8 },
  linkText: { color: "#8B949E", fontSize: 13 },
});
