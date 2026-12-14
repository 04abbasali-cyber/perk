import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Let phones on the same Wi-Fi load the dev server (set DEV_LAN_HOST in .env, e.g. 10.0.0.8).
  allowedDevOrigins: process.env.DEV_LAN_HOST ? [process.env.DEV_LAN_HOST] : [],
  serverExternalPackages: ["@resvg/resvg-js", "sharp", "passkit-generator"],
  experimental: {
    serverActions: {
      // Logo uploads (up to 5 MB) travel through server actions.
      bodySizeLimit: "6mb",
    },
  },
};

export default nextConfig;
