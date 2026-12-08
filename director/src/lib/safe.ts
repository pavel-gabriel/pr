import { createHmac } from "node:crypto";

/**
 * Serializează JSON pentru a fi pus într-un <script type="application/ld+json">.
 * JSON.stringify nu escapează `<`, `>`, `&` sau separatorii de linie Unicode,
 * deci un nume de firmă cu `</script><script>…` ar ieși din element (XSS).
 */
export function jsonLdString(data: unknown): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

type UrlKind = "web" | "mailto" | "tel";

/**
 * Întoarce URL-ul normalizat doar dacă schema e permisă; altfel null.
 * `web` → doar http/https; `mailto` și `tel` pentru câmpurile de email/telefon.
 */
export function safeUrl(value: string | null | undefined, kind: UrlKind = "web"): string | null {
  if (!value) return null;
  const raw = value.trim();
  if (!raw || raw.length > 2048) return null;
  // Caractere de control sau spații în interior → respins (trucuri de tip "java\nscript:").
  if (/[\u0000-\u001f\u007f\s]/.test(raw)) return null;
  const allowed =
    kind === "web" ? ["http:", "https:"] : kind === "mailto" ? ["mailto:"] : ["tel:"];
  try {
    const url = new URL(raw);
    if (!allowed.includes(url.protocol)) return null;
    if (kind === "web" && !url.hostname) return null;
    return url.toString();
  } catch {
    return null;
  }
}

export function safeWebUrl(value: string | null | undefined): string | null {
  return safeUrl(value, "web");
}

/** Link tel: dintr-un număr de telefon (doar cifre, +, spații, paranteze, cratime). */
export function safeTelHref(phone: string | null | undefined): string | null {
  if (!phone) return null;
  const cleaned = phone.replace(/[\s().-]/g, "");
  if (!/^\+?\d{3,20}$/.test(cleaned)) return null;
  return `tel:${cleaned}`;
}

/** Link mailto: dintr-o adresă de email simplă. */
export function safeMailtoHref(email: string | null | undefined): string | null {
  if (!email) return null;
  const value = email.trim();
  if (!/^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:]+$/.test(value)) return null;
  return `mailto:${value}`;
}

/** Atributele standard pentru linkurile care duc în afara site-ului. */
export const OUTBOUND_LINK_PROPS = {
  target: "_blank",
  rel: "nofollow noopener noreferrer",
} as const;

/**
 * Calea de redirecționare după autentificare: un singur `/` la început, care
 * NU e urmat de `/` sau `\` (altfel `//evil.com` și `/\evil.com` ies din site).
 */
export function safeNextPath(value: string | null | undefined, fallback = "/cont"): string {
  if (!value || !/^\/(?![/\\])/.test(value)) return fallback;
  if (/[\u0000-\u001f\u007f]/.test(value)) return fallback;
  return value;
}

/** Escapează text pentru conținut/atribute XML. */
export function escapeXml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/** Extrage IP-ul clientului dintr-o cerere (antetele puse de platformă). */
export function clientIp(headers: Headers): string {
  return (
    headers.get("x-real-ip")?.trim() ||
    headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "necunoscut"
  );
}

/** Hash cu sare al IP-ului — nu stocăm niciodată adresa în clar (GDPR). */
export function hashIp(ip: string): string {
  const salt =
    process.env.RATE_LIMIT_SALT || process.env.SUPABASE_SERVICE_ROLE_KEY || "aditie-rate-limit";
  return createHmac("sha256", salt).update(ip).digest("hex").slice(0, 32);
}
