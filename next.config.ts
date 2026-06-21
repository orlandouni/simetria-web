import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "simetria-media.s3.us-east-1.amazonaws.com",
      },
      {
        protocol: "https",
        hostname:
          "amplify-simetriaweb-orlan-simetriamediabucket7a421-nokeiwfgynyd.s3.us-east-1.amazonaws.com",
      },
    ],
  },
};

export default nextConfig;