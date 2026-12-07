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

**Reparat complet.** Plafonul nu putea fi ridicat — Vercel refuză orice
payload de funcție peste 4,5 MB, *pe toată cererea*, iar fluxul de video din
Studio acceptă trei poze. Trei poze de telefon depășesc plafonul chiar
validate individual, deci limita trebuia ocolită, nu mărită.

Acum browserul urcă direct în Supabase Storage, iar Server Action-ul primește
doar căi (șiruri scurte):

1. **Serverul emite un bilet.** `requestUploadTicket(purpose, mime)` verifică
   sesiunea și proprietatea (pentru pozele de meniu: restaurantul trebuie să
   fie al utilizatorului), apoi generează calea el însuși —
   `<folder>/<uuid>.<ext>`, cu folderul luat din sesiune și extensia din lista
   permisă. Clientul primește doar `path` și `token`. **Clientul nu poate
   alege calea** — asta e proprietatea de securitate centrală a schemei.
2. **Browserul urcă** cu `uploadToSignedUrl`; tokenul semnat e legat de acea
   cale, deci nu poate scrie altundeva.
3. **Serverul verifică ce a ajuns acolo.** Calea primită de la client trebuie
   să aibă exact forma emisă pentru folderul lui (altfel refuz, fără
   ștergere — nu știm al cui e obiectul). Apoi dimensiunea reală din
   metadatele Storage, apoi tipul real din primii octeți (`sniffImageMime`),
   care trebuie să coincidă și cu extensia din cale și cu `Content-Type`-ul
   stocat. La orice nepotrivire, obiectul se șterge.
4. **Orfanii se curăță** pe fiecare cale de refuz (cotă depășită, validare
   picată, generare eșuată), ca bucket-urile să nu se umple cu fișiere
   abandonate.

`Content-Type`-ul stocat e declarat de browser, deci nu e de încredere — un
JPEG servit ca `text/html` de pe o origine publică ar fi XSS. Bucket-urile au
`allowed_mime_types` (migrația `0009`), dar verificăm și în cod, ca să nu
depindem doar de configurația bucket-ului. Verificarea e tolerantă la lipsa
câmpului: `content_type` e opțional în răspunsul Storage, iar o dependență
dură de el ar bloca orice încărcare dacă API-ul nu îl întoarce.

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

Din cele șapte puncte lăsate deschise la prima rundă, șase sunt închise
(upload direct, CSP pe nonce, bucket privat pentru afișe, checkout-uri
duplicate, plăți asincrone, `x-forwarded-for`). A rămas unul:

**Semnătura nativă ED25519 a fal.ai.** Folosim un secret partajat, trimis ca
parametru în URL-ul de callback și comparat cu `timingSafeEqual`. Funcționează
și e fail-closed, dar secretul circulă într-un URL — poate ajunge în logurile
fal, în rapoarte de eroare și la orice intermediar — și dovedește doar că
apelantul a văzut acel URL o dată.

fal semnează webhook-urile corect, cu ED25519 și chei publice publicate ca
JWKS. **Nu am implementat verificarea**, pentru că gazdele `fal.ai`,
`docs.fal.ai` și `rest.fal.ai` sunt blocate de proxy-ul acestui mediu, deci
schema reală (numele antetelor, forma exactă a mesajului semnat, gazda JWKS)
nu a putut fi citită din documentația fal. Sursele terțe se contrazic pe gazda
JWKS. O verificare de semnătură construită pe o ghiceală e **mai rea** decât
secretul partajat, pentru că arată ca o protecție fără să fie una — așa că am
lăsat-o deschisă în mod deliberat.

Ca să o închidem e nevoie de acces la documentația fal (sau de secțiunea
respectivă lipită aici). Implementarea e apoi mică: verificare cu `node:crypto`,
JWKS cache-uit, fereastră de prospețime pe timestamp, și secretul partajat
păstrat ca al doilea factor.

### Riscuri reziduale acceptate

- **Decalajul listă-apoi-creează** la checkout e îngustat de cheia de
  idempotență, nu închis complet; plasa de siguranță reală e regula din
  webhook (păstrează cel mai vechi abonament, rambursează și anulează restul).
- **CSP pe paginile statice** păstrează `'unsafe-inline'` pe `script-src`.
  Vezi explicația în „Cum a fost verificat" — acolo nu există sesiune, deci
  nu există ce să fure un XSS.
- **Fallback-ul de IP în director:** dacă gazda nu pune niciun antet de
  încredere și nimic nu adaugă la `x-forwarded-for`, toți clienții intră în
  aceeași găleată. Eșuează închis prin plafoanele per-IP și global, dar e
  grosier.
- **Afișele SVG** sunt acum într-un bucket privat, servite prin URL semnat cu
  expirare scurtă.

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
- **CSP pe nonce:** nonce-ul se pune doar pe rutele dinamice. Paginile de
  marketing sunt prerandate static, deci HTML-ul lor e generat la build și
  tag-urile `<script>` nu pot purta un nonce per cerere — un CSP cu nonce le-ar
  bloca exact scripturile proprii, sau ar impune renunțarea la prerandare. Pe
  rutele dinamice (`/app/*`, `/login`, `/register`, `/seo*`, `/m/*`) folosim
  nonce + `'strict-dynamic'`, adică `'self'` e ignorat și un `<script>` injectat
  prin XSS nu rulează, pentru că nu poate ghici nonce-ul. Verificat pe build-ul
  de producție: `/login` primește `script-src 'self' 'nonce-…' 'strict-dynamic'`
  și 18 tag-uri `<script>` purtând nonce-ul (deci Next îl injectează), `/` primește
  varianta cu `'unsafe-inline'`, iar `/m/*` primește `frame-ancestors *`. În
  Chromium: zero violări și zero erori JS pe 9 pagini, plus navigare
  client-side **între cele două politici** (static → dinamic și invers) și
  completarea unui formular pe pagina cu nonce — toate fără violări.
- **Verificarea uploadului:** nu a putut fi probată cu un upload real (nu
  avem credențiale Supabase live). Logica de validare a căilor și tipurile
  trec typecheck și lint; validarea pe octeți reutilizează `sniffImageMime`,
  care a fost testat separat.
