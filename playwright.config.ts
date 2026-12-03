import { defineConfig, devices } from "@playwright/test";
import webpush from "web-push";

// End-to-end tests against the production build and the local demo database.
// Run with `npm run test:e2e` (resets the demo data, builds, then tests).
// E2E_PORT lets several checkouts (git worktrees) run their suites at once.
const PORT = Number(process.env.E2E_PORT) || 3100;
const vapid = webpush.generateVAPIDKeys();

export default defineConfig({
  testDir: "e2e",
  timeout: 60_000,
  workers: 1,
  reporter: [["list"]],
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: "pt-BR",
    timezoneId: "America/Sao_Paulo",
    trace: "retain-on-failure",
  },
  projects: [
    { name: "setup", testMatch: /auth\.setup\.ts/, use: devices["Pixel 7"] },
    {
      name: "celular",
      dependencies: ["setup"],
      use: { ...devices["Pixel 7"], storageState: "e2e/.auth/owner.json" },
    },
  ],
  webServer: {
    command: `npx next start -p ${PORT}`,
    url: `http://localhost:${PORT}/manifest.webmanifest`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATABASE_URL: "pglite:.data/pglite",
      // The invite in admin.spec.ts must not depend on the internet.
      PASSWORD_LEAK_CHECK: "off",
      BETTER_AUTH_URL: `http://localhost:${PORT}`,
      // A fresh pair per run: Ajustes › Notificações needs the keys to offer
      // its switch. Nothing is delivered (no real push service is reached).
      VAPID_PUBLIC_KEY: vapid.publicKey,
      VAPID_PRIVATE_KEY: vapid.privateKey,
      // Fake Google client: entrar_com_google needs the pair to offer the
      // button. Nothing reaches Google (e2e/entrar-google.spec.ts intercepts
      // accounts.google.com).
      GOOGLE_CLIENT_ID: "123456789-e2e.apps.googleusercontent.com",
      GOOGLE_CLIENT_SECRET: "e2e-fake-google-client-secret",
      // Idle lock after 20 s (it only shortens the chosen time). Only Lia has
      // bloqueio_inatividade on, so no other spec feels it.
      IDLE_LOCK_SECONDS: "20",
    },
  },
});
