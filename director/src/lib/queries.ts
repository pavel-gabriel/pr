import { createClient } from "@/lib/supabase/server";
import type {
  City,
  ListingCategory,
  ListingTag,
  ListingWithRelations,
} from "@/lib/types";

/** Selectul standard cu relațiile listării (categorie, oraș, specialități). */
export const LISTING_SELECT =
  "*, category:listing_categories(*), city:cities(*), tags:listing_tags(*)";

export async function getCities(): Promise<City[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("cities").select("*").order("name");
  return (data ?? []) as City[];
}

export async function getCityBySlug(slug: string): Promise<City | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("cities")
    .select("*")
    .eq("slug", slug)
    .maybeSingle();
  return data as City | null;
}

export async function getCategories(): Promise<ListingCategory[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("listing_categories")
    .select("*")
    .order("sort_order");
  return (data ?? []) as ListingCategory[];
}

export async function getTags(): Promise<ListingTag[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("listing_tags").select("*").order("name");
  return (data ?? []) as ListingTag[];
}

/** Câte listări pe pagină în paginile publice de listare. */
export const PAGE_SIZE = 24;

const TAG_INNER_SELECT =
  "*, category:listing_categories(*), city:cities(*), tags:listing_tags!inner(*)";

interface ApprovedFilters {
  cityId: string;
  categoryId?: string;
  tagSlug?: string;
}

/** Listările aprobate dintr-un oraș, featured întâi, apoi după rating. */
export async function getApprovedListings(
  opts: ApprovedFilters & { limit?: number }
): Promise<ListingWithRelations[]> {
  const { listings } = await getApprovedListingsPage({
    ...opts,
    page: 1,
    pageSize: Math.min(Math.max(opts.limit ?? 60, 1), 100),
    withCount: false,
  });
  return listings;
}

/** O pagină de listări aprobate + totalul (interogare de numărare separată, doar id). */
export async function getApprovedListingsPage(
  opts: ApprovedFilters & { page?: number; pageSize?: number; withCount?: boolean }
): Promise<{ listings: ListingWithRelations[]; total: number }> {
  const supabase = await createClient();
  const pageSize = Math.min(Math.max(opts.pageSize ?? PAGE_SIZE, 1), 100);
  const page = Math.max(Math.floor(opts.page ?? 1), 1);
  const from = (page - 1) * pageSize;
  const select = opts.tagSlug ? TAG_INNER_SELECT : LISTING_SELECT;

  // Builderul PostgREST are tipuri foarte adânci; filtrele comune le aplicăm printr-o interfață minimă.
  interface Filterable {
    eq(column: string, value: string): Filterable;
  }
  const apply = <T,>(q: T): T => {
    let query = (q as unknown as Filterable)
      .eq("status", "approved")
      .eq("city_id", opts.cityId);
    if (opts.categoryId) query = query.eq("category_id", opts.categoryId);
    // Filtrarea pe specialitate: prin join-ul embedded (inner) pe slug.
    if (opts.tagSlug) query = query.eq("tags.slug", opts.tagSlug);
    return query as unknown as T;
  };

  const dataQuery = apply(supabase.from("listings").select(select))
    .order("is_featured", { ascending: false })
    // NU ordonăm după notă: e completată de proprietar în formular, deci
    // oricine își putea urca poziția tastând 5.0. Criteriu neutru: vechimea.
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, from + pageSize - 1);

  const countQuery =
    opts.withCount === false
      ? null
      : apply(
          supabase
            .from("listings")
            .select(opts.tagSlug ? "id, tags:listing_tags!inner(id)" : "id", {
              count: "exact",
              head: true,
            })
        );

  const [{ data }, countRes] = await Promise.all([dataQuery, countQuery]);
  return {
    listings: (data ?? []) as unknown as ListingWithRelations[],
    total: countRes?.count ?? (data?.length ?? 0),
  };
}

/** Vizitele din ultimele 30 de zile per listare (prin service role). */
export async function getViewsLast30Days(
  listingIds: string[]
): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  if (listingIds.length === 0) return result;

  const { createAdminClient } = await import("@/lib/supabase/admin");
  const admin = createAdminClient();
  const monthAgo = new Date(Date.now() - 30 * 24 * 60 * 60 * 1000)
    .toISOString()
    .slice(0, 10);
  const { data } = await admin
    .from("listing_views")
    .select("listing_id, views")
    .in("listing_id", listingIds)
    .gte("day", monthAgo);
  for (const row of data ?? []) {
    result.set(row.listing_id, (result.get(row.listing_id) ?? 0) + row.views);
  }
  return result;
}

export async function getListingBySlug(
  slug: string
): Promise<ListingWithRelations | null> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("listings")
    .select(LISTING_SELECT)
    .eq("slug", slug)
    .maybeSingle();
  return data as unknown as ListingWithRelations | null;
}
