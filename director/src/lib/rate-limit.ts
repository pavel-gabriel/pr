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
