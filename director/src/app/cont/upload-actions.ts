"use server";

import { createClient } from "@/lib/supabase/server";
import { issueUploadTicket } from "@/lib/upload/server";
import { UPLOAD_MESSAGES, UPLOAD_PURPOSES, isUploadMime } from "@/lib/upload/shared";

export type UploadTicket =
  | { ok: true; path: string; token: string }
  | { ok: false; error: string };

/**
 * Emite un bilet de încărcare directă în Storage pentru pozele unei listări.
 * Primește DOAR tipul declarat; calea (`<user_id>/<uuid>.<ext>`, cu extensia
 * din lista permisă) o alege serverul, iar tokenul semnat e legat de acea
 * cale — clientul nu poate scrie în altă parte.
 */
export async function requestListingUploadTicket(mime: string): Promise<UploadTicket> {
  if (!isUploadMime(mime)) return { ok: false, error: UPLOAD_MESSAGES.type };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { ok: false, error: "Sesiunea a expirat — autentifică-te din nou." };

  const ticket = await issueUploadTicket(UPLOAD_PURPOSES.listing.bucket, user.id, mime);
  if (!ticket) return { ok: false, error: UPLOAD_MESSAGES.ticket };
  return { ok: true, ...ticket };
}
