import type { NextConfig } from "next";
import { loadEnvConfig } from "@next/env";
import path from "node:path";

loadEnvConfig(path.resolve(process.cwd(), "../autonomous-support-agent"));

const frontendName = process.env.FRONTEND_NAME?.trim() || "Resolve";
const production = process.env.NODE_ENV === "production";
const apiUrl =
  process.env.NEXT_PUBLIC_API_URL?.trim() ||
  (production
    ? "https://campus-agent-0kwa.onrender.com"
    : process.env.VITE_API_URL?.trim() || "http://localhost:4000");

const apiHostname = new URL(apiUrl).hostname;
if (
  production &&
  ["localhost", "127.0.0.1", "[::1]"].includes(apiHostname)
) {
  throw new Error("NEXT_PUBLIC_API_URL must not use localhost in production.");
}

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_FRONTEND_NAME: frontendName,
    NEXT_PUBLIC_API_URL: apiUrl,
  },
  experimental: {
    agentFeedback: true,
  },
  cacheComponents: false,
  partialPrefetching: false,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
