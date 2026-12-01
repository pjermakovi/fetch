import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@electric-sql/pglite"],
  images: { unoptimized: true },
  experimental: { serverActions: { bodySizeLimit: "8mb" } },
};

export default nextConfig;
