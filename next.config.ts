import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  images: {
    // Uploaded photos, crests and covers live in the school's Cloudinary account; only that
    // account's images can go through Next's image optimiser.
    remotePatterns: [new URL("https://res.cloudinary.com/dewxjdmd2/image/upload/**")],
  },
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
