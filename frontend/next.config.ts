import type { NextConfig } from "next";
import { loadEnvConfig } from "@next/env";
import path from "node:path";

loadEnvConfig(path.resolve(process.cwd(), "../autonomous-support-agent"));

const frontendName = process.env.FRONTEND_NAME?.trim() || "Resolve";
const apiUrl =
  process.env.VITE_API_URL?.trim() || "https://campus-agent-0kwa.onrender.com";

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
