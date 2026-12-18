import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { findDueMonitors, generateMonitorReport } from "@/lib/seo/monitor";
import { createAdminClient } from "@/lib/supabase/admin";

export const maxDuration = 300;

/**
 * Cron-ul zilnic. Face două lucruri:
 *
 *  1. generează rapoartele SEO scadente (max 5 pe rulare, ca să încapă în
 *     timpul de execuție); fiecare monitor primește raport doar dacă au trecut
 *     28 de zile de la ultimul;
 *  2. stinge promovările expirate din director.
 *
 * Autorizare: doar header `Authorization: Bearer $CRON_SECRET` (Vercel Cron
 * îl trimite automat). Secretul nu se acceptă în query string — ajunge în
 * loguri și în Referer.
 */
function sha256(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "CRON_SECRET neconfigurat" }, { status: 503 });
  }
  const auth = request.headers.get("authorization") ?? "";
  // Hash-uim ambele părți ca să avem buffere de lungime egală (timingSafeEqual).
  if (!timingSafeEqual(sha256(auth), sha256(`Bearer ${secret}`))) {
    return NextResponse.json({ error: "Neautorizat" }, { status: 401 });
  }

  // ── Promovări expirate ───────────────────────────────────────────────
  // `listings.featured_until` era scris de webhook-ul directorului, dar nimic
  // nu îl verifica la citire: o listare rămânea promovată (și prima în
  // rezultate) la nesfârșit dacă webhook-ul rata expirarea. Ordonarea se face
  // doar pe `is_featured`, deci îl stingem aici.
  let expiredFeatured: number | null = null;
  try {
    const admin = createAdminClient();
    const { data, error } = await admin
      .from("listings")
      .update({ is_featured: false })
      .eq("is_featured", true)
      .not("featured_until", "is", null)
      .lt("featured_until", new Date().toISOString())
      .select("id");
    if (error) {
      console.error("[cron] stingerea promovărilor expirate a eșuat:", error.message);
    } else {
      expiredFeatured = data?.length ?? 0;
    }
  } catch (e) {
    // Nu oprim rapoartele SEO pentru o eroare la cealaltă sarcină.
    console.error("[cron] stingerea promovărilor expirate a eșuat:", e);
  }

  const due = await findDueMonitors(5);
  const results: { monitor: string; url: string; ok: boolean; error?: string }[] = [];

  // Secvențial — PSI are rate limits, iar rulările sunt puține per batch.
  for (const monitor of due) {
    try {
      await generateMonitorReport(monitor);
      results.push({ monitor: monitor.id, url: monitor.url, ok: true });
    } catch (e) {
      results.push({
        monitor: monitor.id,
        url: monitor.url,
        ok: false,
        error: e instanceof Error ? e.message : "eroare",
      });
    }
  }

  return NextResponse.json({ processed: results.length, results, expiredFeatured });
}
