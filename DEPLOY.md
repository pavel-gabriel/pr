# Go-live pe ftfconsulting.ro

Ghid de punere în producție. Partea automatizată rulează singură la fiecare
merge pe `main`; partea manuală (DNS, dashboard-uri) se face o singură dată.

---

## 1. Ce se automatizează și ce nu

| Pas | Cine îl face | Unde |
| --- | --- | --- |
| Verificare migrații (nume, SQL distructiv, modificări retroactive) | automat | `.github/workflows/deploy.yml`, job `guard` |
| Aplicare migrații în Supabase | automat la merge pe `main` | job `migrate` |
| Build + deploy platformă și director | automat, după migrații | job `deploy` |
| Typecheck, lint, build pe fiecare PR | automat | `.github/workflows/ci.yml` |
| Build fără nicio variabilă de mediu | automat | `ci.yml`, job `build-fara-env` |
| DNS, domenii, secrete, Stripe, Supabase Auth | **manual, o dată** | secțiunile 3–6 |

**Ordinea e garantată:** migrațiile se aplică *înainte* de deploy-ul codului
(`needs: migrate`), iar `concurrency` împiedică două deploy-uri simultane să
aplice migrații în ordine greșită.

### De ce nu mai e nevoie de `migration repair`

Migrațiile `0001`–`0010` au fost rescrise ca să fie **idempotente** (toate
`create` au `if not exists`, fiecare politică are un `drop policy if exists`
înainte, seed-urile au `on conflict do nothing`). Verificat rulându-le de
două ori la rând pe un PostgreSQL curat: a doua trecere nu produce erori.

Asta rezolvă problema reală a bazei actuale: `0001`–`0008` au fost aplicate
**manual** din SQL Editor, deci tabelul `supabase_migrations.schema_migrations`
e gol. Un `supabase db push` ar fi reluat `0001` și ar fi picat pe „relation
already exists". Acum trece fără intervenție.

---

## 2. Arhitectura de hosting — decizia

Situația curentă: `ftfconsulting.ro` e servit de **GitHub Pages** din site-ul
static (acum în `live-website/`), iar aplicațiile sunt pe Vercel.

**Recomandare: se renunță la GitHub Pages.** Motive concrete:

1. Pages servește **doar fișiere statice**. Platforma are Server Actions,
   webhook-uri Stripe și fal.ai, cron și randare pe server — nimic din asta
   nu poate rula pe Pages.
2. Pages nu poate servi un subdirector (`live-website/`) ca rădăcină de site
   din setările de branch. Ar trebui un workflow care copiază în `gh-pages`,
   adică încă o piesă de întreținut.
3. Site-ul de prezentare **a fost portat în Next** (secțiunea 7), deci nu mai
   există conținut care să aibă nevoie de Pages.
4. Un singur host înseamnă un singur set de redirect-uri, antete de securitate
   și certificate.

### Starea finală

| Adresă | Ce servește | Proiect Vercel |
| --- | --- | --- |
| `ftfconsulting.ro` + `www` | platforma + site-ul de prezentare | `pr` (rădăcina repo) |
| `director.ftfconsulting.ro` *(sau domeniu propriu)* | directorul local | `pr-dir` (Root Directory `director`) |

Directorul a fost gândit de la început ca produs separat; un subdomeniu e cea
mai ieftină variantă acum, iar mutarea pe domeniu propriu mai târziu e doar o
schimbare de DNS plus `NEXT_PUBLIC_SITE_URL`.

### Dacă vrei tranziție în doi pași

Varianta cu risc zero pentru poziționarea actuală în Google:

1. **Ziua 1:** Pages rămâne pe apex, aplicațiile stau pe `app.ftfconsulting.ro`
   și `director.ftfconsulting.ro`. Nimic nu se strică, dar ai conținut dublu
   (site vechi pe apex, site nou în Next) — ține-l scurt, maxim câteva zile.
2. **Ziua N:** mută apexul pe Vercel (secțiunea 3) și dezactivează Pages.
   Redirect-urile 308 din `next.config.ts` preiau vechile adrese `.html`.

Dacă nu ai nevoie de perioada de probă, mergi direct la starea finală — e mai
simplu și evită conținutul duplicat.

---

## 3. DNS (la registrar)

Întâi adaugi domeniul în Vercel (Project → Settings → Domains), apoi pui
înregistrările **exact cum le afișează panoul Vercel** — valorile de mai jos
sunt cele curente, dar panoul rămâne sursa de adevăr.

| Tip | Nume | Valoare |
| --- | --- | --- |
| `A` | `@` | `76.76.21.21` |
| `CNAME` | `www` | `cname.vercel-dns.com` |
| `CNAME` | `director` | `cname.vercel-dns.com` |

Apexul nu poate fi `CNAME` (restricție DNS), de aceea `A`.

**Înainte de comutare:** scade TTL-ul la 300s cu ~24h în avans, ca o eventuală
revenire să fie rapidă. Șterge înregistrările vechi către GitHub Pages
(`185.199.108–111.153`) abia după ce Vercel a emis certificatul.

În repo mai există `live-website/CNAME`? Nu — nu e niciun fișier `CNAME`
urmărit, deci Pages a fost configurat din interfață. Dezactivarea se face din
Settings → Pages → Source → None.

---

## 4. Secrete în GitHub

Settings → Secrets and variables → Actions. Recomandat în environment-ul
**`production`**, ca să poți cere aprobare manuală înainte de migrații.

| Secret | De unde | Fără el |
| --- | --- | --- |
| `SUPABASE_ACCESS_TOKEN` | Supabase → Account → Access Tokens | migrațiile nu se aplică |
| `SUPABASE_DB_PASSWORD` | parola bazei din Project Settings → Database | migrațiile nu se aplică |
| `SUPABASE_PROJECT_REF` | ref-ul proiectului (din URL-ul dashboard-ului) | migrațiile nu se aplică |
| `VERCEL_TOKEN` | Vercel → Account Settings → Tokens | deploy-ul rămâne pe integrarea Git |
| `VERCEL_ORG_ID` | `.vercel/project.json` după `vercel link` | idem |
| `VERCEL_PROJECT_ID_PLATFORM` | idem, pentru proiectul `pr` | idem |
| `VERCEL_PROJECT_ID_DIRECTOR` | idem, pentru proiectul `pr-dir` | idem |

Workflow-ul **nu cade** dacă lipsesc: scrie un `::warning::` și sare peste
etapa respectivă. Poți adăuga secretele pe rând.

> **Important:** când activezi deploy-ul din Actions, oprește auto-deploy-ul
> de producție din integrarea Git a Vercel (Project → Settings → Git →
> Ignored Build Step, sau dezactivează Production Branch). Altfel Vercel
> deployează în paralel cu Actions, iar codul nou poate ajunge în producție
> *înainte* de migrații — exact ordinea pe care pipeline-ul o evită.

---

## 5. Supabase

1. **Migrații:** prima rulare o faci cu `workflow_dispatch` →
   `Deploy` → bifează „Aplică doar migrațiile". Verifică în log pasul
   `db push --dry-run` înainte să aplici.
2. **Auth → URL Configuration:**
   - Site URL: `https://ftfconsulting.ro`
   - Redirect URLs: `https://ftfconsulting.ro/auth/callback`,
     `https://director.ftfconsulting.ro/auth/callback` și variantele `www`
   - Fără ele, confirmarea pe email trimite utilizatorii pe `localhost`.
3. **Verifică efectul migrației `0009`** (SQL Editor):
   ```sql
   -- authenticated trebuie să poată scrie DOAR coloanele listate
   select table_name, column_name from information_schema.column_privileges
   where grantee = 'authenticated' and privilege_type = 'UPDATE'
     and table_name in ('profiles', 'restaurants') order by 1, 2;
   ```
   Rezultat corect: `profiles.full_name` și, pe `restaurants`, doar
   `address, brand_color, description, is_published, logo_url, name, phone`.
   **`plan` nu are voie să apară** — dacă apare, oricine își ia plan Pro gratis.

---

## 6. Stripe

1. **Webhook-uri — separat pe fiecare proprietate:**
   - `https://ftfconsulting.ro/api/stripe/webhook`
   - `https://director.ftfconsulting.ro/api/stripe/webhook`

   Evenimente: `customer.subscription.created`, `.updated`, `.deleted`,
   `checkout.session.completed`, `checkout.session.async_payment_succeeded`
   și `checkout.session.async_payment_failed`. Ultimele două sunt
   **obligatorii**: metodele de plată care se decontează ulterior (debit
   bancar, unele portofele) finalizează sesiunea neplătită și confirmă abia
   prin ele — fără ele, un client care plătește astfel e debitat și nu
   primește raportul. Fiecare endpoint are propriul
   `STRIPE_WEBHOOK_SECRET` — nu le amesteca.
2. **Price ID-uri:** `STRIPE_PRICE_START` și `STRIPE_PRICE_PRO` trebuie să fie
   prețuri *recurente*, pe aceeași monedă și același interval.
   `STRIPE_PRICE_SETUP` e preț *unic*. Planul se citește acum din prețul real
   al abonamentului, nu din metadata, deci un upgrade/downgrade nu mai lasă
   planul blocat pe valoarea veche.
3. **Customer Portal:** anularea poate rămâne activă. Schimbarea de plan din
   portal funcționează, dar e mai curat să o lași dezactivată, ca toate
   schimbările de plan să treacă prin aplicație.
4. Treci pe chei **live** abia la final, și verifică un abonament de test
   end-to-end înainte.

---

## 7. Site-ul de prezentare

Vechiul site (`live-website/`, Bootstrap 4 + jQuery 3.4.1 din 2019) **nu a fost
mutat ca atare** — a fost rescris în Next, păstrând textele. Motivul e că ar fi
picat propriul nostru audit SEO:

- titlu identic pe toate cele 8 pagini
- `meta description` goale
- zero `<h1>` pe 7 din 8 pagini, patru pe `index`
- fără `lang`, canonical, Open Graph, JSON-LD, `robots.txt`, `sitemap.xml`, favicon sau 404
- 6,9 MB de imagini neoptimizate, cu duplicate identice la nivel de octet
- `na.html`, o pagină-șablon rămasă din template

Paginile noi: `/`, `/servicii`, `/servicii/seo`, `/servicii/social-media`,
`/servicii/marketing-digital`, `/despre`, `/contact`, plus `sitemap.xml` și
`robots.txt` generate dinamic. Fiecare are un singur `h1`, titlu și descriere
proprii, canonical și Open Graph. Verificat în Chromium: 200 pe toate, zero
erori JS, zero violări CSP, fără scroll orizontal la 390px.

Adresele vechi redirecționează permanent (`next.config.ts`):
`/servicii.html` → `/servicii`, `/seo.html` → `/servicii/seo`,
`/smm.html` → `/servicii/social-media`, `/dmp.html` → `/servicii/marketing-digital`,
`/despre.html` → `/despre`, `/contact.html` → `/contact`, `/index.html` → `/`.

**După go-live:** `live-website/` poate fi șters. Îl ținem acum doar ca
referință de conținut; e exclus din lint și din build.

---

## 8. Ordinea recomandată

1. Merge PR-ul → CI verde.
2. Adaugi secretele Supabase (secțiunea 4).
3. Rulezi `Deploy` manual cu „doar migrațiile" și verifici `dry-run`.
4. Verifici în SQL Editor interogarea din secțiunea 5.3.
5. Configurezi variabilele de mediu în ambele proiecte Vercel
   (`.env.example` și `director/.env.example` sunt lista completă).
   Nou și obligatoriu: **`FAL_WEBHOOK_SECRET`** și **`RATE_LIMIT_SALT`**.
   Fără `FAL_WEBHOOK_SECRET`, webhook-ul video refuză tot (401) și clipurile
   se finalizează doar prin polling.
6. Adaugi domeniile în Vercel, apoi DNS-ul (secțiunea 3).
7. Supabase Auth redirect URLs, webhook-uri Stripe.
8. Dezactivezi GitHub Pages.
9. Adaugi secretele Vercel și oprești auto-deploy-ul Git — de aici totul e
   automat la merge.
10. Submit `sitemap.xml` în Google Search Console pentru ambele proprietăți.

---

## 9. Verificări după go-live

```bash
# Antete de securitate
curl -sI https://ftfconsulting.ro | grep -iE 'content-security|strict-transport|x-frame'

# Redirect-urile vechi
curl -s -o /dev/null -w '%{http_code} %{redirect_url}\n' https://ftfconsulting.ro/seo.html

# Escaladarea la admin trebuie să fie REFUZATĂ (401/403, nu 200)
curl -s -o /dev/null -w '%{http_code}\n' -X PATCH \
  "$SUPABASE_URL/rest/v1/profiles?id=eq.$USER_ID" \
  -H "apikey: $ANON_KEY" -H "Authorization: Bearer $USER_JWT" \
  -H 'Content-Type: application/json' --data '{"is_admin":true}'
```

Ultima comandă e cea importantă: înainte de migrația `0009` întorcea `200` și
orice utilizator logat devenea admin.

---

## 10. Uploadul pozelor — de ce nu mai trece prin server

Vercel limitează payload-ul unei funcții serverless la 4,5 MB, **pe toată
cererea**. Fluxul de video din Studio acceptă trei poze, deci limita nu putea
fi mărită — trebuia ocolită.

Browserul urcă acum direct în Supabase Storage: serverul emite un bilet
(cale + token semnat), **alege el calea** din sesiune, iar Server Action-ul
primește doar șiruri scurte. După upload, serverul verifică dimensiunea reală
din metadate și tipul real din primii octeți, și șterge obiectul dacă nu
corespunde.

Ce înseamnă pentru configurare:
- Nimic de setat în plus. Folosește aceleași `NEXT_PUBLIC_SUPABASE_URL` /
  `ANON_KEY` (clientul din browser) și `SUPABASE_SERVICE_ROLE_KEY` (serverul,
  pentru bilete și verificare).
- **CSP-ul trebuie să permită gazda Supabase în `connect-src`** — se derivă
  automat din `NEXT_PUBLIC_SUPABASE_URL` în `src/proxy.ts`. Dacă schimbi
  proiectul Supabase, antetul se schimbă singur; dacă variabila lipsește la
  build, gazda nu intră în CSP și uploadul va fi blocat de browser.
- Limitele reale sunt pe bucket (`file_size_limit`, `allowed_mime_types`,
  migrațiile `0009` și `0011`), deci verifică-le dacă schimbi proiectul.
