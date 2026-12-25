import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.scrimsync.app",
  appName: "ScrimSync",
  webDir: "public",
  server: {
    url: "https://scrimsync-red.vercel.app",
    androidScheme: "https",
  },
};

export default config;
