import { nextHeadersConfig } from "./src/lib/security/headers.js";

const isDev = process.env.NODE_ENV !== "production";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  ...(process.env.VERCEL ? {} : { output: "standalone" }),
  serverExternalPackages: ["mongoose", "mongodb"],
  eslint: { ignoreDuringBuilds: true },
  images: { unoptimized: true },
  async headers() {
    return nextHeadersConfig({ isDev });
  },
};

export default nextConfig;
