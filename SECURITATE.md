# Raport de securitate

Audit făcut în două treceri independente — una pe completitudine și
corectitudine, una din perspectiva unui atacator (injection, SSRF, abuz de
cotă, escaladare de privilegii) — plus remedierea tuturor punctelor
confirmate. Documentul listează ce s-a găsit, ce s-a reparat și cum a fost
verificat.

Ce **nu** acoperă: nu s-a testat nimic împotriva proiectului Supabase real,
a contului Stripe live sau a fal.ai. Verificările de bază de date au rulat pe
un PostgreSQL local; restul e revizuit la nivel de cod.

---

## Critice — exploatabile direct, reparate

### 1. Orice utilizator logat putea deveni administrator

Politica `profiles` „Profil propriu editabil" era `for update using
(auth.uid() = id)`, fără `WITH CHECK` și fără restricție pe coloane. PostgREST
e expus public cu cheia `anon`, deci un simplu apel:

```
PATCH /rest/v1/profiles?id=eq.<propriul_id>   {"is_admin": true}
```

dădea acces la panoul de admin al ambelor aplicații: datele personale ale
tuturor lead-urilor (nume, email, telefon), moderarea directorului și
promovarea gratuită a propriilor listări.

**Reparat** (`0010`… de fapt `0009_security_hardening.sql`): privilegii pe
coloane — `revoke update on public.profiles from authenticated`, apoi
`grant update (full_name)`. Politica are în plus un `WITH CHECK` care cere ca
`is_admin` să rămână egal cu valoarea curentă.

**Verificat pe PostgreSQL:** `authenticated` are drept de UPDATE exclusiv pe
`profiles.full_name`.

### 2. Plan plătit gratuit

`restaurants.plan` era scriabil de proprietar prin aceeași politică
permisivă, deci oricine își seta `plan = 'pro'` și primea 30 de clipuri video
AI și 200 de texte AI pe lună — cheltuieli reale la fal.ai și Anthropic,
venit zero.

**Reparat:** UPDATE revocat pe tabel, acordat doar pe coloanele pe care le
scrie efectiv aplicația (`name, description, address, phone, brand_color,
is_published, logo_url`). `plan`, `slug` și `owner_id` se scriu doar cu
service role, adică doar din webhook-ul Stripe. Politica de INSERT cere
`plan = 'trial'`.

**Verificat pe PostgreSQL:** `plan` nu apare între coloanele scriabile de
`authenticated`.

### 3. Funcția de video pentru meniuri era complet nefuncțională — și plăteam pentru ea

`video_jobs` avea politici de SELECT și INSERT, dar **niciuna de UPDATE**.
Codul scria prin clientul utilizatorului, iar PostgREST tratează un UPDATE
filtrat de RLS ca succes cu zero rânduri afectate — fără eroare. Consecința
în lanț: `provider_request_id` nu se salva niciodată → webhook-ul fal.ai nu
putea găsi jobul → clipul nu se atașa niciodată la preparat → cota
utilizatorului era consumată și fal.ai factura oricum.

**Reparat:** toate scrierile pe `video_jobs` trec prin clientul service role;
autorizarea rămâne în cod (proprietatea restaurantului și a preparatului se
verifică prin clientul utilizatorului, sub RLS, înainte de orice scriere), și
eroarea fiecărui `insert`/`update` e verificată — mai multe erau ignorate
complet.

### 4. Webhook fal.ai neautentificat → SSRF cu exfiltrare

`/api/video/webhook` accepta orice POST, căuta jobul după un
`provider_request_id` din corpul cererii, descărca URL-ul primit și îl urca
într-un bucket **public**. Un atacator putea cere serverului să acceseze
`http://169.254.169.254/` (metadatele cloud) sau un panou intern, iar
răspunsul ajungea la un URL public. În plus, alegând `menu_item_id`, putea
înlocui clipul din meniul altui restaurant.

**Reparat:** URL-ul de callback dat lui fal.ai e semnat cu
`FAL_WEBHOOK_SECRET`, comparat cu `timingSafeEqual` peste hash-uri SHA-256;
fără secret configurat endpointul refuză tot (fail closed). URL-ul activului
trebuie `https` și pe un domeniu fal (`.fal.media` / `.fal.run`, verificat pe
sufix exact, nu cu `includes()`), se descarcă cu `redirect: "error"`, timeout
60s și plafon de 100 MB. Tranzițiile de stare sunt condiționale, deci o
reluare a webhook-ului nu re-execută munca, și apartenența preparatului la
restaurantul jobului se verifică înainte de scriere.

### 5. Upload-urile de poze nu funcționau deloc în producție

Codul accepta fișiere de 5 MB, dar limita implicită a unui Server Action e
1 MB. Fiecare upload de poză, în ambele aplicații, ar fi picat la prima
încercare a unui client real.

**Reparat parțial — vezi „Rămas de făcut".** `bodySizeLimit` e acum `4mb`, pus
la plafonul real al platformei: Vercel refuză orice payload de funcție peste
4,5 MB, deci o valoare mai mare nu ar avea efect.

### 6. XSS stocat prin JSON-LD (director)

Pagina publică de firmă injecta datele structurate cu
`JSON.stringify`, care nu escapează `<`, `>` sau `/`. O denumire de firmă care
conține `</script><script>…` ieșea din element și executa cod pe o pagină
publică. Conținutul listărilor e trimis de utilizatori.

**Reparat:** serializare prin `jsonLdString()`, care transformă `<`, `>`, `&`,
U+2028 și U+2029 în escape-uri `\uXXXX`. Aceeași protecție a fost aplicată și
în componenta de marketing a aplicației principale, deși acolo datele sunt
constante.

---

## Importante — reparate

| # | Problemă | Reparație |
| --- | --- | --- |
| 7 | Blocarea SSRF din auditul SEO verifica doar *textul* hostname-ului: treceau `127.0.0.1.nip.io`, `metadata.google.internal`, `[::ffff:127.0.0.1]`, `2130706433`, intervalele `100.64/10` și `192.0.0.192`, iar `redirect: "follow"` nu revalida ținta | helper comun care rezolvă DNS-ul și respinge orice adresă privată/loopback/link-local/CGNAT, urmărește redirect-urile manual (max 3, fiecare revalidat) și **revalidează adresa la momentul conectării** — asta închide și DNS rebinding |
| 8 | Scriere nerestricționată în bucket-urile publice: politicile cereau doar `auth.role() = 'authenticated'`, fără folder, dimensiune sau tip | fiecare politică cere acum folderul propriu (sau un restaurant deținut), plus `file_size_limit` și `allowed_mime_types` pe bucket |
| 9 | Oricine putea lista conținutul bucket-urilor prin Storage API | politicile de SELECT prea largi au fost eliminate (bucket-urile publice servesc obiectele individuale fără RLS) |
| 10 | `increment_listing_view` era executabilă de `anon` → statistici umflate, adică exact argumentul de vânzare al planului „Promovat" | execuție revocată de la `public`/`anon`/`authenticated`, acordată doar lui `service_role` — **verificat pe PostgreSQL** |
| 11 | Open redirect în ambele aplicații: `next.startsWith("/")` accepta `//evil.com` | validare pe listă de prefixe interne, cu respingerea `//` și `/\` |
| 12 | Asistentul AI din director nu avea nicio plafonare → oricine putea urca factura Anthropic sau folosi endpointul ca proxy LLM gratuit | plafonare în baza de date (migrația `0010`), 6/minut și 60/zi per IP plus 3000/zi global; cheia e un HMAC al IP-ului, niciodată IP-ul brut (GDPR) |
| 13 | Cotele se verificau cu SELECT-apoi-INSERT, fără atomicitate → N cereri paralele treceau toate pe lângă aceeași cotă | rezervare atomică: rândul se inserează întâi, apoi se numără incluzându-l; la depășire rezervarea se șterge |
| 14 | Cota de video se număra diferit pe cele două căi (tabele și ferestre de lună diferite), deci alternând între ele se depășea planul | un singur `videosUsedThisMonth()` folosit de ambele căi |
| 15 | Trial-uri repetabile: anulezi și re-abonezi la infinit cu 14 zile gratuite fiecare | `trial_period_days` doar dacă niciun abonament al clientului nu a avut vreodată trial |
| 16 | Schimbarea de plan deschidea un Checkout nou → două abonamente active, dublă facturare; iar anularea primului retrograda un client care plătea | schimbarea trece prin `subscriptions.update` cu prorație; retrogradarea verifică întâi dacă mai există alt abonament activ |
| 17 | Webhook-ul Stripe înghițea erorile de bază de date și răspundea 200, deci Stripe nu reîncerca și plata se pierdea | fiecare scriere e verificată; eroare de bază de date → 5xx, ca Stripe să reîncerce |
| 18 | Evenimente Stripe în ordine greșită puteau suprascrie starea nouă cu una veche | `updated_at` ștampilat cu ora evenimentului + UPDATE condiționat |
| 19 | Raportul SEO unic se genera la *randarea* paginii (GET), deci două tab-uri = două rapoarte plătite o dată; un crawler îl declanșa singur | generare mutată în webhook, cu claim prin compare-and-swap: doar un apelant câștigă |
| 20 | Secretul cron-ului se accepta în query string (ajunge în loguri și Referer) și se compara cu `===` | doar `Authorization: Bearer`, comparat cu `timingSafeEqual` |
| 21 | Extensia și content-type-ul fișierelor urcate veneau de la client, deci un HTML/SVG putea fi stocat ca `.jpg` într-un bucket public | tipul real se citește din primii octeți; extensia și content-type-ul derivă din el |
| 22 | URL-urile `website`/`maps_url` ale listărilor se randau ca `href` fără validare de schemă (`javascript:`, `data:`) | validare la scriere **și** la randare (rândurile existente pot fi deja compromise), plus `rel="nofollow noopener noreferrer"` |
| 23 | Prompt injection în asistentul AI, iar `keywords` din răspunsul modelului ajungeau nevalidate într-un filtru PostgREST | text neîncrezut în secțiuni delimitate marcate explicit ca date; fiecare valoare din răspuns validată contra setului real din baza de date |
| 24 | Interogări publice fără `limit` → un oraș mare pica în timeout | paginare cu `range()`, 24/pagină |
| 25 | Fără antete de securitate | CSP, HSTS, `nosniff`, `X-Frame-Options`, `Referrer-Policy`, `Permissions-Policy` |
| 26 | `remotePatterns` accepta `*.supabase.co`, deci orice proiect Supabase al oricui putea consuma cota noastră de optimizare a imaginilor | gazda se derivă din proiectul configurat |
| 27 | `.env.example` conținea o adresă de email personală reală, urmărită în git | înlocuită cu una generică |

---

## Puncte din audit care s-au dovedit greșite

Le notez pentru că e la fel de important ce **nu** trebuia reparat:

- **Descrierile firmelor nu ajungeau în promptul asistentului.** Promptul
  conține doar cererea utilizatorului și catalogul de orașe/categorii/etichete,
  scris exclusiv de admini. Riscul de prompt injection prin conținut de
  listare, semnalat de audit, nu exista în această aplicație.
- **Nu există câmpuri de social media** în fluxul de revendicare, deci nu era
  nimic de validat acolo.
- **`escapeXml` din generatorul de afișe era deja corect** pentru nodurile de
  text. Gaura reală era doar data URI-ul pozei, nevalidat.
- **Nicio nepotrivire între schemă și cod.** Nu lipsea niciun tabel, nicio
  coloană, niciun RPC — tot decalajul era în politicile RLS.
- **Sitemap-ul nu avea XSS:** Next serializează el XML-ul și intrările conțin
  doar slug-uri generate de noi.

---

## Rămas de făcut

1. **Upload direct în Storage (blocant real pentru lansare).** Plafonul de
   4,5 MB al platformei se aplică pe *toată* cererea. Fluxul de video din
   Studio acceptă 3 poze; trei poze de telefon depășesc plafonul chiar
   validate individual. Soluția corectă e upload din browser direct în
   Supabase Storage prin URL semnat, iar Server Action-ul să primească doar
   căile. Până atunci, utilizatorii cu poze mari vor primi eroare.
2. **CSP pe bază de nonce.** `script-src` are încă `'unsafe-inline'` și
   `'unsafe-eval'`, pentru că Next injectează scripturi inline fără nonce.
   Întărirea se face în `src/proxy.ts`; am lăsat-o separat ca să poată fi
   testată fără să rupă paginile. Restul directivelor oferă deja protecție
   reală (`form-action`, `base-uri`, `object-src`, `frame-ancestors`).
3. **Semnătura nativă fal.ai.** Folosim un secret partajat pe URL-ul de
   callback. fal semnează webhook-urile și cu ED25519 (verificare prin JWKS) —
   mai robust, dar secretul partajat închide deja gaura.
4. **SVG-urile afișelor** sunt servite dintr-un bucket public. Validăm
   conținutul, dar un bucket separat sau `Content-Disposition` ar fi mai curat.
5. **Două checkout-uri deschise simultan** pot încă produce două abonamente,
   dacă niciunul nu s-a finalizat când se deschide al doilea. Fereastra e
   îngustă și verificarea în Stripe o închide după primul.
6. **Plăți asincrone** (`checkout.session.async_payment_succeeded`) nu sunt
   tratate pentru raportul SEO unic. Cardurile funcționează normal.
7. **`x-forwarded-for`** poate fi falsificat dacă directorul ajunge pe un host
   fără proxy care îl rescrie. Plafonul global zilnic mărginește oricum costul.

---

## Cum a fost verificat

- **Migrații:** `0001`–`0010` rulate în ordine, de două ori la rând, pe un
  PostgreSQL 16 local cu schemele `auth`/`storage` simulate. Ambele treceri
  fără erori — deci sunt idempotente și `supabase db push` e sigur pe baza
  aplicată manual.
- **Efectul politicilor:** interogat `information_schema` după rulare —
  `authenticated` are UPDATE doar pe coloanele permise, iar
  `increment_listing_view` e executabilă doar de `service_role`.
- **Plafonarea cererilor:** `check_rate_limit('k', 60, 3)` apelată de 5 ori
  întoarce `t,t,t,f,f`; argumentele invalide întorc `f`.
- **Antete și redirect-uri:** verificate prin `curl` pe build-ul de producție.
- **CSP:** cele 9 pagini publice încărcate în Chromium — zero violări CSP,
  zero erori JS, un singur `h1` pe pagină, titluri distincte, fără scroll
  orizontal la 390px.
- **Build:** ambele aplicații trec typecheck, lint și build **fără nicio
  variabilă de mediu** (regresia care a picat CI-ul de două ori).
- **Rezolvarea adreselor:** respingerea celor ~15 forme de adresă internă a
  fost rulată efectiv; cazul `nip.io` depinde de DNS și nu a putut fi probat
  în sandbox.
