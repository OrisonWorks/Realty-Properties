import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // pdfkit loads font metric files from disk at runtime; keep it out of the bundle.
  serverExternalPackages: ["pdfkit"],
  // ...and make sure those font files are shipped with the serverless functions (Vercel).
  // (pdfkit 0.21 loads its standard fonts from js/standard-fonts/*.cjs via a dynamic require.)
  outputFileTracingIncludes: { "/api/**/*": ["./node_modules/pdfkit/js/**/*"] },
  experimental: {
    serverActions: { bodySizeLimit: "12mb" }, // lease / certificate / notice uploads
  },
};

export default nextConfig;
