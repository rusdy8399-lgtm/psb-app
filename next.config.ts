import type { NextConfig } from "next";

const remotePatterns: Array<{
  protocol: "http" | "https";
  hostname: string;
  port?: string;
  pathname?: string;
}> = [
    {
      protocol: "https",
      hostname: "images.unsplash.com",
    },
    {
      protocol: "https",
      hostname: "api.dicebear.com",
    },
    {
      protocol: "https",
      hostname: "firebasestorage.googleapis.com",
    },
    {
      protocol: "https",
      hostname: "*.r2.dev",
    },
    {
      protocol: "https",
      hostname: "**.r2.dev",
    },
    {
      protocol: "https",
      hostname: "pub-af3908bb47c74f1b9fd5abb374744939.r2.dev",
    },
    {
      protocol: "https",
      hostname: "*.r2.cloudflarestorage.com",
    },
    {
      protocol: "https",
      hostname: "**.r2.cloudflarestorage.com",
    },
  ];

// Add custom domain from R2_PUBLIC_URL if present and not already matched
if (process.env.R2_PUBLIC_URL) {
  try {
    const customHost = new URL(process.env.R2_PUBLIC_URL).hostname;
    if (
      customHost &&
      !remotePatterns.some((pattern) => pattern.hostname === customHost)
    ) {
      remotePatterns.push({
        protocol: "https",
        hostname: customHost,
      });
    }
  } catch {
    // ignore invalid URL
  }
}

const securityHeaders = [
  {
    key: "X-Frame-Options",
    value: "SAMEORIGIN",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=()",
  },
];

const nextConfig: NextConfig = {
  images: {
    formats: ["image/avif", "image/webp"],
    qualities: [25, 50, 75, 80, 85, 90, 100],
    remotePatterns,
  },
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [
          {
            type: "host",
            value: "project-98lnv.vercel.app",
          },
        ],
        destination: "https://www.pesantrenbali.my.id/:path*",
        permanent: true,
      },
      {
        source: "/ppdb/sukses",
        destination: "/pendaftaran/sukses",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;