import { fal } from "@fal-ai/client";
import { createAdminClient } from "@/lib/supabase/admin";

const DEFAULT_MODEL = "fal-ai/kling-video/v2.5-turbo/pro/image-to-video";

/** Prompt implicit pentru clipuri de prezentare mâncare (orbit cinematic). */
export const DEFAULT_FOOD_PROMPT =
  "Slow cinematic orbit around the dish, professional food commercial, " +
  "gentle steam rising, shallow depth of field, warm appetizing light, " +
  "no hands, no people";

/** Preset-uri de prompt pentru Studio-ul de promovare, pe tip de subiect. */
export const STUDIO_PROMPTS: Record<string, { label: string; prompt: string }> = {
  locatie: {
    label: "Locație / interior",
    prompt:
      "Smooth cinematic push-in through the space, warm inviting light, " +
      "professional promotional video, steady camera, no people appearing or morphing",
  },
  produs: {
    label: "Produs / obiect",
    prompt:
      "Slow elegant orbit around the product, premium studio lighting, " +
      "commercial advertisement look, shallow depth of field, clean background",
  },
  mancare: {
    label: "Mâncare / băutură",
    prompt: DEFAULT_FOOD_PROMPT,
  },
  eveniment: {
    label: "Eveniment / atmosferă",
    prompt:
      "Dynamic cinematic sweep, vibrant festive atmosphere, energetic but smooth " +
      "camera movement, promotional event video, warm colorful light",
  },
  joc: {
    label: "Joc / divertisment",
    prompt:
      "Playful dynamic camera movement, exciting promotional video, vivid colors, " +
      "dramatic lighting, engaging commercial style",
  },
  altele: {
    label: "Altceva",
    prompt:
      "Smooth cinematic camera movement, professional promotional video, " +
      "appealing commercial look, balanced warm lighting",
  },
};

export function isVideoConfigured(): boolean {
  return Boolean(process.env.FAL_KEY);
}

function configuredFal() {
  fal.config({ credentials: process.env.FAL_KEY });
  return fal;
}

/** Trimite un job de generare în coada fal.ai; întoarce request_id. */
export async function submitVideoJob(opts: {
  imageUrl: string;
  prompt?: string;
  aspectRatio?: "16:9" | "9:16" | "1:1";
}): Promise<string> {
  const client = configuredFal();
  const model = process.env.FAL_VIDEO_MODEL || DEFAULT_MODEL;
  // Secretul partajat merge ca parametru de query pe URL-ul de callback;
  // webhook-ul refuză orice cerere fără el (vezi /api/video/webhook).
  const webhookBase = `${process.env.NEXT_PUBLIC_SITE_URL}/api/video/webhook`;
  const webhookSecret = process.env.FAL_WEBHOOK_SECRET;
  const webhookUrl = webhookSecret
    ? `${webhookBase}?token=${encodeURIComponent(webhookSecret)}`
    : webhookBase;

  const { request_id } = await client.queue.submit(model, {
    input: {
      prompt: opts.prompt || DEFAULT_FOOD_PROMPT,
      image_url: opts.imageUrl,
      duration: "5",
      aspect_ratio: opts.aspectRatio ?? "16:9",
    },
    webhookUrl,
  });
  return request_id;
}

/** Interoghează direct statusul unui job (fallback când webhook-ul nu ajunge,
 *  de ex. în dezvoltare pe localhost). */
export async function fetchJobResult(
  requestId: string
): Promise<{ status: "pending" | "done" | "failed"; videoUrl?: string; error?: string }> {
  const client = configuredFal();
  const model = process.env.FAL_VIDEO_MODEL || DEFAULT_MODEL;

  const status = await client.queue.status(model, {
    requestId,
    logs: false,
  });

  if (status.status === "COMPLETED") {
    const { data } = await client.queue.result(model, { requestId });
    const videoUrl = (data as { video?: { url?: string } })?.video?.url;
    if (!videoUrl) return { status: "failed", error: "Rezultat fără URL video" };
    return { status: "done", videoUrl };
  }
  return { status: "pending" };
}

/** Gazde permise pentru fișierele generate de fal.ai (sufix exact, nu includes()). */
const FAL_ASSET_HOST_SUFFIXES = ["fal.media", "fal.run"];
const MAX_VIDEO_BYTES = 100 * 1024 * 1024; // 100 MB
const DOWNLOAD_TIMEOUT_MS = 60_000;

/** Verifică că URL-ul e https și aparține unui domeniu de assets fal.ai. */
export function isAllowedFalAssetUrl(raw: string): boolean {
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  if (url.username || url.password) return false;
  if (url.port && url.port !== "443") return false;
  const host = url.hostname.toLowerCase().replace(/\.$/, "");
  return FAL_ASSET_HOST_SUFFIXES.some(
    (suffix) => host === suffix || host.endsWith(`.${suffix}`)
  );
}

/** Descarcă corpul răspunsului, oprindu-se (eroare) peste `maxBytes`. */
async function readBodyCapped(res: Response, maxBytes: number): Promise<Uint8Array> {
  const declared = Number(res.headers.get("content-length") ?? 0);
  if (declared > maxBytes) throw new Error("Clipul depășește dimensiunea maximă permisă.");
  if (!res.body) throw new Error("Răspuns gol de la furnizor.");
  const reader = res.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new Error("Clipul depășește dimensiunea maximă permisă.");
    }
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}

/**
 * Copiază clipul generat de la fal în Supabase Storage (URL-urile fal sunt
 * temporare) și întoarce URL-ul public permanent.
 *
 * URL-ul trebuie să fie https și pe un domeniu de assets fal.ai (anti-SSRF);
 * redirect-urile sunt refuzate, descărcarea are timeout și limită de mărime.
 */
export async function persistVideo(
  falVideoUrl: string,
  restaurantId: string,
  jobId: string
): Promise<string> {
  if (!isAllowedFalAssetUrl(falVideoUrl)) {
    throw new Error("Adresa clipului nu provine de la furnizorul de generare.");
  }
  const res = await fetch(falVideoUrl, {
    redirect: "error",
    signal: AbortSignal.timeout(DOWNLOAD_TIMEOUT_MS),
  });
  if (!res.ok) throw new Error(`Descărcarea clipului a eșuat (${res.status})`);
  const buffer = await readBodyCapped(res, MAX_VIDEO_BYTES);

  const admin = createAdminClient();
  const path = `${restaurantId}/${jobId}.mp4`;
  const { error } = await admin.storage
    .from("menu-videos")
    .upload(path, buffer, { contentType: "video/mp4", upsert: true });
  if (error) throw new Error(`Salvarea clipului a eșuat: ${error.message}`);

  const { data } = admin.storage.from("menu-videos").getPublicUrl(path);
  return data.publicUrl;
}
