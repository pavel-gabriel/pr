"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  parseIssuedPaths,
  publicUrl,
  removeUploads,
  verifyUploadedImage,
} from "@/lib/upload/server";
import { UPLOAD_MESSAGES, UPLOAD_PURPOSES } from "@/lib/upload/shared";
import type { Restaurant } from "@/lib/types";

const IMAGES_BUCKET = UPLOAD_PURPOSES.menu.bucket;

/** Restaurantul utilizatorului curent (primul — un restaurant per cont în MVP). */
export async function getOwnedRestaurant(): Promise<Restaurant | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;

  const { data } = await supabase
    .from("restaurants")
    .select("*")
    .eq("owner_id", user.id)
    .order("created_at")
    .limit(1)
    .maybeSingle();
  return data;
}

function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/ă/g, "a")
    .replace(/â/g, "a")
    .replace(/î/g, "i")
    .replace(/ș|ş/g, "s")
    .replace(/ț|ţ/g, "t")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

/**
 * Poza a fost încărcată deja de browser direct în Storage; aici primim doar
 * calea. O verificăm (formă, dimensiune reală, tip real din octeți) și, dacă
 * trece, întoarcem URL-ul public. Poza invalidă se șterge din Storage.
 */
async function consumeUploadedImage(
  formData: FormData,
  field: string,
  restaurantId: string
): Promise<{ url: string; path: string } | null> {
  const { valid, hasInvalid } = parseIssuedPaths(formData.getAll(field), restaurantId);
  if (hasInvalid || valid.length > 1) {
    await removeUploads(IMAGES_BUCKET, valid);
    throw new Error(UPLOAD_MESSAGES.invalid);
  }
  if (valid.length === 0) return null;
  const result = await verifyUploadedImage({
    bucket: IMAGES_BUCKET,
    folder: restaurantId,
    path: valid[0],
    maxBytes: UPLOAD_PURPOSES.menu.maxBytes,
  });
  if (!result.ok) throw new Error(result.error);
  return { url: publicUrl(IMAGES_BUCKET, result.path), path: result.path };
}

/** Șterge poza trimisă într-un formular refuzat înainte de a fi folosită. */
async function discardSubmittedImage(formData: FormData, restaurantId: string) {
  const { valid } = parseIssuedPaths(formData.getAll("image_path"), restaurantId);
  await removeUploads(IMAGES_BUCKET, valid);
}

// ── Restaurant ────────────────────────────────────────────────────────────

export async function createRestaurant(formData: FormData) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const name = String(formData.get("name") ?? "").trim();
  if (!name) redirect("/app?error=Numele+este+obligatoriu");

  const slug = slugify(String(formData.get("slug") || name));
  const { error } = await supabase.from("restaurants").insert({
    owner_id: user.id,
    name,
    slug,
    description: String(formData.get("description") ?? "").trim() || null,
    address: String(formData.get("address") ?? "").trim() || null,
    phone: String(formData.get("phone") ?? "").trim() || null,
    brand_color: String(formData.get("brand_color") || "#059669"),
  });

  if (error) {
    const msg =
      error.code === "23505"
        ? "Adresa (slug-ul) este deja folosită — alege alta."
        : error.message;
    redirect(`/app?error=${encodeURIComponent(msg)}`);
  }

  revalidatePath("/app");
  redirect("/app");
}

export async function updateRestaurant(formData: FormData) {
  const supabase = await createClient();
  const restaurant = await getOwnedRestaurant();
  if (!restaurant) redirect("/app");

  let logo: { url: string; path: string } | null = null;
  try {
    logo = await consumeUploadedImage(formData, "logo_path", restaurant.id);
  } catch (e) {
    redirect(
      `/app?error=${encodeURIComponent(e instanceof Error ? e.message : "Upload eșuat")}`
    );
  }

  const { error } = await supabase
    .from("restaurants")
    .update({
      name: String(formData.get("name") ?? restaurant.name).trim(),
      description:
        String(formData.get("description") ?? "").trim() || null,
      address: String(formData.get("address") ?? "").trim() || null,
      phone: String(formData.get("phone") ?? "").trim() || null,
      brand_color: String(formData.get("brand_color") || restaurant.brand_color),
      is_published: formData.get("is_published") === "on",
      ...(logo ? { logo_url: logo.url } : {}),
    })
    .eq("id", restaurant.id);

  if (error) {
    // Poza nu a ajuns în nicio înregistrare: nu o lăsăm orfană în Storage.
    if (logo) await removeUploads(IMAGES_BUCKET, [logo.path]);
    redirect(`/app?error=${encodeURIComponent(error.message)}`);
  }
  revalidatePath("/app");
  revalidatePath(`/m/${restaurant.slug}`);
  redirect("/app");
}

// ── Categorii ─────────────────────────────────────────────────────────────

export async function createCategory(formData: FormData) {
  const supabase = await createClient();
  const restaurant = await getOwnedRestaurant();
  if (!restaurant) redirect("/app");

  const name = String(formData.get("name") ?? "").trim();
  if (name) {
    await supabase.from("menu_categories").insert({
      restaurant_id: restaurant.id,
      name,
      sort_order: Number(formData.get("sort_order") || 0),
    });
  }
  revalidatePath("/app/meniu");
  revalidatePath(`/m/${restaurant.slug}`);
  redirect("/app/meniu");
}

export async function deleteCategory(formData: FormData) {
  const supabase = await createClient();
  const restaurant = await getOwnedRestaurant();
  if (!restaurant) redirect("/app");

  await supabase
    .from("menu_categories")
    .delete()
    .eq("id", String(formData.get("id")))
    .eq("restaurant_id", restaurant.id);

  revalidatePath("/app/meniu");
  revalidatePath(`/m/${restaurant.slug}`);
  redirect("/app/meniu");
}

// ── Preparate ─────────────────────────────────────────────────────────────

export async function createItem(formData: FormData) {
  const supabase = await createClient();
  const restaurant = await getOwnedRestaurant();
  if (!restaurant) redirect("/app");

  const name = String(formData.get("name") ?? "").trim();
  const categoryId = String(formData.get("category_id") ?? "");
  const priceLei = parseFloat(String(formData.get("price") || "0"));
  if (!name || !categoryId) {
    // Poza (dacă există) a fost deja încărcată de browser: o ștergem.
    await discardSubmittedImage(formData, restaurant.id);
    redirect("/app/meniu?error=Nume+si+categorie+obligatorii");
  }

  let image: { url: string; path: string } | null = null;
  try {
    image = await consumeUploadedImage(formData, "image_path", restaurant.id);
  } catch (e) {
    redirect(
      `/app/meniu?error=${encodeURIComponent(e instanceof Error ? e.message : "Upload eșuat")}`
    );
  }

  const { error } = await supabase.from("menu_items").insert({
    restaurant_id: restaurant.id,
    category_id: categoryId,
    name,
    name_en: String(formData.get("name_en") ?? "").trim() || null,
    description: String(formData.get("description") ?? "").trim() || null,
    description_en:
      String(formData.get("description_en") ?? "").trim() || null,
    price_cents: Math.round((Number.isFinite(priceLei) ? priceLei : 0) * 100),
    image_url: image?.url ?? null,
    allergens: String(formData.get("allergens") ?? "")
      .split(",")
      .map((a) => a.trim())
      .filter(Boolean),
  });

  if (error) {
    if (image) await removeUploads(IMAGES_BUCKET, [image.path]);
    redirect(`/app/meniu?error=${encodeURIComponent(error.message)}`);
  }
  revalidatePath("/app/meniu");
  revalidatePath(`/m/${restaurant.slug}`);
  redirect("/app/meniu");
}

export async function updateItem(formData: FormData) {
  const supabase = await createClient();
  const restaurant = await getOwnedRestaurant();
  if (!restaurant) redirect("/app");

  const id = String(formData.get("id"));
  const priceLei = parseFloat(String(formData.get("price") || "0"));

  let image: { url: string; path: string } | null = null;
  try {
    image = await consumeUploadedImage(formData, "image_path", restaurant.id);
  } catch (e) {
    redirect(
      `/app/meniu?error=${encodeURIComponent(e instanceof Error ? e.message : "Upload eșuat")}`
    );
  }

  const { error } = await supabase
    .from("menu_items")
    .update({
      name: String(formData.get("name") ?? "").trim(),
      name_en: String(formData.get("name_en") ?? "").trim() || null,
      description: String(formData.get("description") ?? "").trim() || null,
      description_en:
        String(formData.get("description_en") ?? "").trim() || null,
      price_cents: Math.round((Number.isFinite(priceLei) ? priceLei : 0) * 100),
      is_available: formData.get("is_available") === "on",
      allergens: String(formData.get("allergens") ?? "")
        .split(",")
        .map((a) => a.trim())
        .filter(Boolean),
      ...(image ? { image_url: image.url } : {}),
    })
    .eq("id", id)
    .eq("restaurant_id", restaurant.id);
  if (error) {
    if (image) await removeUploads(IMAGES_BUCKET, [image.path]);
    redirect(`/app/meniu?error=${encodeURIComponent(error.message)}`);
  }

  revalidatePath("/app/meniu");
  revalidatePath(`/m/${restaurant.slug}`);
  redirect("/app/meniu");
}

export async function deleteItem(formData: FormData) {
  const supabase = await createClient();
  const restaurant = await getOwnedRestaurant();
  if (!restaurant) redirect("/app");

  await supabase
    .from("menu_items")
    .delete()
    .eq("id", String(formData.get("id")))
    .eq("restaurant_id", restaurant.id);

  revalidatePath("/app/meniu");
  revalidatePath(`/m/${restaurant.slug}`);
  redirect("/app/meniu");
}
