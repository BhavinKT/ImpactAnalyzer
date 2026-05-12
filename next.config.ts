import type { NextConfig } from "next";

const repoName = process.env.GITHUB_REPOSITORY?.split("/")[1] ?? "";
const isStaticExport = process.env.STATIC_EXPORT === "true";
const basePath = isStaticExport && repoName.length > 0 ? `/${repoName}` : "";

const nextConfig: NextConfig = {
  output: isStaticExport ? "export" : undefined,
  trailingSlash: isStaticExport,
  images: {
    unoptimized: isStaticExport,
  },
  basePath,
  assetPrefix: basePath || undefined,
};

export default nextConfig;
