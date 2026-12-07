"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import Stripe from "stripe";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { slugify } from "@/lib/types";
import { safeWebUrl } from "@/lib/safe";
import {
  parseIssuedPaths,
  publicUrl,
  removeUploads,
  verifyUploadedImage,
} from "@/lib/upload/server";
import { MAX_LISTING_IMAGES, UPLOAD_MESSAGES, UPLOAD_PURPOSES } from "@/lib/upload/shared";

async function requireUser() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/cont");
  return user;
}

const IMAGES_BUCKET = UPLOAD_PURPOSES.listing.bucket;

/** Pozele trimise de formular (căi emise de server pentru acest utilizator). */
function submittedImagePaths(formData: FormData, userId: string) {
  return parseIssuedPaths(formData.getAll("image_paths"), userId);
}

/**
 * Pozele au fost încărcate deja de browser direct în Storage; aici primim doar
 * căile. Fiecare se verifică (formă, dimensiune reală, tip real din octeți —
 * nu Content-Type-ul sau extensia venite de la client); cea respinsă se
 * șterge. La primul refuz le ștergem pe toate, ca să nu rămână orfane.
 */
async function consumeUploadedImages(
  formData: FormData,
  userId: string,
  room: number
): Promise<{ ok: true; paths: string[]; urls: string[] } | { ok: false; error: string }> {
  const { valid, hasInvalid } = submittedImagePaths(formData, userId);
  const refuse = async (error: string) => {
    await removeUploads(IMAGES_BUCKET, valid);
    return { ok: false as const, error };
  };
  if (hasInvalid) return refuse(UPLOAD_MESSAGES.invalid);
  if (valid.length > room) {
    return refuse(`O listare poate avea maximum ${MAX_LISTING_IMAGES} poze.`);
  }
  for (const path of valid) {
    const result = await verifyUploadedImage({
      bucket: IMAGES_BUCKET,
      folder: userId,
      path,
      maxBytes: UPLOAD_PURPOSES.listing.maxBytes,
    });
    if (!result.ok) return refuse(result.error);
  }
  return {
    ok: true,
    paths: valid,
    urls: valid.map((path) => publicUrl(IMAGES_BUCKET, path)),
  };
}

function listingFieldsFrom(formData: FormData) {
  const rating = parseFloat(String(formData.get("google_rating") || ""));
  const ratingCount = parseInt(String(formData.get("google_rating_count") || ""), 10);
  return {
    name: String(formData.get("name") ?? "").trim(),
    description: String(formData.get("description") ?? "").trim() || null,
    address: String(formData.get("address") ?? "").trim() || null,
    phone: String(formData.get("phone") ?? "").trim() || null,
    email: String(formData.get("email") ?? "").trim() || null,
    website: String(formData.get("website") ?? "").trim() || null,
    google_maps_url: String(formData.get("google_maps_url") ?? "").trim() || null,
    google_rating:
      Number.isFinite(rating) && rating >= 1 && rating <= 5
        ? Math.round(rating * 10) / 10
        : null,
    google_rating_count:
      Number.isFinite(ratingCount) && ratingCount >= 0 ? ratingCount : null,
    program: String(formData.get("program") ?? "").trim() || null,
  };
}

/** Linkurile externe acceptă doar http/https; întoarce mesajul de eroare sau null. */
function validateOutboundUrls(fields: ReturnType<typeof listingFieldsFrom>): string | null {
  if (fields.website && !safeWebUrl(fields.website)) {
    return "Site-ul trebuie să înceapă cu http:// sau https://.";
  }
  if (fields.google_maps_url && !safeWebUrl(fields.google_maps_url)) {
    return "Linkul Google Maps trebuie să înceapă cu http:// sau https://.";
  }
  return null;
}

export async function createListing(formData: FormData) {
  const user = await requireUser();
  const fields = listingFieldsFrom(formData);
  // Orice refuz de mai jos șterge pozele deja încărcate de browser.
  async function bail(message: string): Promise<never> {
    await removeUploads(IMAGES_BUCKET, submittedImagePaths(formData, user.id).valid);
    return redirect(`/cont/adauga?error=${encodeURIComponent(message)}`);
  }
  const urlError = validateOutboundUrls(fields);
  if (urlError) return bail(urlError);
  fields.website = safeWebUrl(fields.website);
  fields.google_maps_url = safeWebUrl(fields.google_maps_url);
  const categoryId = String(formData.get("category_id") ?? "");
  const cityId = String(formData.get("city_id") ?? "");
  if (!fields.name || !categoryId || !cityId) {
    return bail("Numele, categoria și orașul sunt obligatorii.");
  }

  const admin = createAdminClient();
  let slug = slugify(fields.name);
  const { data: slugTaken } = await admin
    .from("listings")
    .select("id")
    .eq("slug", slug)
    .maybeSingle();
  if (slugTaken) slug = `${slug}-${crypto.randomUUID().slice(0, 4)}`;

  const uploaded = await consumeUploadedImages(formData, user.id, MAX_LISTING_IMAGES);
  if (!uploaded.ok) redirect(`/cont/adauga?error=${encodeURIComponent(uploaded.error)}`);

  const { data: listing, error } = await admin
    .from("listings")
    .insert({
      owner_id: user.id,
      slug,
      category_id: categoryId,
      city_id: cityId,
      images: uploaded.urls,
      status: "pending",
      ...fields,
    })
    .select("id")
    .single();
  if (error || !listing) {
    await removeUploads(IMAGES_BUCKET, uploaded.paths);
    redirect(`/cont/adauga?error=${encodeURIComponent(error?.message ?? "Eroare la salvare.")}`);
  }

  const tagIds = formData.getAll("tags").map(String).filter(Boolean);
  if (tagIds.length > 0) {
    await admin
      .from("listing_tag_map")
      .insert(tagIds.map((tag_id) => ({ listing_id: listing.id, tag_id })));
  }

  revalidatePath("/cont");
  redirect("/cont?created=1");
}

export async function updateListing(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");

  const admin = createAdminClient();
  const { data: listing } = await admin
    .from("listings")
    .select("id, owner_id, images")
    .eq("id", id)
    .maybeSingle();
  // Orice refuz de mai jos șterge pozele deja încărcate de browser.
  async function bail(to: string, message?: string): Promise<never> {
    await removeUploads(IMAGES_BUCKET, submittedImagePaths(formData, user.id).valid);
    return redirect(message ? `${to}?error=${encodeURIComponent(message)}` : to);
  }
  if (!listing || listing.owner_id !== user.id) return bail("/cont");

  const fields = listingFieldsFrom(formData);
  const urlError = validateOutboundUrls(fields);
  if (urlError) return bail(`/cont/editare/${id}`, urlError);
  fields.website = safeWebUrl(fields.website);
  fields.google_maps_url = safeWebUrl(fields.google_maps_url);
  if (!fields.name) return bail(`/cont/editare/${id}`, "Numele este obligatoriu.");

  const uploaded = await consumeUploadedImages(
    formData,
    user.id,
    Math.max(0, MAX_LISTING_IMAGES - listing.images.length)
  );
  if (!uploaded.ok) {
    redirect(`/cont/editare/${id}?error=${encodeURIComponent(uploaded.error)}`);
  }

  const { error: updateError } = await admin
    .from("listings")
    .update({
      ...fields,
      // Pozele noi se adaugă la cele existente (max 8 în total).
      images: [...listing.images, ...uploaded.urls],
    })
    .eq("id", id);
  if (updateError) {
    await removeUploads(IMAGES_BUCKET, uploaded.paths);
    redirect(`/cont/editare/${id}?error=${encodeURIComponent(updateError.message)}`);
  }

  const tagIds = formData.getAll("tags").map(String).filter(Boolean);
  await admin.from("listing_tag_map").delete().eq("listing_id", id);
  if (tagIds.length > 0) {
    await admin
      .from("listing_tag_map")
      .insert(tagIds.map((tag_id) => ({ listing_id: id, tag_id })));
  }

  revalidatePath("/cont");
  redirect("/cont?updated=1");
}

export async function removeImage(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");
  const imageUrl = String(formData.get("image_url") ?? "");

  const admin = createAdminClient();
  const { data: listing } = await admin
    .from("listings")
    .select("id, owner_id, images")
    .eq("id", id)
    .maybeSingle();
  if (!listing || listing.owner_id !== user.id) redirect("/cont");

  await admin
    .from("listings")
    .update({ images: listing.images.filter((img: string) => img !== imageUrl) })
    .eq("id", id);

  revalidatePath(`/cont/editare/${id}`);
  redirect(`/cont/editare/${id}`);
}

/** Checkout Stripe pentru planul Promovat (abonament lunar per listare). */
export async function startFeaturedCheckout(formData: FormData) {
  const user = await requireUser();
  const id = String(formData.get("id") ?? "");

  if (!process.env.STRIPE_SECRET_KEY || !process.env.STRIPE_PRICE_FEATURED) {
    redirect(`/cont?error=${encodeURIComponent("Plățile nu sunt configurate încă — scrie-ne și activăm manual.")}`);
  }

  const admin = createAdminClient();
  const { data: listing } = await admin
    .from("listings")
    .select("id, owner_id, name, is_featured")
    .eq("id", id)
    .maybeSingle();
  if (!listing || listing.owner_id !== user.id || listing.is_featured) {
    redirect("/cont");
  }

  const stripe = new Stripe(process.env.STRIPE_SECRET_KEY!);
  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    customer_email: user.email ?? undefined,
    line_items: [{ price: process.env.STRIPE_PRICE_FEATURED!, quantity: 1 }],
    subscription_data: { metadata: { listing_id: listing.id, kind: "featured" } },
    metadata: { listing_id: listing.id, kind: "featured" },
    success_url: `${process.env.NEXT_PUBLIC_SITE_URL}/cont?featured=1`,
    cancel_url: `${process.env.NEXT_PUBLIC_SITE_URL}/cont`,
    locale: "ro",
  });

  redirect(session.url!);
}
