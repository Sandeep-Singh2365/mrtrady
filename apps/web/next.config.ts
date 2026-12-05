import type { NextConfig } from "next";

// The browser only talks to this origin. /api/* goes to the NestJS API (cookies stay first-party):
// on Vercel the project's services routing does it (vercel.json); elsewhere this rewrite forwards to API_ORIGIN.
const API_ORIGIN = process.env["API_ORIGIN"] ?? (process.env["VERCEL"] ? "" : "http://127.0.0.1:4000");

const config: NextConfig = {
  // Shared TypeScript package (packages/domain) is compiled as part of the app.
  transpilePackages: ["@mrtrady/domain"],
  reactStrictMode: true,
  poweredByHeader: false,
  async rewrites() {
    return API_ORIGIN ? [{ source: "/api/:path*", destination: `${API_ORIGIN}/api/:path*` }] : [];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          // Clickjacking: only our own pages may frame us (allow /book/* separately if a booking widget is ever offered).
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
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
