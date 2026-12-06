import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  cacheComponents: true,
  partialPrefetching: true,
  experimental: {
    inlineCss: true,
    agentUpgrade: "security",
  },
  async redirects() {
    return [
      {
        source: "/terms-of-service",
        destination: "/privacy",
        permanent: true,
      },
      {
        source: "/privacy-policy",
        destination: "/privacy",
        permanent: true,
      },
      {
        source: "/terms",
        destination: "/privacy",
        permanent: true,
      },
    ];
  },
  turbopack: {
    rules: {
      "admin.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
