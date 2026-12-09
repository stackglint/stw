import type { NextConfig } from "next";

// Leave NEXT_PUBLIC_BASE_PATH empty for stackglint.net; set it only when hosting under a sub-path.
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? "";

const config: NextConfig = {
  output: "export",
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
};

export default config;
