import type { NextConfig } from "next";

type RemotePattern = NonNullable<
  NonNullable<NextConfig["images"]>["remotePatterns"]
>[number];

function getR2RemotePattern(): RemotePattern | null {
  const raw = process.env.NEXT_PUBLIC_R2_PUBLIC_URL?.trim();
  if (!raw || raw.includes("your_")) return null;
  try {
    const parsed = new URL(raw);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return null;
    }
    return {
      protocol: parsed.protocol.replace(":", "") as "https" | "http",
      hostname: parsed.hostname,
      port: parsed.port || "",
      pathname: `${parsed.pathname.replace(/\/+$/, "")}/**`,
    };
  } catch {
    return null;
  }
}

const r2CustomPattern = getR2RemotePattern();

const nextConfig: NextConfig = {
  async redirects() {
    return [
      {
        source: "/thu-vien-tai-lieu",
        destination: "/resources",
        permanent: true,
      },
      {
        source: "/thu-vien-tai-lieu/:slug",
        destination: "/resources/:slug",
        permanent: true,
      },
      {
        source: "/events",
        destination: "/",
        permanent: false,
      },
    ];
  },
  images: {
    // Only our own bucket: on shared hosts (*.r2.dev, Firebase Storage, ...)
    // anyone can upload files and have them processed by our image optimizer.
    remotePatterns: r2CustomPattern ? [r2CustomPattern] : [],
  },
};

export default nextConfig;
