import type { MetadataRoute } from "next";
import { createAdminClient } from "@/lib/supabase/admin";
import { siteUrl } from "@/lib/types";

export const revalidate = 3600;

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = siteUrl();
  const legalPages = ["clasament", "termeni", "confidentialitate", "contact"].map(
    (path) => ({ url: `${base}/${path}`, changeFrequency: "yearly" as const })
  );

  // La build (CI/Docker) cheile Supabase pot lipsi — sitemap-ul se
  // regenerează oricum la rulare (revalidate), deci întoarcem minimul.
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY || !process.env.NEXT_PUBLIC_SUPABASE_URL) {
    return [{ url: base, changeFrequency: "daily" }, ...legalPages];
  }
  const admin = createAdminClient();

  const [{ data: cities }, { data: categories }, { data: tags }, { data: listings }] =
    await Promise.all([
      admin.from("cities").select("slug").eq("is_active", true),
      admin.from("listing_categories").select("slug"),
      admin.from("listing_tags").select("slug"),
      admin.from("listings").select("slug, created_at").eq("status", "approved"),
    ]);

  const entries: MetadataRoute.Sitemap = [
    { url: base, changeFrequency: "daily" },
    ...legalPages,
  ];

  for (const city of cities ?? []) {
    entries.push({ url: `${base}/${city.slug}`, changeFrequency: "daily" });
    for (const cat of categories ?? []) {
      entries.push({
        url: `${base}/${city.slug}/${cat.slug}`,
        changeFrequency: "daily",
      });
    }
    for (const tag of tags ?? []) {
      entries.push({
        url: `${base}/${city.slug}/gust/${tag.slug}`,
        changeFrequency: "weekly",
      });
    }
  }

  for (const listing of listings ?? []) {
    entries.push({
      url: `${base}/firma/${listing.slug}`,
      lastModified: listing.created_at,
      changeFrequency: "weekly",
    });
  }

  return entries;
}
