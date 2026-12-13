import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pdfkit loads font metric files from disk at runtime; keep it out of the bundle.
  serverExternalPackages: ["pdfkit"],
  // ...and make sure those font files are shipped with the serverless functions (Vercel).
  outputFileTracingIncludes: { "/api/**/*": ["./node_modules/pdfkit/js/data/**/*"] },
  experimental: {
    serverActions: { bodySizeLimit: "12mb" }, // lease / certificate / notice uploads
  },
};

export default nextConfig;
