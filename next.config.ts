import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";

// See docs/security.md. 'unsafe-inline' is there because the pages are built in advance, and Next.js
// puts its start-up code inside them; a nonce would need every page to be made on each request.
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' blob:",
  "font-src 'self'",
  `connect-src 'self'${isDev ? " ws:" : ""}`,
  "form-action 'self' https://accounts.google.com", // "Connect Gmail" is a form, and Haq redirects it to Google
  "frame-src https://drive.google.com", // only for the video on /demo
  "frame-ancestors 'none'",
  "object-src 'none'",
  "base-uri 'none'",
].join("; ");

const SECURITY_HEADERS = {
  "Content-Security-Policy": CONTENT_SECURITY_POLICY,
  "X-Frame-Options": "DENY",
  "X-Content-Type-Options": "nosniff",
  // Not stricter: with "no-referrer", browsers hide the Origin that the Gmail routes check.
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "microphone=(self), camera=(), geolocation=(), payment=(), usb=(), display-capture=()",
  "Cross-Origin-Opener-Policy": "same-origin",
  "Cross-Origin-Resource-Policy": "same-origin",
  ...(!isDev && { "Strict-Transport-Security": "max-age=31536000" }), // browsers ignore it on http://localhost
};

const nextConfig: NextConfig = {
  poweredByHeader: false,
  headers: async () => [{ source: "/:path*", headers: Object.entries(SECURITY_HEADERS).map(([key, value]) => ({ key, value })) }],
  // Only for `next dev`, which otherwise refuses its scripts to this address: the page shows, and nothing on it works.
  allowedDevOrigins: ["127.0.0.1"],
  cacheComponents: true,
  partialPrefetching: true,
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
