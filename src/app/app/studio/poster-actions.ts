"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  POSTER_FORMATS,
  POSTER_STYLES,
  renderPosterSvg,
  type PosterContent,
  type PosterFormat,
  type PosterStyle,
} from "@/lib/poster";
import {
  parseIssuedPaths,
  removeUploads,
  verifyUploadedImage,
} from "@/lib/upload/server";
import { UPLOAD_MESSAGES, UPLOAD_PURPOSES } from "@/lib/upload/shared";
import { POSTER_BUCKET } from "@/lib/upload/poster-url";
import { generatePosterCopy, isTextAiConfigured } from "@/lib/ai";
import { reserveTextQuota, commitTextUse, releaseTextUse } from "./actions";

export async function createPoster(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/app/studio");

  // Poza (opțională) a fost încărcată deja de browser direct în Storage; aici
  // primim doar calea. Orice refuz de mai jos o șterge, ca să nu rămână orfană.
  const photoBucket = UPLOAD_PURPOSES.poster.bucket;
  const { valid: photoPaths, hasInvalid } = parseIssuedPaths(
    formData.getAll("photo_path"),
    user.id
  );
  async function bail(message: string): Promise<never> {
    await removeUploads(photoBucket, photoPaths);
    return redirect(`/app/studio?error=${encodeURIComponent(message)}#afise`);
  }

  const formatRaw = String(formData.get("format") ?? "a4");
  const styleRaw = String(formData.get("style") ?? "bold");
  const format: PosterFormat = formatRaw in POSTER_FORMATS ? (formatRaw as PosterFormat) : "a4";
  const style: PosterStyle = styleRaw in POSTER_STYLES ? (styleRaw as PosterStyle) : "bold";
  const brandColorRaw = String(formData.get("brand_color") || "#059669");
  const brandColor = /^#[0-9a-fA-F]{6}$/.test(brandColorRaw) ? brandColorRaw : "#059669";

  const businessName = String(formData.get("business_name") ?? "").trim();
  let headline = String(formData.get("headline") ?? "").trim();
  let subtitle = String(formData.get("subtitle") ?? "").trim();
  const details = String(formData.get("details") ?? "").trim();
  let cta = String(formData.get("cta") ?? "").trim();
  const qrLink = String(formData.get("qr_link") ?? "").trim();
  const brief = String(formData.get("brief") ?? "").trim();

  if (!businessName) return bail("Numele afacerii este obligatoriu.");
  // Cale care nu are forma emisă de server pentru acest utilizator: refuz pe loc.
  if (hasInvalid || photoPaths.length > 1) return bail(UPLOAD_MESSAGES.invalid);

  // Fără headline dar cu descriere → AI-ul scrie textele.
  if (!headline && brief) {
    if (!isTextAiConfigured()) {
      return bail(
        "Scrie măcar titlul afișului — generarea de texte cu AI nu e configurată încă."
      );
    }
    // Textele de afiș generate cu AI intră în aceeași logică de cote
    // (prima încercare gratuită, apoi plan plătit). Rezervarea e atomică:
    // rândul se inserează înainte de apelul AI, apoi se numără — altfel
    // cereri paralele treceau toate pe lângă aceeași cotă.
    const reservationId = await reserveTextQuota("anunt");
    let copy: Awaited<ReturnType<typeof generatePosterCopy>> | null = null;
    let generationError: string | null = null;
    try {
      copy = await generatePosterCopy(businessName, brief);
    } catch (e) {
      generationError =
        e instanceof Error ? e.message : "Generarea textelor a eșuat.";
    }
    if (!copy) {
      // Eliberăm rezervarea în afara try-ului: un redirect aruncă o excepție
      // pe care un catch ar înghiți-o.
      await releaseTextUse(reservationId);
      return bail(generationError!);
    }
    headline = copy.headline;
    subtitle = subtitle || copy.subtitle;
    cta = cta || copy.cta;
    await commitTextUse(reservationId, { businessName, brief }, copy);
  }
  if (!headline) {
    return bail(
      "Completează titlul afișului sau descrie ce promovezi ca să-l scrie AI-ul."
    );
  }

  // Poza (opțional) — inclusă în SVG ca data URI, ca exportul PNG să meargă.
  // Serverul o descarcă din Storage (după verificarea dimensiunii și a tipului
  // real din octeți) și construiește data URI-ul din ce a descărcat el.
  let photoDataUri: string | undefined;
  if (photoPaths.length === 1) {
    const result = await verifyUploadedImage({
      bucket: photoBucket,
      folder: user.id,
      path: photoPaths[0],
      maxBytes: UPLOAD_PURPOSES.poster.maxBytes,
      withBytes: true,
    });
    if (!result.ok) return bail(result.error);
    photoDataUri = `data:${result.mime};base64,${Buffer.from(result.bytes!).toString("base64")}`;
    // Octeții sunt acum în memorie, iar poza se încorporează în SVG: sursa nu
    // mai e necesară.
    await removeUploads(photoBucket, photoPaths);
  }

  const content: PosterContent = {
    businessName,
    headline,
    subtitle: subtitle || undefined,
    details: details || undefined,
    cta: cta || undefined,
    qrLink: qrLink || undefined,
    photoDataUri,
  };

  const svg = await renderPosterSvg({ format, style, brandColor, content });

  const admin = createAdminClient();
  const posterId = crypto.randomUUID();
  // Bucket privat: serverul scrie cu service role, la o cale relativă proprie;
  // în `svg_url` păstrăm calea, nu un URL public.
  const path = `${user.id}/${posterId}.svg`;
  const { error: uploadError } = await admin.storage
    .from(POSTER_BUCKET)
    .upload(path, svg, { contentType: "image/svg+xml" });
  if (uploadError) {
    redirect(`/app/studio?error=${encodeURIComponent(`Salvarea afișului a eșuat: ${uploadError.message}`)}#afise`);
  }

  const { error: insertError } = await admin.from("promo_posters").insert({
    id: posterId,
    owner_id: user.id,
    format,
    style,
    brand_color: brandColor,
    // nu persistăm poza (e deja în SVG) — doar textele și opțiunile
    content: { ...content, photoDataUri: undefined, hasPhoto: Boolean(photoDataUri) },
    svg_url: path,
  });
  if (insertError) {
    await removeUploads(POSTER_BUCKET, [path]);
    redirect(`/app/studio?error=${encodeURIComponent("Salvarea afișului a eșuat.")}#afise`);
  }

  revalidatePath("/app/studio");
  redirect(`/app/studio/afis/${posterId}`);
}
