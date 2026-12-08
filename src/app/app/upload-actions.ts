"use server";

import { createClient } from "@/lib/supabase/server";
import { issueUploadTicket } from "@/lib/upload/server";
import {
  UPLOAD_MESSAGES,
  UPLOAD_PURPOSES,
  isUploadMime,
  isUploadPurpose,
} from "@/lib/upload/shared";
import { getOwnedRestaurant } from "./actions";

export type UploadTicket =
  | { ok: true; path: string; token: string }
  | { ok: false; error: string };

/**
 * Emite un bilet de încărcare directă în Storage. Primește DOAR scopul și
 * tipul declarat; calea (folderul din sesiune + UUID nou + extensia din lista
 * permisă) o alege serverul, iar tokenul semnat e legat de acea cale — clientul
 * nu poate scrie în altă parte.
 */
export async function requestUploadTicket(
  purpose: string,
  mime: string
): Promise<UploadTicket> {
  if (!isUploadPurpose(purpose) || !isUploadMime(mime)) {
    return { ok: false, error: UPLOAD_MESSAGES.type };
  }

  // Autorizare: folderul vine din sesiune, niciodată din cerere.
  let folder: string;
  if (purpose === "menu") {
    const restaurant = await getOwnedRestaurant();
    if (!restaurant) return { ok: false, error: "Nu ai un restaurant în cont." };
    folder = restaurant.id;
  } else {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return { ok: false, error: "Sesiunea a expirat — autentifică-te din nou." };
    folder = user.id;
  }

  const ticket = await issueUploadTicket(UPLOAD_PURPOSES[purpose].bucket, folder, mime);
  if (!ticket) return { ok: false, error: UPLOAD_MESSAGES.ticket };
  return { ok: true, ...ticket };
}
