"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { PLANS } from "@/lib/plans";
import type { Plan } from "@/lib/types";
import {
  STUDIO_PROMPTS,
  fetchJobResult,
  isVideoConfigured,
  persistVideo,
  submitVideoJob,
} from "@/lib/video/fal";
import {
  adaptContent,
  generateCampaign,
  generateContentCalendar,
  generatePromoPost,
  generateReelsScript,
  generateReviewReply,
  isTextAiConfigured,
} from "@/lib/ai";
import { findOccasion } from "@/lib/occasions";
import { getOwnedRestaurant } from "../actions";
import { videosUsedThisMonth } from "../video/actions";
import {
  parseIssuedPaths,
  publicUrl,
  removeUploads,
  verifyUploadedImage,
} from "@/lib/upload/server";
import { UPLOAD_MESSAGES, UPLOAD_PURPOSES } from "@/lib/upload/shared";

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/app/studio");
  return user;
}

/** Planul contului = planul restaurantului (dacă există), altfel trial. */
async function currentPlan(): Promise<Plan> {
  const restaurant = await getOwnedRestaurant();
  return restaurant?.plan ?? "trial";
}

/** Începutul lunii de facturare curente (calendaristică, UTC — ca la video). */
function monthStart(): string {
  const d = new Date();
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), 1)).toISOString();
}

async function textsUsedThisMonth(userId: string): Promise<number> {
  const admin = createAdminClient();
  const { count, error } = await admin
    .from("promo_texts")
    .select("id", { count: "exact", head: true })
    .eq("owner_id", userId)
    .gte("created_at", monthStart());
  if (error) throw new Error("Nu am putut calcula generările de text folosite.");
  return count ?? 0;
}

// ── Freemium: prima încercare din fiecare unealtă e gratuită ─────────────

const TOOL_LABELS: Record<string, string> = {
  postare: "de postări",
  recenzie: "de răspunsuri la recenzii",
  calendar: "a calendarului de conținut",
  adaptare: "a adaptorului multi-canal",
  reels: "de scripturi Reels",
  campanie: "de campanii sezoniere",
  anunt: "de texte pentru afișe",
};

function studioError(message: string): never {
  redirect(`/app/studio?error=${encodeURIComponent(message)}`);
}

/** Mesajul de refuz când cota de text e depășită, după plan. */
function textQuotaMessage(plan: Plan, kind: string): string {
  if (plan === "trial") {
    return `Încercarea gratuită ${TOOL_LABELS[kind] ?? "a acestei unelte"} a fost folosită — pentru generări nelimitate lunar, activează planul Start sau Pro din contul tău.`;
  }
  return `Ai folosit toate cele ${PLANS[plan].textsPerMonth} generări de text din planul ${PLANS[plan].name} luna aceasta.`;
}

/**
 * Numără utilizările de text relevante pentru plan: pe trial, per unealtă și
 * pe viață; pe planurile plătite, tot ce s-a generat luna aceasta.
 */
async function textUsesForPlan(userId: string, plan: Plan, kind: string): Promise<number> {
  if (plan === "trial") {
    const admin = createAdminClient();
    const { count, error } = await admin
      .from("promo_texts")
      .select("id", { count: "exact", head: true })
      .eq("owner_id", userId)
      .eq("kind", kind);
    if (error) throw new Error("Nu am putut verifica cota.");
    return count ?? 0;
  }
  return textsUsedThisMonth(userId);
}

function textAllowance(plan: Plan): number {
  return plan === "trial" ? 1 : PLANS[plan].textsPerMonth;
}

/**
 * Rezervă ATOMIC o utilizare de text. Inserăm întâi un rând-rezervare
 * (cu serviciul admin), apoi numărăm utilizările (rezervarea proprie
 * inclusă): dintre cererile paralele, cea care comite ultima vede toate
 * celelalte, deci cel mult `allowance` cereri trec — SELECT-ul și INSERT-ul
 * nu mai sunt separate de o fereastră în care toate văd același număr.
 * Dacă s-a depășit cota, rezervarea se șterge și cererea e refuzată.
 *
 * Returnează id-ul rezervării: apelantul o completează cu
 * `commitTextUse` după generare sau o eliberează cu `releaseTextUse` dacă
 * generarea eșuează. Utilizatorul vine din sesiune, nu din argumente.
 */
export async function reserveTextQuota(kind: string): Promise<string> {
  const user = await requireUser();
  const plan = await currentPlan();
  const admin = createAdminClient();

  const { data: row, error: insertError } = await admin
    .from("promo_texts")
    .insert({ owner_id: user.id, kind, input: {}, result: {} })
    .select("id")
    .single();
  if (insertError || !row) {
    studioError("Nu am putut porni generarea. Încearcă din nou.");
  }

  let used: number | null = null;
  try {
    used = await textUsesForPlan(user.id, plan, kind);
  } catch {
    used = null;
  }
  if (used === null || used > textAllowance(plan)) {
    await releaseTextUse(row.id);
    studioError(
      used === null
        ? "Nu am putut verifica cota de generări. Încearcă din nou."
        : textQuotaMessage(plan, kind)
    );
  }
  return row.id;
}

/** Completează rezervarea cu datele și rezultatul generat. */
export async function commitTextUse(
  reservationId: string,
  input: Record<string, unknown>,
  result: unknown
): Promise<void> {
  const user = await requireUser();
  const admin = createAdminClient();
  const { error } = await admin
    .from("promo_texts")
    .update({ input, result: result as Record<string, unknown> })
    .eq("id", reservationId)
    .eq("owner_id", user.id);
  if (error) {
    // Rezultatul nu s-a putut salva: eliberăm rezervarea, ca să nu consume cota.
    await releaseTextUse(reservationId);
    studioError("Textul a fost generat, dar nu am putut salva rezultatul. Încearcă din nou.");
  }
}

/** Anulează o rezervare (generare eșuată) — nu consumă din cotă. */
export async function releaseTextUse(reservationId: string): Promise<void> {
  const user = await requireUser();
  const admin = createAdminClient();
  const { error } = await admin
    .from("promo_texts")
    .delete()
    .eq("id", reservationId)
    .eq("owner_id", user.id);
  if (error) {
    console.error("Nu am putut elibera rezervarea de cotă", reservationId, error.message);
  }
}

/**
 * Verificare de cotă FĂRĂ rezervare (compatibilitate: o folosește
 * poster-actions.ts). Nu e atomică — noile apeluri trebuie să folosească
 * `reserveTextQuota` + `commitTextUse`/`releaseTextUse`. Utilizatorul se ia
 * din sesiune; argumentul `userId` e ignorat ca să nu poată fi falsificat.
 */
export async function checkTextQuota(userId: string, kind: string) {
  void userId;
  const user = await requireUser();
  const plan = await currentPlan();
  let used: number;
  try {
    used = await textUsesForPlan(user.id, plan, kind);
  } catch {
    studioError("Nu am putut verifica cota de generări. Încearcă din nou.");
  }
  if (used >= textAllowance(plan)) {
    studioError(textQuotaMessage(plan, kind));
  }
}

/**
 * Rulează o unealtă de text cu cota rezervată atomic: rezervă, generează,
 * salvează. Eșecul generării eliberează rezervarea. (Fără redirect în
 * try — NEXT_REDIRECT ar fi prins de catch.)
 */
async function runTextTool(
  kind: string,
  input: Record<string, unknown>,
  generate: () => Promise<unknown>
): Promise<never> {
  const reservationId = await reserveTextQuota(kind);
  let result: unknown;
  let failure: string | null = null;
  try {
    result = await generate();
  } catch (e) {
    failure = e instanceof Error ? e.message : "Generarea a eșuat.";
  }
  if (failure !== null) {
    await releaseTextUse(reservationId);
    studioError(failure);
  }
  await commitTextUse(reservationId, input, result);
  revalidatePath("/app/studio");
  redirect("/app/studio?ok=1");
}

export async function getStudioUsage() {
  const user = await requireUser();
  const plan = await currentPlan();
  const [videosUsed, textsUsed] = await Promise.all([
    videosUsedThisMonth(),
    textsUsedThisMonth(user.id),
  ]);
  return {
    plan,
    isFreeTier: plan === "trial",
    videosUsed,
    videosLimit: PLANS[plan].videosPerMonth,
    textsUsed,
    textsLimit: PLANS[plan].textsPerMonth,
  };
}

// ── Video promoțional ─────────────────────────────────────────────────────

export async function generateStudioVideo(formData: FormData) {
  const user = await requireUser();

  // Pozele au fost încărcate deja de browser direct în Storage; aici primim
  // doar căile. Orice refuz de mai jos trebuie să le șteargă, altfel rămân
  // orfane în bucket.
  const { valid: uploadedPaths, hasInvalid } = parseIssuedPaths(
    formData.getAll("image_paths"),
    user.id
  );
  const { bucket } = UPLOAD_PURPOSES.promo;
  async function refuse(message: string): Promise<never> {
    await removeUploads(bucket, uploadedPaths);
    return studioError(message);
  }

  if (!isVideoConfigured()) {
    return refuse("Generarea video nu este configurată încă (lipsește cheia fal.ai).");
  }

  const kind = String(formData.get("kind") ?? "locatie");
  const preset = STUDIO_PROMPTS[kind] ?? STUDIO_PROMPTS.altele;
  const customPrompt = String(formData.get("prompt") ?? "").trim();
  const aspectRatio =
    String(formData.get("aspect_ratio")) === "9:16" ? "9:16" : "16:9";

  // O cale care nu are forma emisă de server pentru acest utilizator se
  // respinge pe loc (nu o ștergem: nu știm al cui e obiectul).
  if (hasInvalid) return refuse(UPLOAD_MESSAGES.invalid);
  if (uploadedPaths.length === 0) return refuse("Încarcă cel puțin o poză.");
  if (uploadedPaths.length > 3) return refuse("Poți folosi maximum 3 poze.");

  // Tipul și dimensiunea reale se verifică în Storage, din octeți: bucket-ul
  // doar verifică Content-Type-ul declarat de client, care poate minți.
  // verifyUploadedImage șterge singur obiectul respins.
  for (const path of uploadedPaths) {
    const result = await verifyUploadedImage({
      bucket,
      folder: user.id,
      path,
      maxBytes: UPLOAD_PURPOSES.promo.maxBytes,
    });
    if (!result.ok) return refuse(result.error);
  }

  const plan = await currentPlan();
  const admin = createAdminClient();

  // Cota se rezervă ATOMIC, înainte de upload și de apelul fal.ai: inserăm
  // jobul, apoi numărăm (jobul propriu inclus). Dintre cererile paralele,
  // cea care comite ultima le vede pe toate, deci nu trec mai multe decât
  // permite planul. La depășire jobul rezervat se șterge.
  const { data: job, error: insertError } = await admin
    .from("promo_videos")
    .insert({
      owner_id: user.id,
      kind,
      prompt: customPrompt || null,
      aspect_ratio: aspectRatio,
    })
    .select("id")
    .single();
  if (insertError || !job) {
    return refuse("Nu am putut crea jobul. Încearcă din nou.");
  }

  /** Eliberează rezervarea: ștergere, iar dacă eșuează, marcare „failed”. */
  async function releaseJob(reason: string) {
    const { error } = await admin.from("promo_videos").delete().eq("id", job!.id);
    if (error) {
      await admin
        .from("promo_videos")
        .update({ status: "failed", error: reason })
        .eq("id", job!.id);
    }
  }

  let quotaMessage: string | null = null;
  try {
    if (plan === "trial") {
      // Freemium: primul clip promoțional e gratuit, restul cer plan plătit.
      const { count, error } = await admin
        .from("promo_videos")
        .select("id", { count: "exact", head: true })
        .eq("owner_id", user.id)
        .neq("status", "failed");
      if (error) throw error;
      if ((count ?? 0) > 1) {
        quotaMessage =
          "Primul clip promoțional e gratuit — pentru mai multe, activează planul Start sau Pro din contul tău.";
      }
    }
    if (!quotaMessage) {
      // Cota lunară unificată (meniu + Studio), identică pentru ambele intrări.
      const used = await videosUsedThisMonth();
      if (used > PLANS[plan].videosPerMonth) {
        quotaMessage = `Ai folosit toate cele ${PLANS[plan].videosPerMonth} generări video din planul ${PLANS[plan].name} luna aceasta.`;
      }
    }
  } catch {
    quotaMessage = "Nu am putut verifica cota de generări. Încearcă din nou.";
  }
  if (quotaMessage) {
    await releaseJob("Cotă depășită");
    return refuse(quotaMessage);
  }

  // Pozele sursă (prima e cadrul de pornire al clipului) sunt deja în Storage.
  const imageUrls = uploadedPaths.map((path) => publicUrl(bucket, path));

  const { error: urlsError } = await admin
    .from("promo_videos")
    .update({ source_image_urls: imageUrls })
    .eq("id", job.id);
  if (urlsError) {
    await releaseJob("Salvarea pozelor a eșuat");
    return refuse("Nu am putut salva pozele. Încearcă din nou.");
  }

  let requestId: string | null = null;
  let submitError: string | null = null;
  try {
    requestId = await submitVideoJob({
      imageUrl: imageUrls[0],
      prompt: customPrompt || preset.prompt,
      aspectRatio,
    });
  } catch (e) {
    submitError = e instanceof Error ? e.message : "Trimiterea către fal.ai a eșuat";
  }

  if (!requestId) {
    // Nimic nu a plecat către fal.ai, deci pozele nu mai folosesc nimănui:
    // le ștergem și le scoatem din rând (altfel ar rămâne linkuri moarte).
    const { error: failError } = await admin
      .from("promo_videos")
      .update({
        status: "failed",
        error: submitError ?? "Trimiterea către fal.ai a eșuat",
        source_image_urls: [],
      })
      .eq("id", job.id);
    if (failError) {
      await admin.from("promo_videos").delete().eq("id", job.id);
    }
    return refuse("Trimiterea către fal.ai a eșuat — verifică cheia FAL_KEY.");
  }

  // Clipul a plecat deja către fal.ai (se facturează): fără request_id salvat,
  // webhook-ul nu mai poate lega rezultatul de job.
  let saveError = null;
  for (let attempt = 0; attempt < 2; attempt++) {
    const { error } = await admin
      .from("promo_videos")
      .update({ provider_request_id: requestId, status: "processing" })
      .eq("id", job.id);
    saveError = error;
    if (!error) break;
  }
  if (saveError) {
    await admin
      .from("promo_videos")
      .update({
        status: "failed",
        error: `Nu s-a putut salva request-ul fal.ai ${requestId}: ${saveError.message}`,
      })
      .eq("id", job.id);
    studioError(
      "Clipul a fost trimis, dar nu am putut salva jobul. Nu ți s-a consumat din cotă — încearcă din nou sau scrie-ne dacă problema persistă."
    );
  }

  revalidatePath("/app/studio");
  redirect("/app/studio");
}

/** Fallback manual pentru dezvoltare (webhook-ul nu ajunge la localhost). */
export async function refreshStudioJob(formData: FormData) {
  const user = await requireUser();
  const jobId = String(formData.get("job_id") ?? "");

  const admin = createAdminClient();
  const { data: job } = await admin
    .from("promo_videos")
    .select("*")
    .eq("id", jobId)
    .eq("owner_id", user.id)
    .maybeSingle();

  if (job?.provider_request_id && job.status === "processing") {
    try {
      const result = await fetchJobResult(job.provider_request_id);
      if (result.status === "done" && result.videoUrl) {
        const publicUrl = await persistVideo(
          result.videoUrl,
          `promo-${user.id}`,
          job.id
        );
        await admin
          .from("promo_videos")
          .update({
            status: "done",
            result_video_url: publicUrl,
            completed_at: new Date().toISOString(),
          })
          .eq("id", job.id);
      } else if (result.status === "failed") {
        await admin
          .from("promo_videos")
          .update({ status: "failed", error: result.error ?? "Generare eșuată" })
          .eq("id", job.id);
      }
    } catch {
      // rămâne în procesare; se poate reîncerca
    }
  }

  revalidatePath("/app/studio");
  redirect("/app/studio");
}

// ── Texte de promovare ────────────────────────────────────────────────────

export async function generatePostAction(formData: FormData) {
  await requireUser();
  if (!isTextAiConfigured()) {
    redirect(
      `/app/studio?error=${encodeURIComponent("Generarea de texte nu este configurată încă (lipsește cheia Anthropic).")}`
    );
  }

  const input = {
    businessName: String(formData.get("business_name") ?? "").trim(),
    businessType: String(formData.get("business_type") ?? "").trim(),
    subject: String(formData.get("subject") ?? "").trim(),
    tone: String(formData.get("tone") ?? "prietenos"),
    channel: String(formData.get("channel") ?? "Facebook"),
  };
  if (!input.businessName || !input.subject) {
    redirect(
      `/app/studio?error=${encodeURIComponent("Numele afacerii și subiectul sunt obligatorii.")}`
    );
  }

  await runTextTool("postare", input, () => generatePromoPost(input));
}

export async function calendarAction(formData: FormData) {
  await requireUser();
  if (!isTextAiConfigured()) {
    redirect(`/app/studio?error=${encodeURIComponent("Generarea de texte nu este configurată încă (lipsește cheia Anthropic).")}`);
  }

  const monthNames = [
    "ianuarie", "februarie", "martie", "aprilie", "mai", "iunie",
    "iulie", "august", "septembrie", "octombrie", "noiembrie", "decembrie",
  ];
  const monthIndex = Math.min(11, Math.max(0, parseInt(String(formData.get("month") || "0"), 10)));
  const input = {
    businessName: String(formData.get("business_name") ?? "").trim(),
    businessType: String(formData.get("business_type") ?? "").trim(),
    monthName: monthNames[monthIndex],
    focus: String(formData.get("focus") ?? "").trim() || undefined,
  };
  if (!input.businessName) {
    redirect(`/app/studio?error=${encodeURIComponent("Numele afacerii este obligatoriu.")}`);
  }

  await runTextTool("calendar", input, () => generateContentCalendar(input));
}

export async function adaptAction(formData: FormData) {
  await requireUser();
  if (!isTextAiConfigured()) {
    redirect(`/app/studio?error=${encodeURIComponent("Generarea de texte nu este configurată încă (lipsește cheia Anthropic).")}`);
  }

  const input = {
    businessName: String(formData.get("business_name") ?? "").trim(),
    text: String(formData.get("text") ?? "").trim(),
    includeEnglish: formData.get("english") === "on",
  };
  if (!input.businessName || !input.text) {
    redirect(`/app/studio?error=${encodeURIComponent("Numele afacerii și textul sunt obligatorii.")}`);
  }

  await runTextTool("adaptare", input, () => adaptContent(input));
}

export async function reelsAction(formData: FormData) {
  await requireUser();
  if (!isTextAiConfigured()) {
    redirect(`/app/studio?error=${encodeURIComponent("Generarea de texte nu este configurată încă (lipsește cheia Anthropic).")}`);
  }

  const input = {
    businessName: String(formData.get("business_name") ?? "").trim(),
    businessType: String(formData.get("business_type") ?? "").trim(),
    subject: String(formData.get("subject") ?? "").trim(),
  };
  if (!input.businessName || !input.subject) {
    redirect(`/app/studio?error=${encodeURIComponent("Numele afacerii și subiectul clipului sunt obligatorii.")}`);
  }

  await runTextTool("reels", input, () => generateReelsScript(input));
}

export async function campaignAction(formData: FormData) {
  await requireUser();
  if (!isTextAiConfigured()) {
    redirect(`/app/studio?error=${encodeURIComponent("Generarea de texte nu este configurată încă (lipsește cheia Anthropic).")}`);
  }

  const occasion = findOccasion(String(formData.get("occasion") ?? ""));
  const businessName = String(formData.get("business_name") ?? "").trim();
  const businessType = String(formData.get("business_type") ?? "").trim();
  if (!businessName || !occasion) {
    redirect(`/app/studio?error=${encodeURIComponent("Numele afacerii și ocazia sunt obligatorii.")}`);
  }

  const input = {
    businessName,
    businessType,
    occasionName: occasion.name,
    occasionAngle: occasion.angle,
    occasionDate: `${occasion.day} ${["", "ianuarie", "februarie", "martie", "aprilie", "mai", "iunie", "iulie", "august", "septembrie", "octombrie", "noiembrie", "decembrie"][occasion.month]}`,
  };

  await runTextTool("campanie", input, () => generateCampaign(input));
}

export async function reviewReplyAction(formData: FormData) {
  await requireUser();
  if (!isTextAiConfigured()) {
    redirect(
      `/app/studio?error=${encodeURIComponent("Generarea de texte nu este configurată încă (lipsește cheia Anthropic).")}`
    );
  }

  const input = {
    businessName: String(formData.get("business_name") ?? "").trim(),
    rating: Math.min(5, Math.max(1, parseInt(String(formData.get("rating") || "5"), 10) || 5)),
    review: String(formData.get("review") ?? "").trim(),
  };
  if (!input.businessName || !input.review) {
    redirect(
      `/app/studio?error=${encodeURIComponent("Numele afacerii și textul recenziei sunt obligatorii.")}`
    );
  }

  await runTextTool("recenzie", input, async () => ({ reply: await generateReviewReply(input) }));
}
