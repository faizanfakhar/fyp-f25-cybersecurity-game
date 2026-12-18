// ============================================================
// App.js — Entry point for the CyberCity mobile app
// ============================================================

import { useEffect } from "react";
import * as ScreenOrientation from "expo-screen-orientation";
import { AuthProvider } from "./src/context/AuthContext";
import AppNavigator from "./src/navigation/AppNavigator";

export default function App() {
  // The app's own screens are portrait; GameScreen switches to landscape.
  useEffect(() => {
    ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
  }, []);

  return (
    <AuthProvider>
      <AppNavigator />
    </AuthProvider>
  );
}
