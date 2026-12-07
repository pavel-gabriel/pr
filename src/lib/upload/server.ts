import { createAdminClient } from "@/lib/supabase/admin";
import { sniffImageMime } from "@/lib/image-type";
import {
  MIME_TO_EXT,
  UPLOAD_MESSAGES,
  isUploadMime,
  type UploadMime,
} from "./shared";

/**
 * Încărcare directă din browser: serverul emite bilete (căi + token) și apoi
 * verifică ce a ajuns de fapt în Storage. Browserul vorbește direct cu
 * Storage, deci tipul declarat (`Content-Type`) și numele fișierului nu
 * valorează nimic — contează doar calea pe care am ales-o noi și octeții.
 *
 * Doar pentru server (folosește service role).
 */

const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
const SIGNED_URL_TTL_SECONDS = 60;

/** Un UUID de folder (restaurant / utilizator) poate intra în expresie regulată. */
function isSafeFolder(folder: string): boolean {
  return new RegExp(`^${UUID}$`).test(folder);
}

/**
 * Forma EXACTĂ a căii pe care o emite serverul pentru `folder`:
 * `<folder>/<uuid>.<jpg|png|webp>`. Orice altceva venit de la client e respins.
 */
export function isIssuedPath(path: unknown, folder: string): path is string {
  if (typeof path !== "string" || !isSafeFolder(folder)) return false;
  return new RegExp(`^${folder}/${UUID}\\.(jpg|png|webp)$`).test(path);
}

/** Extensia dintr-o cale emisă de server (după `isIssuedPath`). */
function extOf(path: string): "jpg" | "png" | "webp" {
  return path.slice(path.lastIndexOf(".") + 1) as "jpg" | "png" | "webp";
}

const EXT_TO_MIME: Record<string, UploadMime> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

/**
 * Emite un bilet de încărcare. Calea o alege serverul (folder + UUID nou +
 * extensie din lista permisă); clientul primește doar `path` și `token`.
 */
export async function issueUploadTicket(
  bucket: string,
  folder: string,
  mime: UploadMime
): Promise<{ path: string; token: string } | null> {
  if (!isSafeFolder(folder)) return null;
  const path = `${folder}/${crypto.randomUUID()}.${MIME_TO_EXT[mime]}`;
  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from(bucket)
    .createSignedUploadUrl(path);
  if (error || !data) return null;
  return { path, token: data.token };
}

/** Șterge obiecte din bucket (cu service role); erorile nu se propagă. */
export async function removeUploads(bucket: string, paths: string[]): Promise<void> {
  if (paths.length === 0) return;
  try {
    await createAdminClient().storage.from(bucket).remove(paths);
  } catch {
    /* ștergerea e „best effort”: refuzul către utilizator contează mai mult */
  }
}

/**
 * Separă căile primite de la client în: valide (forma emisă de server pentru
 * acest `folder`) și un steag dacă a existat ceva invalid. Elimină dublurile.
 * Căile invalide nu se șterg niciodată (nu știm al cui e obiectul).
 */
export function parseIssuedPaths(
  values: FormDataEntryValue[],
  folder: string
): { valid: string[]; hasInvalid: boolean } {
  const valid: string[] = [];
  let hasInvalid = false;
  for (const raw of values) {
    const value = typeof raw === "string" ? raw.trim() : "";
    if (!value) continue; // câmp gol: nimic încărcat
    if (!isIssuedPath(value, folder)) {
      hasInvalid = true;
      continue;
    }
    if (!valid.includes(value)) valid.push(value);
  }
  return { valid, hasInvalid };
}

/** Citește primii `length` octeți ai obiectului (cerere Range, fără descărcare completă). */
async function readHead(bucket: string, path: string, length: number): Promise<Uint8Array | null> {
  const admin = createAdminClient();
  const { data, error } = await admin.storage
    .from(bucket)
    .createSignedUrl(path, SIGNED_URL_TTL_SECONDS);
  if (error || !data) return null;
  try {
    const res = await fetch(data.signedUrl, {
      headers: { Range: `bytes=0-${length - 1}` },
      cache: "no-store",
    });
    if (!res.ok || !res.body) return null;
    const reader = res.body.getReader();
    const out = new Uint8Array(length);
    let filled = 0;
    // Dacă serverul ignoră Range și trimite tot fișierul, citim doar începutul.
    while (filled < length) {
      const { done, value } = await reader.read();
      if (done || !value) break;
      const take = Math.min(value.length, length - filled);
      out.set(value.subarray(0, take), filled);
      filled += take;
    }
    await reader.cancel().catch(() => {});
    return out.subarray(0, filled);
  } catch {
    return null;
  }
}

export type VerifiedUpload =
  | { ok: true; path: string; mime: UploadMime; bytes?: Uint8Array }
  | { ok: false; error: string };

/**
 * Verifică un obiect deja încărcat de browser, cu service role:
 *  1. calea trebuie să aibă forma emisă de server pentru `folder` (altfel
 *     refuz fără ștergere);
 *  2. dimensiunea reală (metadatele Storage) ≤ `maxBytes`;
 *  3. tipul real din primii octeți (`sniffImageMime`) trebuie să fie
 *     JPEG/PNG/WebP și să coincidă cu extensia din cale.
 * La orice eșec de la pasul 2 încolo obiectul se șterge.
 * Cu `withBytes`, întoarce și conținutul (descărcat de pe server).
 */
export async function verifyUploadedImage(opts: {
  bucket: string;
  folder: string;
  path: string;
  maxBytes: number;
  withBytes?: boolean;
}): Promise<VerifiedUpload> {
  const { bucket, folder, path, maxBytes, withBytes } = opts;
  if (!isIssuedPath(path, folder)) {
    return { ok: false, error: UPLOAD_MESSAGES.invalid };
  }
  const admin = createAdminClient();
  const reject = async (error: string): Promise<VerifiedUpload> => {
    await removeUploads(bucket, [path]);
    return { ok: false, error };
  };

  const { data: info, error: infoError } = await admin.storage.from(bucket).info(path);
  if (infoError || !info || typeof info.size !== "number") {
    // Obiectul nu există (încărcarea nu s-a terminat) sau nu putem citi
    // metadatele; ștergerea e inofensivă dacă nu există.
    return reject(UPLOAD_MESSAGES.incomplete);
  }
  if (info.size <= 0) return reject(UPLOAD_MESSAGES.incomplete);
  if (info.size > maxBytes) return reject(UPLOAD_MESSAGES.tooLarge(maxBytes));

  // Content-Type-ul stocat e cel DECLARAT de browser la încărcare. Bucket-ul
  // are `allowed_mime_types` (migrația 0009), deci Storage ar refuza un
  // `text/html`, dar nu ne bazăm doar pe configurația bucket-ului: un obiect
  // cu octeți de JPEG servit ca text/html de pe o origine publică ar fi XSS.
  //
  // Verificarea e TOLERANTĂ la lipsa câmpului: `content_type` e opțional în
  // răspunsul Storage, iar o dependență dură de el ar bloca orice încărcare
  // dacă API-ul nu îl întoarce. Când lipsește, rămân limita bucket-ului și
  // verificarea pe octeți de mai jos.
  const storedMime = info.contentType;
  if (storedMime !== undefined && !isUploadMime(storedMime)) {
    return reject(UPLOAD_MESSAGES.type);
  }

  let bytes: Uint8Array | undefined;
  let head: Uint8Array | null;
  if (withBytes) {
    const { data: blob, error } = await admin.storage.from(bucket).download(path);
    if (error || !blob) return reject(UPLOAD_MESSAGES.incomplete);
    bytes = new Uint8Array(await blob.arrayBuffer());
    // Dimensiunea se verifică și pe octeții descărcați, nu doar pe metadate.
    if (bytes.length > maxBytes) return reject(UPLOAD_MESSAGES.tooLarge(maxBytes));
    head = bytes.subarray(0, 16);
  } else {
    head = await readHead(bucket, path, 16);
    if (!head) return reject(UPLOAD_MESSAGES.incomplete);
  }

  const sniffed = sniffImageMime(head);
  if (
    !sniffed ||
    sniffed !== EXT_TO_MIME[extOf(path)] ||
    (storedMime !== undefined && sniffed !== storedMime)
  ) {
    return reject(UPLOAD_MESSAGES.type);
  }
  return { ok: true, path, mime: sniffed, bytes };
}

/** URL public al unui obiect dintr-un bucket public. */
export function publicUrl(bucket: string, path: string): string {
  return createAdminClient().storage.from(bucket).getPublicUrl(path).data.publicUrl;
}
