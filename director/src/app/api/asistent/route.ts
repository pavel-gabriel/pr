import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  MAX_MESSAGE_CHARS,
  parseQuery,
  searchListings,
  type AssistantContext,
} from "@/lib/assistant";
import { checkRateLimit, trustedClientIp } from "@/lib/rate-limit";
import { hashIp } from "@/lib/safe";
import type { City, ListingCategory, ListingTag } from "@/lib/types";

// Limite pe baza de date (vezi lib/rate-limit.ts): per IP (hash) și global.
const IP_WINDOW_SECONDS = 60;
const IP_MAX_PER_MINUTE = 6;
const IP_DAY_SECONDS = 24 * 60 * 60;
const IP_MAX_PER_DAY = 60;
const GLOBAL_DAY_MAX = 3000; // plafon de cost pentru întregul site

export async function POST(request: Request) {
  const ipHash = hashIp(trustedClientIp(request.headers));
  const [minuteOk, dayOk, globalOk] = await Promise.all([
    checkRateLimit(`asistent:min:${ipHash}`, IP_WINDOW_SECONDS, IP_MAX_PER_MINUTE),
    checkRateLimit(`asistent:zi:${ipHash}`, IP_DAY_SECONDS, IP_MAX_PER_DAY),
    checkRateLimit("asistent:global:zi", IP_DAY_SECONDS, GLOBAL_DAY_MAX),
  ]);
  if (!minuteOk || !dayOk) {
    return NextResponse.json(
      { error: "Prea multe cereri — încearcă din nou peste puțin timp." },
      { status: 429 }
    );
  }
  if (!globalOk) {
    return NextResponse.json(
      { error: "Asistentul este momentan indisponibil — încearcă mai târziu." },
      { status: 429 }
    );
  }

  let message: string;
  try {
    const body = await request.json();
    message = String(body.message ?? "").trim();
  } catch {
    return NextResponse.json({ error: "Cerere invalidă." }, { status: 400 });
  }
  if (!message || message.length > MAX_MESSAGE_CHARS) {
    return NextResponse.json(
      { error: `Scrie un mesaj de maximum ${MAX_MESSAGE_CHARS} de caractere.` },
      { status: 400 }
    );
  }

  const admin = createAdminClient();
  const [{ data: cities }, { data: categories }, { data: tags }] = await Promise.all([
    admin.from("cities").select("*"),
    admin.from("listing_categories").select("*").order("sort_order"),
    admin.from("listing_tags").select("*"),
  ]);
  const context: AssistantContext = {
    cities: (cities ?? []) as City[],
    categories: (categories ?? []) as ListingCategory[],
    tags: (tags ?? []) as ListingTag[],
  };

  const filters = await parseQuery(message, context);
  const { listings, relaxed } = await searchListings(filters, context);

  let reply = filters.reply;
  if (listings.length === 0) {
    reply =
      "Nu am găsit încă nimic potrivit în director pentru cererea asta. " +
      "Încearcă o altă categorie sau specialitate — sau, dacă e localul tău, adaugă-l gratuit!";
  } else {
    // Plasările plătite apar primele: o spunem explicit, nu o lăsăm pe seama modelului.
    if (listings.some((l) => l.is_featured)) {
      reply +=
        " Rezultatele marcate „Promovat” sunt reclame plătite și apar primele; restul sunt ordonate după ratingul Google.";
    }
    if (relaxed) {
      reply += " Nu am găsit potriviri exacte, dar iată cele mai apropiate:";
    }
  }

  return NextResponse.json({
    reply,
    listings: listings.map((l) => ({
      name: l.name,
      slug: l.slug,
      category: l.category?.name ?? "",
      icon: l.category?.icon ?? "🏪",
      city: l.city?.name ?? "",
      rating: l.google_rating,
      rating_count: l.google_rating_count,
      image: l.images[0] ?? null,
      is_featured: l.is_featured,
      tags: (l.tags ?? []).map((t) => t.name).slice(0, 3),
    })),
  });
}
