/**
 * Constante și reguli comune pentru încărcarea directă a pozelor în Supabase
 * Storage. Fișierul nu are dependențe de server, deci poate fi importat și din
 * componente client (pre-verificarea din browser), și din Server Actions.
 */

/** Limita pe fișier, identică cu `file_size_limit` al bucket-urilor de poze. */
export const IMAGE_MAX_BYTES = 5 * 1024 * 1024;

/** Poza afișului ajunge în SVG ca data URI, deci rămâne mai mică. */
export const POSTER_PHOTO_MAX_BYTES = 3 * 1024 * 1024;

/** Tipul declarat → extensia pe care o alege serverul în cale. */
export const MIME_TO_EXT = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
} as const;

export type UploadMime = keyof typeof MIME_TO_EXT;

export function isUploadMime(value: unknown): value is UploadMime {
  return typeof value === "string" && Object.hasOwn(MIME_TO_EXT, value);
}

/** Scopurile de încărcare; fiecare are bucket-ul și limita lui. */
export const UPLOAD_PURPOSES = {
  /** Poze de preparate și logo — `<restaurant_id>/<uuid>.<ext>`. */
  menu: { bucket: "menu-images", maxBytes: IMAGE_MAX_BYTES },
  /** Pozele sursă ale clipului promoțional — `<user_id>/<uuid>.<ext>`. */
  promo: { bucket: "promo-images", maxBytes: IMAGE_MAX_BYTES },
  /** Poza unui afiș — `<user_id>/<uuid>.<ext>`, ștearsă după generare. */
  poster: { bucket: "promo-images", maxBytes: POSTER_PHOTO_MAX_BYTES },
} as const;

export type UploadPurpose = keyof typeof UPLOAD_PURPOSES;

export function isUploadPurpose(value: unknown): value is UploadPurpose {
  return typeof value === "string" && Object.hasOwn(UPLOAD_PURPOSES, value);
}

/** Mesajele de refuz comune (afișate utilizatorului). */
export const UPLOAD_MESSAGES = {
  type: "Poza trebuie să fie JPG, PNG sau WebP.",
  tooLarge: (maxBytes: number) =>
    `Poza depășește ${Math.round(maxBytes / (1024 * 1024))}MB.`,
  incomplete: "Încărcarea pozei nu s-a finalizat. Încearcă din nou.",
  invalid: "Poza nu a fost încărcată corect. Încearcă din nou.",
  ticket: "Nu am putut pregăti încărcarea. Încearcă din nou.",
} as const;
