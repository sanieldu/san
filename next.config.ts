import type { NextConfig } from "next";

const config: NextConfig = {
  // Build plain static files: no server, no database.
  output: "export",
  images: { unoptimized: true },
  turbopack: { root: import.meta.dirname },
};

export default config;
