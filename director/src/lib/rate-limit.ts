import { createAdminClient } from "@/lib/supabase/admin";

/**
 * Rate limiting pe baza de date (funcționează pe serverless: contorul nu
 * depinde de instanța care primește cererea). Folosește funcția SQL
 * `check_rate_limit` (vezi migrarea 0010) — incrementare atomică pe
 * (cheie, fereastră de timp). Cheia conține DOAR hash-ul IP-ului.
 *
 * Dacă baza de date nu răspunde (sau funcția nu există încă), cădem pe un
 * contor în memorie, mai strict — mai bine un plafon imperfect decât niciunul.
 */
const memory = new Map<string, { count: number; resetAt: number }>();

function memoryCheck(key: string, windowSeconds: number, max: number): boolean {
  const now = Date.now();
  if (memory.size > 5000) memory.clear();
  const entry = memory.get(key);
  if (!entry || entry.resetAt <= now) {
    memory.set(key, { count: 1, resetAt: now + windowSeconds * 1000 });
    return true;
  }
  entry.count += 1;
  return entry.count <= max;
}

/** Întoarce true dacă cererea e permisă, false dacă limita a fost depășită. */
export async function checkRateLimit(
  key: string,
  windowSeconds: number,
  max: number
): Promise<boolean> {
  try {
    const admin = createAdminClient();
    const { data, error } = await admin.rpc("check_rate_limit", {
      p_key: key,
      p_window_seconds: windowSeconds,
      p_max: max,
    });
    if (error || typeof data !== "boolean") throw error ?? new Error("răspuns invalid");
    return data;
  } catch {
    // Fallback strict: o treime din limita normală.
    return memoryCheck(key, windowSeconds, Math.max(1, Math.floor(max / 3)));
  }
}

/**
 * IP-ul vizitatorului pentru plafonare, din antete pe care clientul nu le
 * poate falsifica:
 *  1. `x-vercel-forwarded-for` — pus de Vercel, care suprascrie orice valoare
 *     trimisă de client;
 *  2. altfel, ULTIMA intrare din `x-forwarded-for`: fiecare proxy adaugă la
 *     coadă adresa de la care a primit cererea, deci ultima o scrie cel mai
 *     apropiat proxy de încredere. Prima intrare vine de la client și poate fi
 *     inventată la fiecare cerere, ocolind plafonul per IP.
 * `x-real-ip` nu se mai folosește: pe un host care nu îl suprascrie, e
 * controlat de client. Valoarea se hash-uiește apoi (hashIp) — IP-ul brut nu
 * se stochează niciodată.
 */
export function trustedClientIp(headers: Headers): string {
  const last = (value: string | null) =>
    value?.split(",").at(-1)?.trim() || "";
  return (
    last(headers.get("x-vercel-forwarded-for")) ||
    last(headers.get("x-forwarded-for")) ||
    "necunoscut"
  );
}
