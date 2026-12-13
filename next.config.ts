import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pdfkit loads font metric files from disk at runtime; keep it out of the bundle.
  serverExternalPackages: ["pdfkit"],
  experimental: {
    serverActions: { bodySizeLimit: "12mb" }, // lease / certificate / notice uploads
  },
};

export default nextConfig;
