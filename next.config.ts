import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  // Важат за самите страници; тези в netlify.toml стигат само до файловете
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Frame-Options", value: "DENY" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(self)" },
        ],
      },
      // Картата на София стои в рамка вътре в /live – само от нашия сайт
      { source: "/sofia/karta.html", headers: [{ key: "X-Frame-Options", value: "SAMEORIGIN" }] },
    ];
  },
  // Номер на версията (комитът в Netlify) – по него отвореният сайт разбира, че има обновяване
  env: { NEXT_PUBLIC_VERSION: process.env.COMMIT_REF ?? "local" },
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
