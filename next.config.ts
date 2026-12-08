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
 * Antete de securitate independente de rută.
 *
 * CSP NU e aici: are nevoie de un nonce per cerere, deci se construiește în
 * `src/proxy.ts`. O singură sursă de adevăr — două antete CSP s-ar aplica
 * simultan și ar fi imposibil de urmărit ce blochează ce.
 */
const securityHeaders = [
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
        // propriul site. `frame-ancestors` pentru /m/* se pune în proxy.ts.
        source: "/m/:path*",
        headers: [{ key: "X-Frame-Options", value: "" }],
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
