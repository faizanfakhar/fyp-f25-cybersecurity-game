// ============================================================
// Playwright config for CyberCity's end-to-end tests (Phase 10).
// `npm test` starts the Firebase Auth + Firestore emulators
// (firebase emulators:exec), then this config starts the API and
// the Vite dev server against them on their own ports, so the
// tests never touch the real project or a running dev setup.
// ============================================================

const { defineConfig, devices } = require("@playwright/test");
const { API_PORT, WEB_PORT, PROJECT_ID } = require("./tests/env");

const emulatorEnv = {
  FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
  FIREBASE_AUTH_EMULATOR_HOST: "127.0.0.1:9099",
  FIREBASE_PROJECT_ID: PROJECT_ID,
};

module.exports = defineConfig({
  testDir: "./tests",
  timeout: 180_000,
  expect: { timeout: 20_000 },
  fullyParallel: false,
  workers: 1, // one emulator, one game at a time (WebGL in software is heavy)
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["list"], ["html", { open: "never" }]] : "list",
  globalSetup: require.resolve("./tests/globalSetup"),
  use: {
    baseURL: `http://localhost:${WEB_PORT}`,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
    video: "retain-on-failure",
  },
  projects: [
    {
      name: "chromium",
      use: {
        ...devices["Desktop Chrome"],
        viewport: { width: 1280, height: 800 },
        // WebGL without a GPU (CI): SwiftShader.
        launchOptions: { args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] },
      },
    },
  ],
  webServer: [
    {
      command: "node index.js",
      cwd: "../server",
      port: API_PORT,
      reuseExistingServer: false,
      timeout: 60_000,
      env: {
        ...emulatorEnv,
        PORT: String(API_PORT),
        CLIENT_URL: `http://localhost:${WEB_PORT}`,
        AI_SERVICE_URL: "http://127.0.0.1:9", // nothing there: Buddy and tips use their fallbacks
        INTERNAL_API_KEY: "e2e",
        STUDY_POST_MIN_MINUTES: "0",
        STUDY_POST_MIN_ATTACKS: "1",
      },
    },
    {
      command: `npx vite --port ${WEB_PORT} --strictPort`,
      cwd: "../client/fyp-f25-cybersecurity-game",
      port: WEB_PORT,
      reuseExistingServer: false,
      timeout: 120_000,
      env: {
        VITE_FIREBASE_EMULATORS: "true",
        VITE_FIREBASE_API_KEY: "demo-key",
        VITE_FIREBASE_AUTH_DOMAIN: `${PROJECT_ID}.firebaseapp.com`,
        VITE_FIREBASE_PROJECT_ID: PROJECT_ID,
        VITE_FIREBASE_STORAGE_BUCKET: `${PROJECT_ID}.appspot.com`,
        VITE_FIREBASE_MESSAGING_SENDER_ID: "0",
        VITE_FIREBASE_APP_ID: "demo-app",
        VITE_API_BASE_URL: `http://localhost:${API_PORT}`,
      },
    },
  ],
});
