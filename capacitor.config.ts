import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "bo.tropigo.app",
  appName: "TropiGO",
  webDir: "android-shell",
  server: {
    url: "https://tropigo-ai.vercel.app/pedir",
    cleartext: false,
  },
  android: {
    allowMixedContent: false,
  },
};

export default config;
