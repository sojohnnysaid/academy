import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Separate dist dir lets the e2e web server run alongside a normal dev server
  distDir: process.env.NEXT_DIST_DIR || ".next",
  // Hide the dev-tools "N" indicator so screen recordings stay clean
  devIndicators: false,
};

export default nextConfig;
