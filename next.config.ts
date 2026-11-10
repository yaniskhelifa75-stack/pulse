import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // These use Node-only modules, so keep them on the server side as-is instead of bundling them.
  // linkedom (the light HTML reader behind the in-app article view) has an optional "canvas" add-on
  // it tries to load at run time; bundling it would make the build look for that add-on and fail.
  serverExternalPackages: ["rss-parser", "linkedom"],

  // Which version of Pulse this is (the git commit on Vercel), built into both the page and /api/version. The page
  // compares the two to notice that a newer version is live and switch to it (components/AppShell.tsx).
  env: { PULSE_BUILD: process.env.VERCEL_GIT_COMMIT_SHA || `local-${Date.now()}` },

  // Lets you open the dev server from your phone on the same Wi-Fi (e.g. http://your-mac.local:3000
  // or http://192.168.1.20:3000). Only private home-network addresses are allowed. Development mode only.
  allowedDevOrigins: ["*.local", "192.168.*.*", "10.*.*.*", "172.*.*.*"],
};

export default nextConfig;
