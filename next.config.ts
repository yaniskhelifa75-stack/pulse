import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // rss-parser uses Node-only modules, so keep it on the server side as-is.
  serverExternalPackages: ["rss-parser"],

  // Lets you open the dev server from your phone on the same Wi-Fi (e.g. http://your-mac.local:3000
  // or http://192.168.1.20:3000). Only private home-network addresses are allowed. Development mode only.
  allowedDevOrigins: ["*.local", "192.168.*.*", "10.*.*.*", "172.*.*.*"],
};

export default nextConfig;
