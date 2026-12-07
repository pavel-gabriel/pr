import type { NextConfig } from "next";

/**
 * Gazda de imagini: o derivăm din proiectul Supabase configurat, ca să nu
 * acceptăm orice subdomeniu *.supabase.co (orice proiect Supabase al oricui
 * putea servi imagini prin optimizatorul nostru și ne consuma cota).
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

/**
 * Antete de securitate aplicate pe tot site-ul.
 *
 * CSP: `script-src` e încă permisiv ('unsafe-inline'/'unsafe-eval') pentru că
 * Next.js injectează scripturi inline fără nonce. Restul directivelor aduc
 * totuși protecție reală: blochează deturnarea formularelor (`form-action`),
 * injecția de <base> (`base-uri`), plugin-urile (`object-src`) și încadrarea
 * în iframe străin (`frame-ancestors`). Întărirea pe bază de nonce se face
 * separat, în proxy.ts, pentru a putea fi testată fără a rupe paginile.
 */
const csp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: https://${supabaseImageHost()}`,
  `media-src 'self' blob: https://${supabaseImageHost()}`,
  "font-src 'self' data:",
  `connect-src 'self' https://${supabaseImageHost()} https://api.stripe.com`,
  "frame-src https://js.stripe.com https://hooks.stripe.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self' https://checkout.stripe.com",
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
  output: "standalone",

  experimental: {
    serverActions: {
      // Vercel limitează payload-ul unei funcții serverless la 4,5 MB, deci
      // o valoare mai mare nu ar avea efect în producție. Codul validează
      // oricum fiecare fișier separat.
      bodySizeLimit: "4mb",
    },
  },

  images: {
    remotePatterns: [
      { protocol: "https", hostname: supabaseImageHost() },
    ],
  },

  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      {
        // Meniurile QR trebuie să poată fi încorporate de restaurant pe
        // propriul site, deci aici nu blocăm încadrarea în iframe.
        source: "/m/:path*",
        headers: [
          { key: "X-Frame-Options", value: "" },
          {
            key: "Content-Security-Policy",
            value: csp.replace("frame-ancestors 'self'", "frame-ancestors *"),
          },
        ],
      },
    ];
  },

  async redirects() {
    // Vechiul site static (live-website/) avea adrese .html indexate în
    // Google. Le păstrăm cu redirect permanent (Next trimite 308, pe care
    // Google îl tratează la fel ca 301) ca să nu pierdem poziționarea.
    const map: Record<string, string> = {
      "/index.html": "/",
      "/servicii.html": "/servicii",
      "/seo.html": "/servicii/seo",
      "/smm.html": "/servicii/social-media",
      "/dmp.html": "/servicii/marketing-digital",
      "/despre.html": "/despre",
      "/contact.html": "/contact",
      "/na.html": "/",
    };
    return Object.entries(map).map(([source, destination]) => ({
      source,
      destination,
      permanent: true,
    }));
  },
};

export default nextConfig;
