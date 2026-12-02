import type { NextConfig } from "next";

// The browser only talks to this origin. /api/* is forwarded to the NestJS API (cookies stay first-party).
const API_ORIGIN = process.env["API_ORIGIN"] ?? "http://127.0.0.1:4000";

const config: NextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  async rewrites() {
    return [{ source: "/api/:path*", destination: `${API_ORIGIN}/api/:path*` }];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self)" },
        ],
      },
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }, { key: "Service-Worker-Allowed", value: "/" }] },
    ];
  },
  env: {
    // Exposed to the browser (was VITE_PAYMENTS_CLIENT_TOKEN).
    NEXT_PUBLIC_PAYMENTS_CLIENT_TOKEN: process.env["NEXT_PUBLIC_PAYMENTS_CLIENT_TOKEN"] ?? process.env["VITE_PAYMENTS_CLIENT_TOKEN"] ?? "",
  },
};
export default config;
