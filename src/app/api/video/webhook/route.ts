import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { persistVideo } from "@/lib/video/fal";

interface FalWebhookBody {
  request_id?: string;
  status?: string;
  payload?: { video?: { url?: string } };
  error?: unknown;
}

/** Singurele stări din care un job poate fi finalizat. */
const OPEN_STATUSES = ["pending", "processing"];

function sha256(value: string): Buffer {
  return createHash("sha256").update(value).digest();
}

/**
 * Verifică secretul partajat (FAL_WEBHOOK_SECRET) din `?token=` — comparație
 * în timp constant. Dacă secretul nu e configurat, refuzăm (fail closed).
 */
function isAuthorized(request: Request): boolean {
  const secret = process.env.FAL_WEBHOOK_SECRET;
  if (!secret) return false;
  const provided = new URL(request.url).searchParams.get("token") ?? "";
  return timingSafeEqual(sha256(provided), sha256(secret));
}

/** Finalizează un job din Studio-ul de promovare (promo_videos). */
async function handlePromoJob(
  job: { id: string; owner_id: string; status: string },
  body: FalWebhookBody
) {
  const admin = createAdminClient();
  if (!OPEN_STATUSES.includes(job.status)) return NextResponse.json({ ok: true });

  const falVideoUrl = body.payload?.video?.url;
  if (body.status !== "OK" || !falVideoUrl) {
    await admin
      .from("promo_videos")
      .update({
        status: "failed",
        error:
          typeof body.error === "string" ? body.error : "Generarea a eșuat la furnizor",
        completed_at: new Date().toISOString(),
      })
      .eq("id", job.id)
      .in("status", OPEN_STATUSES);
    return NextResponse.json({ ok: true });
  }

  try {
    const publicUrl = await persistVideo(falVideoUrl, `promo-${job.owner_id}`, job.id);
    await admin
      .from("promo_videos")
      .update({
        status: "done",
        result_video_url: publicUrl,
        completed_at: new Date().toISOString(),
      })
      .eq("id", job.id)
      .in("status", OPEN_STATUSES);
  } catch (e) {
    await admin
      .from("promo_videos")
      .update({
        status: "failed",
        error: e instanceof Error ? e.message : "Salvarea clipului a eșuat",
        completed_at: new Date().toISOString(),
      })
      .eq("id", job.id)
      .in("status", OPEN_STATUSES);
  }
  return NextResponse.json({ ok: true });
}

/**
 * Webhook fal.ai — apelat la finalizarea unui job de generare video.
 * Payload: { request_id, status: "OK" | "ERROR", payload | error }.
 *
 * Cererea trebuie să poarte secretul partajat (`?token=`), altfel 401.
 * Jobul e identificat după request_id și poate fi finalizat o singură dată
 * (tranziție condiționată pending/processing → done/failed).
 */
export async function POST(request: Request) {
  if (!isAuthorized(request)) {
    return NextResponse.json({ error: "Neautorizat" }, { status: 401 });
  }

  let body: FalWebhookBody;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "JSON invalid" }, { status: 400 });
  }

  const requestId = body.request_id;
  if (!requestId || typeof requestId !== "string") {
    return NextResponse.json({ error: "request_id lipsă" }, { status: 400 });
  }

  const admin = createAdminClient();
  const { data: job } = await admin
    .from("video_jobs")
    .select("*")
    .eq("provider_request_id", requestId)
    .maybeSingle();

  // Jobul poate fi și din Studio-ul de promovare (tabel separat).
  if (!job) {
    const { data: promoJob } = await admin
      .from("promo_videos")
      .select("*")
      .eq("provider_request_id", requestId)
      .maybeSingle();
    if (!promoJob) {
      return NextResponse.json({ error: "Job necunoscut" }, { status: 404 });
    }
    return handlePromoJob(promoJob, body);
  }
  if (!OPEN_STATUSES.includes(job.status)) {
    return NextResponse.json({ ok: true }); // livrare duplicată — idempotent
  }

  const fail = async (message: string) => {
    await admin
      .from("video_jobs")
      .update({
        status: "failed",
        error: message,
        completed_at: new Date().toISOString(),
      })
      .eq("id", job.id)
      .in("status", OPEN_STATUSES);
  };

  if (body.status !== "OK") {
    await fail(
      typeof body.error === "string" ? body.error : "Generarea a eșuat la furnizor"
    );
    return NextResponse.json({ ok: true });
  }

  const falVideoUrl = body.payload?.video?.url;
  if (!falVideoUrl || typeof falVideoUrl !== "string") {
    await fail("Răspuns fără URL video");
    return NextResponse.json({ ok: true });
  }

  try {
    const publicUrl = await persistVideo(falVideoUrl, job.restaurant_id, job.id);
    // Tranziție condiționată: doar un job încă deschis poate deveni „done”,
    // deci o livrare repetată nu mai atinge meniul.
    const { data: finished } = await admin
      .from("video_jobs")
      .update({
        status: "done",
        result_video_url: publicUrl,
        completed_at: new Date().toISOString(),
      })
      .eq("id", job.id)
      .in("status", OPEN_STATUSES)
      .select("id");
    if (!finished || finished.length === 0) {
      return NextResponse.json({ ok: true });
    }

    // Doar clipurile 16:9 intră în meniu; cele verticale sunt pentru
    // social media și rămân descărcabile din istoric.
    if (job.menu_item_id && job.aspect_ratio !== "9:16") {
      // Apărare în adâncime: produsul trebuie să aparțină aceluiași
      // restaurant ca jobul, altfel nu scriem nimic.
      const { data: item } = await admin
        .from("menu_items")
        .select("id, restaurant_id")
        .eq("id", job.menu_item_id)
        .maybeSingle();
      if (item && item.restaurant_id === job.restaurant_id) {
        await admin
          .from("menu_items")
          .update({ video_url: publicUrl })
          .eq("id", item.id)
          .eq("restaurant_id", job.restaurant_id);
      }
    }
  } catch (e) {
    await fail(e instanceof Error ? e.message : "Salvarea clipului a eșuat");
  }

  return NextResponse.json({ ok: true });
}
