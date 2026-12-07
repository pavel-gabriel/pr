"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { PLANS } from "@/lib/plans";
import {
  fetchJobResult,
  isVideoConfigured,
  persistVideo,
  submitVideoJob,
} from "@/lib/video/fal";
import { getOwnedRestaurant } from "../actions";

/** Începutul lunii de facturare curente (calendaristică, UTC — determinist). */
function monthStart(): string {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
}

/**
 * Generările video consumate luna aceasta de CONTUL curent, indiferent de
 * unde au fost create: clipurile din meniu (video_jobs, pe toate restaurantele
 * contului) + clipurile din Studio (promo_videos). Tot ce nu a eșuat consumă
 * din cotă. E singura sursă de adevăr pentru cota video — o folosesc și
 * meniul, și Studio-ul, și paginile de afișare.
 *
 * Contul vine din sesiune, nu din argument (funcția e un Server Action
 * apelabil din client): parametrul vechi `_restaurantId` e ignorat.
 */
export async function videosUsedThisMonth(_restaurantId?: string): Promise<number> {
  void _restaurantId;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return 0;

  const admin = createAdminClient();
  const since = monthStart();

  const { data: restaurants, error: restaurantsError } = await admin
    .from("restaurants")
    .select("id")
    .eq("owner_id", user.id);
  if (restaurantsError) throw new Error("Nu am putut citi restaurantele contului.");

  const [promo, menu] = await Promise.all([
    admin
      .from("promo_videos")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", user.id)
      .neq("status", "failed")
      .gte("created_at", since),
    (restaurants ?? []).length > 0
      ? admin
          .from("video_jobs")
          .select("id", { count: "exact", head: true })
          .in(
            "restaurant_id",
            (restaurants ?? []).map((r) => r.id)
          )
          .neq("status", "failed")
          .gte("created_at", since)
      : Promise.resolve({ count: 0, error: null }),
  ]);
  if (promo.error || menu.error) {
    throw new Error("Nu am putut calcula generările video folosite.");
  }
  return (promo.count ?? 0) + (menu.count ?? 0);
}

function videoError(message: string): never {
  redirect(`/app/video?error=${encodeURIComponent(message)}`);
}

export async function generateVideo(formData: FormData) {
  const restaurant = await getOwnedRestaurant();
  if (!restaurant) redirect("/app");

  if (!isVideoConfigured()) {
    videoError("Generarea video nu este configurată încă (lipsește cheia fal.ai).");
  }

  const itemId = String(formData.get("item_id") ?? "");
  const customPrompt = String(formData.get("prompt") ?? "").trim();
  const requestedRatio = String(formData.get("aspect_ratio") ?? "16:9");
  // Exportul vertical e beneficiu de plan Pro (trial-ul îl are ca demo).
  const canVertical = restaurant.plan === "pro" || restaurant.plan === "trial";
  const aspectRatio = (
    requestedRatio === "9:16" && canVertical ? "9:16" : "16:9"
  ) as "16:9" | "9:16";

  // Autorizare: cu clientul utilizatorului (RLS) confirmăm că restaurantul îi
  // aparține (getOwnedRestaurant) și că preparatul e al acelui restaurant.
  // Id-ul restaurantului vine din sesiune, niciodată din formular.
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/app/video");

  const { data: item, error: itemError } = await supabase
    .from("menu_items")
    .select("id, image_url, name")
    .eq("id", itemId)
    .eq("restaurant_id", restaurant.id)
    .maybeSingle();
  if (itemError) {
    videoError("Nu am putut verifica preparatul. Încearcă din nou.");
  }
  if (!item?.image_url) {
    videoError("Preparatul are nevoie de o poză înainte de a genera un clip.");
  }

  // Scrierile în video_jobs merg doar prin service role (nu există politici
  // de INSERT/UPDATE pentru utilizatori).
  const admin = createAdminClient();

  // Cota se rezervă ATOMIC: inserăm întâi jobul, apoi numărăm (jobul propriu
  // inclus). Dintre cererile paralele, cea care comite ultima vede toate
  // celelalte, deci nu pot trece mai multe decât permite planul. La depășire
  // ștergem jobul rezervat — fără apel către fal.ai și fără cotă consumată.
  const { data: job, error: insertError } = await admin
    .from("video_jobs")
    .insert({
      restaurant_id: restaurant.id,
      menu_item_id: item.id,
      source_image_url: item.image_url,
      prompt: customPrompt || null,
      aspect_ratio: aspectRatio,
    })
    .select("id")
    .single();
  if (insertError || !job) {
    videoError("Nu am putut crea jobul. Încearcă din nou.");
  }

  const limit = PLANS[restaurant.plan].videosPerMonth;
  let used: number | null = null;
  try {
    used = await videosUsedThisMonth();
  } catch {
    used = null;
  }
  if (used === null || used > limit) {
    const { error: releaseError } = await admin
      .from("video_jobs")
      .delete()
      .eq("id", job.id);
    if (releaseError) {
      // Dacă ștergerea eșuează, jobul se marchează eșuat ca să nu consume cota.
      await admin
        .from("video_jobs")
        .update({ status: "failed", error: "Cotă depășită" })
        .eq("id", job.id);
    }
    if (used === null) {
      videoError("Nu am putut verifica cota de generări. Încearcă din nou.");
    }
    videoError(
      `Ai folosit toate cele ${limit} generări din planul ${PLANS[restaurant.plan].name} luna aceasta. Treci la un plan superior din pagina Abonament.`
    );
  }

  let requestId: string | null = null;
  let submitError: string | null = null;
  try {
    requestId = await submitVideoJob({
      imageUrl: item.image_url,
      prompt: customPrompt || undefined,
      aspectRatio,
    });
  } catch (e) {
    submitError = e instanceof Error ? e.message : "Trimiterea către fal.ai a eșuat";
  }

  if (!requestId) {
    // Nimic nu a plecat către fal.ai: marcăm jobul eșuat (nu consumă cota).
    const { error: failError } = await admin
      .from("video_jobs")
      .update({ status: "failed", error: submitError ?? "Trimiterea către fal.ai a eșuat" })
      .eq("id", job.id);
    if (failError) {
      // Ultima plasă: ștergem jobul ca să nu rămână „pending” și să blocheze cota.
      await admin.from("video_jobs").delete().eq("id", job.id);
    }
    videoError("Trimiterea către fal.ai a eșuat — verifică cheia FAL_KEY.");
  }

  // Clipul a plecat deja către fal.ai (se facturează): salvarea request-ului
  // e critică, altfel webhook-ul nu mai poate lega rezultatul de job.
  let saveError = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const { error } = await admin
      .from("video_jobs")
      .update({ provider_request_id: requestId, status: "processing" })
      .eq("id", job.id);
    saveError = error;
    if (!error) break;
  }
  if (saveError) {
    // Păstrăm request-ul în mesajul de eroare pentru reconciliere manuală;
    // jobul eșuat nu consumă cota utilizatorului.
    await admin
      .from("video_jobs")
      .update({
        status: "failed",
        error: `Nu s-a putut salva request-ul fal.ai ${requestId}: ${saveError.message}`,
      })
      .eq("id", job.id);
    videoError(
      "Clipul a fost trimis, dar nu am putut salva jobul. Nu ți s-a consumat din cotă — încearcă din nou sau scrie-ne dacă problema persistă."
    );
  }

  revalidatePath("/app/video");
  redirect("/app/video");
}

/** Fallback manual: interoghează fal.ai pentru un job încă în procesare
 *  (util în dezvoltare, unde webhook-ul nu poate ajunge la localhost). */
export async function refreshJob(formData: FormData) {
  const restaurant = await getOwnedRestaurant();
  if (!restaurant) redirect("/app");

  const jobId = String(formData.get("job_id") ?? "");
  // Autorizare cu clientul utilizatorului: jobul trebuie să fie al
  // restaurantului lui (RLS + filtrul explicit).
  const supabase = await createClient();
  const { data: job } = await supabase
    .from("video_jobs")
    .select("*")
    .eq("id", jobId)
    .eq("restaurant_id", restaurant.id)
    .maybeSingle();

  if (job?.provider_request_id && job.status === "processing") {
    const admin = createAdminClient();
    let writeError: string | null = null;

    try {
      const result = await fetchJobResult(job.provider_request_id);
      if (result.status === "done" && result.videoUrl) {
        const publicUrl = await persistVideo(result.videoUrl, restaurant.id, job.id);
        const { error: doneError } = await admin
          .from("video_jobs")
          .update({
            status: "done",
            result_video_url: publicUrl,
            completed_at: new Date().toISOString(),
          })
          .eq("id", job.id);
        if (doneError) {
          writeError = "Nu am putut salva rezultatul clipului.";
        } else if (job.menu_item_id && job.aspect_ratio !== "9:16") {
          // Doar clipurile 16:9 intră în meniu; cele verticale sunt pentru
          // social media și rămân descărcabile din istoric.
          const { error: itemError } = await admin
            .from("menu_items")
            .update({ video_url: publicUrl })
            .eq("id", job.menu_item_id)
            .eq("restaurant_id", restaurant.id);
          if (itemError) writeError = "Clipul e gata, dar nu am putut să-l atașez preparatului.";
        }
      } else if (result.status === "failed") {
        const { error: failedError } = await admin
          .from("video_jobs")
          .update({ status: "failed", error: result.error ?? "Generare eșuată" })
          .eq("id", job.id);
        if (failedError) writeError = "Nu am putut actualiza starea jobului.";
      }
    } catch {
      // Interogarea a eșuat — jobul rămâne în procesare, se poate reîncerca.
    }

    if (writeError) videoError(writeError);
  }

  revalidatePath("/app/video");
  redirect("/app/video");
}
