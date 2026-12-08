import { createAdminClient } from "@/lib/supabase/admin";

/** Cât timp rămâne valabil un URL semnat de afiș (secunde). */
export const POSTER_URL_TTL_SECONDS = 60 * 60;

export const POSTER_BUCKET = "promo-posters";

/**
 * `svg_url` poate fi un URL public absolut (afișe vechi, din `promo-images`)
 * sau o cale relativă în bucket-ul privat `promo-posters` (afișe noi).
 */
export function isLegacyPosterUrl(svgUrl: string): boolean {
  return svgUrl.startsWith("http");
}

/**
 * URL-uri de afiș pentru un utilizator, în aceeași ordine ca intrarea. Se
 * apelează DOAR după ce rândurile au fost citite cu filtrul `owner_id`;
 * în plus, o cale care nu începe cu folderul utilizatorului nu se semnează.
 * Valorile care nu se pot semna dau `null`.
 */
export async function resolvePosterUrls(
  svgUrls: string[],
  ownerId: string
): Promise<(string | null)[]> {
  const result: (string | null)[] = svgUrls.map((u) =>
    isLegacyPosterUrl(u) ? u : null
  );
  const toSign: { index: number; path: string }[] = [];
  svgUrls.forEach((u, index) => {
    if (!isLegacyPosterUrl(u) && u.startsWith(`${ownerId}/`)) {
      toSign.push({ index, path: u });
    }
  });
  if (toSign.length === 0) return result;

  const { data } = await createAdminClient()
    .storage.from(POSTER_BUCKET)
    .createSignedUrls(
      toSign.map((t) => t.path),
      POSTER_URL_TTL_SECONDS
    );
  data?.forEach((entry, i) => {
    if (!entry.error && entry.signedUrl) result[toSign[i].index] = entry.signedUrl;
  });
  return result;
}
