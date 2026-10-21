import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "com.smartswipe.app",
  appName: "SmartSwipe",
  webDir: "public",

  // IMPORTANT: once you deploy to Vercel, replace this with your real
  // deployed URL, e.g. "https://smartswipe-yourname.vercel.app".
  // This makes the native app act as a shell that loads your actual
  // live web app — same backend, same database, same everything.
  //
  // For LOCAL testing on your phone before deploying: replace this with
  // your computer's local network IP (not "localhost" — a phone can't
  // reach your computer's localhost). Find it with `ipconfig` (Windows)
  // and look for "IPv4 Address", e.g. http://192.168.1.5:3000
  server: {
    url: "https://your-deployed-app.vercel.app",
    cleartext: true,
  },
};

export default config;
