-- Afișele se mută într-un bucket PRIVAT.
--
-- Până acum SVG-urile generate ajungeau în bucket-ul public `promo-images`,
-- la `posters/<uid>/<id>.svg`. Un SVG e un document activ: chiar dacă acum
-- validăm strict ce intră în el, un fișier servit de pe o origine publică
-- rămâne o suprafață inutilă (găzduire gratuită de conținut, phishing).
-- Afișul e oricum conținutul plătit al unui singur utilizator, deci nu are
-- de ce să fie public — se servește prin URL semnat, cu expirare.
--
-- Migrare aditivă și idempotentă. Afișele deja existente rămân în
-- `promo-images` și continuă să funcționeze: rândurile lor din
-- `promo_posters` păstrează un URL public absolut, iar codul deosebește un
-- URL absolut (vechi) de o cale relativă (nou).

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'promo-posters',
  'promo-posters',
  false,
  5242880,
  array['image/svg+xml']
)
on conflict (id) do update set
  public = false,
  file_size_limit = 5242880,
  allowed_mime_types = array['image/svg+xml'];

-- Nicio politică pentru anon/authenticated: scrierea se face exclusiv cu
-- service role (serverul alege calea, clientul nu o poate influența), iar
-- citirea prin URL semnat, emis tot de server după verificarea proprietății.
drop policy if exists "Afișele se citesc doar prin URL semnat" on storage.objects;

-- `promo-images` nu mai are nevoie să accepte SVG: acolo intră doar pozele
-- sursă încărcate de utilizator.
update storage.buckets
  set allowed_mime_types = array[
    'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'
  ]
  where id = 'promo-images';
