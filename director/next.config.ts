import type { NextConfig } from "next";

// Pe Vercel lăsăm Next.js în modul implicit: platforma își face singură
// împachetarea. Output-ul standalone (necesar doar imaginii Docker) mută
// build-ul astfel încât Vercel îl caută în rădăcina repo-ului, nu în
// director/ — de unde ENOENT pe .next/package.json la deploy.
const isVercel = Boolean(process.env.VERCEL);

/**
 * Gazda de imagini: derivată din proiectul Supabase configurat, ca să nu
 * acceptăm orice subdomeniu *.supabase.co prin optimizatorul de imagini.
 */
function supabaseImageHost(): string {
  const raw = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (raw) {
    try {
      return new URL(raw).hostname;
    } catch {
      /* cade pe varianta generică mai jos */
    }
  }
  return "*.supabase.co";
}

const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https://${supabaseImageHost()}`,
  "font-src 'self' data:",
  `connect-src 'self' https://${supabaseImageHost()}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
  "upgrade-insecure-requests",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  {
    key: "Permissions-Policy",
    value: "camera=(), microphone=(), geolocation=(), payment=()",
  },
  { key: "X-DNS-Prefetch-Control", value: "off" },
];

const nextConfig: NextConfig = {
  ...(isVercel
    ? {}
    : {
        output: "standalone",
        // Aplicația are propriul package-lock; fără asta Next tratează
        // repo-ul părinte drept workspace root și imbrichează output-ul.
        outputFileTracingRoot: __dirname,
      }),

  experimental: {
    serverActions: {
      // Vercel limitează payload-ul unei funcții serverless la 4,5 MB.
      bodySizeLimit: "4mb",
    },
  },

  images: {
    remotePatterns: [
      { protocol: "https", hostname: supabaseImageHost() },
    ],
  },

  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
