import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Tombol dev Next.js menutupi bar simpan di bawah layar.
  devIndicators: false,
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
