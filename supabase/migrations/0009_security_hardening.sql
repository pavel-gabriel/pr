-- FTF Platform — întărire securitate (audit): escaladare de privilegii,
-- plan plătit gratuit, joburi video falsificabile, scrieri nerestricționate
-- în Storage, statistici umflate, rânduri de meniu cross-tenant.
-- Migrare aditivă și idempotentă: poate fi rulată de mai multe ori.

-- ── 1. profiles: utilizatorul nu își poate seta is_admin ────────────────
-- Privilegii pe coloane: doar full_name e editabil din API. SELECT rămâne
-- neatins (politica „Profil propriu vizibil” are nevoie de el).
revoke update on public.profiles from authenticated, anon;
grant update (full_name) on public.profiles to authenticated;

-- Defense in depth: și politica interzice schimbarea is_admin.
drop policy if exists "Profil propriu editabil" on public.profiles;
create policy "Profil propriu editabil" on public.profiles
  for update
  using (auth.uid () = id)
  with check (
    auth.uid () = id
    and is_admin = (select p.is_admin from public.profiles p where p.id = auth.uid ())
  );

-- ── 2. restaurants: planul se scrie doar de service role (webhook Stripe) ─
-- Coloanele editate legitim de updateRestaurant (src/app/app/actions.ts):
-- name, description, address, phone, brand_color, is_published, logo_url.
-- NU se acordă: plan, slug, owner_id, id, created_at.
revoke update on public.restaurants from authenticated, anon;
grant update (name, description, address, phone, brand_color, is_published, logo_url)
  on public.restaurants to authenticated;

drop policy if exists "Proprietarul creează" on public.restaurants;
create policy "Proprietarul creează" on public.restaurants
  for insert with check (auth.uid () = owner_id and plan = 'trial');

drop policy if exists "Proprietarul editează" on public.restaurants;
create policy "Proprietarul editează" on public.restaurants
  for update using (auth.uid () = owner_id)
  with check (auth.uid () = owner_id);

-- ── 3. video_jobs: joburile se creează doar prin service role ───────────
-- SELECT rămâne (proprietarul își vede joburile); nu există politici de
-- INSERT/UPDATE pentru utilizatori.
drop policy if exists "Proprietarul creează joburi" on public.video_jobs;

-- ── 4. Storage: scrieri doar în folderul propriu, limite și MIME ────────
-- menu-images: aplicația urcă la `<restaurant_id>/<uuid>.<ext>`, deci
-- folderul trebuie să fie un restaurant al utilizatorului.
drop policy if exists "Utilizatorii autentificați încarcă poze" on storage.objects;
create policy "Utilizatorii autentificați încarcă poze" on storage.objects
  for insert with check (
    bucket_id = 'menu-images'
    and auth.role () = 'authenticated'
    and exists (
      select 1 from public.restaurants r
      where r.id::text = (storage.foldername (name))[1]
        and r.owner_id = auth.uid ()
    )
  );

-- listing-images: în prezent scrie doar service role (nu trece prin RLS);
-- politica permite doar folderul `<user_id>/`.
drop policy if exists "Utilizatorii autentificați încarcă poze de listare" on storage.objects;
create policy "Utilizatorii autentificați încarcă poze de listare" on storage.objects
  for insert with check (
    bucket_id = 'listing-images'
    and auth.role () = 'authenticated'
    and (storage.foldername (name))[1] = auth.uid ()::text
  );

-- promo-images: pozele sursă merg la `<user_id>/<uuid>.<ext>`. Afișele
-- (`posters/<user_id>/<id>.svg`) sunt scrise cu service role, deci nu au
-- nevoie de politică; SVG nu se permite din încărcările utilizatorilor.
drop policy if exists "Utilizatorii autentificați încarcă poze promo" on storage.objects;
create policy "Utilizatorii autentificați încarcă poze promo" on storage.objects
  for insert with check (
    bucket_id = 'promo-images'
    and auth.role () = 'authenticated'
    and (storage.foldername (name))[1] = auth.uid ()::text
    and lower(name) not like '%.svg'
  );

-- Bucket-urile publice servesc obiectele individuale prin URL public fără
-- politică de SELECT; eliminăm politicile care permit LISTAREA întregului bucket.
drop policy if exists "Poze publice la citire" on storage.objects;
drop policy if exists "Pozele listărilor sunt publice" on storage.objects;
drop policy if exists "Pozele promo sunt publice la citire" on storage.objects;

-- Limite de dimensiune și tipuri MIME permise.
update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif']
where id in ('menu-images', 'listing-images');

-- promo-images include și afișele SVG generate de server.
update storage.buckets
set file_size_limit = 5242880,
    allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/svg+xml']
where id = 'promo-images';

update storage.buckets
set file_size_limit = 52428800,
    allowed_mime_types = array['video/mp4']
where id = 'menu-videos';

-- ── 5. increment_listing_view: doar service role ────────────────────────
revoke execute on function public.increment_listing_view (uuid) from public, anon, authenticated;
grant execute on function public.increment_listing_view (uuid) to service_role;

-- ── 6. menu_categories / menu_items: WITH CHECK pe proprietar ───────────
drop policy if exists "Proprietarul gestionează categoriile" on public.menu_categories;
create policy "Proprietarul gestionează categoriile" on public.menu_categories
  for all
  using (
    exists (
      select 1 from public.restaurants r
      where r.id = restaurant_id and r.owner_id = auth.uid ()
    )
  )
  with check (
    exists (
      select 1 from public.restaurants r
      where r.id = restaurant_id and r.owner_id = auth.uid ()
    )
  );

-- La preparate, categoria referită trebuie să aparțină aceluiași restaurant.
drop policy if exists "Proprietarul gestionează preparatele" on public.menu_items;
create policy "Proprietarul gestionează preparatele" on public.menu_items
  for all
  using (
    exists (
      select 1 from public.restaurants r
      where r.id = restaurant_id and r.owner_id = auth.uid ()
    )
  )
  with check (
    exists (
      select 1 from public.restaurants r
      where r.id = restaurant_id and r.owner_id = auth.uid ()
    )
    and exists (
      select 1 from public.menu_categories c
      where c.id = menu_items.category_id
        and c.restaurant_id = menu_items.restaurant_id
    )
  );
