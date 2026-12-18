# Încadrarea serviciilor pe codul CAEN 7311 — analiză și întrebări deschise

Document de lucru, pentru discuția cu contabilul și, unde e cazul, cu un avocat.
**Nu e consultanță juridică sau fiscală.**

---

## 0. Ce am putut și ce NU am putut verifica

Trebuie spus din capul locului, pentru că schimbă cât de mult te poți baza pe
ce urmează.

**Nu am putut citi niciun text oficial.** Toate sursele primare refuză
clienții automați, din propria lor protecție anti-bot, nu din cauza rețelei:

| Sursă | Ce s-a întâmplat |
| --- | --- |
| `onrc.ro` (nomenclatorul CAEN Rev. 3, PDF-ul din Monitorul Oficial 385) | WAF: „Request Rejected", răspuns de 246 de octeți |
| `eur-lex.europa.eu` (AI Act, Omnibus, DSA, GDPR) | provocare anti-bot AWS WAF: 202 cu zero octeți |
| `legislatie.just.ro` (Legea 31/1990, Codul fiscal) | reply gol |
| `anpc.ro`, `insse.ro`, `monitoruloficial.ro` | conexiune resetată / 403 |

Se putea trece de aceste filtre prezentându-ne drept browser. **Nu am făcut-o**
— ar fi însemnat ocolirea deliberată a unei protecții pe care site-urile au
pus-o intenționat.

Prin urmare:
- **Ce e solid aici**: descrierea exactă a serviciilor și a fluxurilor de bani
  din platformă. Asta o știu din construirea ei, nu din surse externe.
- **Ce e slab aici**: orice afirmație despre conținutul legii. Vine din
  rezumate de motor de căutare peste site-uri comerciale (firme de înființări,
  portaluri de contabilitate), **nu din textul oficial**. E marcat ca atare.

**Ca să pot da un răspuns pe surse**: descarcă din browser nomenclatorul CAEN
Rev. 3 cu notele explicative (`onrc.ro/documente/caen/`) și pune fișierul în
repo. Îl citesc local și refac analiza cu citate exacte.

---

## 1. Răspunsul scurt

**Da, pot apărea probleme — și nu la serviciile de agenție, ci la celelalte
două linii de business pe care le-am construit în aceeași firmă.**

Platforma nu e un singur business, sunt trei, cu substanță economică diferită:

| # | Linie | Substanța economică | 7311 o acoperă? |
| --- | --- | --- | --- |
| A | Creație publicitară: texte, afișe, clipuri, SEO, social media, servicii de agenție | produci și plasezi reclamă pentru client | **Da**, e chiar miezul codului |
| B | Meniul digital QR pe abonament lunar | **închiriezi un software** pe care clientul îl operează singur | **Probabil nu** |
| C | Directorul cu plan „Promovat" | **operezi un portal web propriu și vinzi poziționare în el** | **Discutabil** |

Diferența de fond la **B**: restaurantul nu cumpără o campanie, ci accesul la
un instrument pe care îl administrează el. Venitul e chirie de software, nu
onorariu de agenție. Asta e cea mai clară nepotrivire.

La **C**: nu prestezi pentru un client o plasare în media altcuiva — deții tu
media și vinzi loc în ea. În clasificări, asta cade de regulă mai degrabă la
reprezentare media sau la operare de portal web decât la agenție.

---

## 2. Serviciu cu serviciu

Încadrările de mai jos sunt **ipoteze de verificat**, nu concluzii.

| Serviciu | Cod probabil | Acoperit de 7311 | Observație |
| --- | --- | --- | --- |
| Texte AI pentru social media, calendar conținut, campanii, scripturi Reels, răspunsuri la recenzii | 7311 | **da** | creație publicitară clasică |
| Afișe generate (A4 print, pătrat, story) | 7311, posibil și design specializat | **da, cu rezervă** | sursele dau ca excludere **tipărirea** materialelor; noi generăm fișierul, nu tipărim — deci rămâne la noi |
| Servicii de agenție facturate manual: SEO, social media, marketing digital | 7311 | **da** | |
| Audit SEO + monitorizare lunară | 7311 sau IT | **parțial** | ca instrument de atragere de clienți e publicitate; vândut ca raport tehnic recurent, seamănă cu serviciu IT |
| Clipuri video generate cu AI | 7311 sau producție video | **discutabil** | sursele dau ca excludere din 7311 **producția de mesaje comerciale pentru radio/TV/film**; clipurile noastre sunt pentru meniu și social media, nu pentru difuzare TV — de clarificat |
| **Meniu digital QR pe abonament (SaaS)** | **cod IT** | **probabil nu** | vezi mai jos |
| **Director local cu plan „Promovat"** | **portal web / reprezentare media** | **discutabil** | vezi mai jos |

### Atenție: în Rev. 3 codurile IT au alte numere

Asta e ușor de ratat. Din rezumatele de căutare, în CAEN Rev. 3 codurile IT
apar **renumerotate** față de Rev. 2:

| Activitate | Rev. 2 (vechi) | Rev. 3 (din căutări, **neverificat**) |
| --- | --- | --- |
| Software la comandă | 6201 | **6210** |
| Consultanță IT | 6202 | **6220** |
| Alte servicii IT | 6209 | **6290** |
| Hosting, prelucrarea datelor | 6311 | **6310** |
| Portaluri web | 6312 | **6391** |

Dacă adaugi coduri, verifică numerele în nomenclatorul Rev. 3, nu în liste
vechi. Sursă (comercială): [bono.ro/coduri-caen/it-software](https://bono.ro/coduri-caen/it-software).

**Candidații pentru liniile B și C**, de confirmat pe textul oficial:
- **6210** — dacă SaaS-ul e tratat ca software realizat și pus la dispoziție
- **6310** — pentru partea de găzduire (noi găzduim aplicația și datele)
- **6391** — pentru director, ca portal web
- **7312** — pentru vânzarea de poziționare în media proprie

---

## 3. Termenul CAEN Rev. 3 — nu a trecut, dar e aproape

**Din rezumate de căutare, neverificat pe actul normativ:** termenul pentru
firmele înregistrate înainte de 1 ianuarie 2025 ar fi fost prelungit prin
**HG 788/2026** (Monitorul Oficial 835 din 1 octombrie 2026) până la
**1 aprilie 2027**. Presa a vehiculat și 25 martie 2027, dată care, după o
sursă, nu apare în textul hotărârii.

Surse (comerciale, nu oficiale):
[caen3.ro/actualizare-caen](https://caen3.ro/actualizare-caen) ·
[b2bin.ro](https://b2bin.ro/caen-rev3-termen-prelungit/) ·
[punctul.ro](https://punctul.ro/termenul-pentru-actualizarea-codurilor-caen-prelungit-pana-in-martie-2027/)

**De ce contează pentru noi:** oricum trebuie făcută o actualizare la ONRC
până atunci. Dacă tot se depune un dosar, **atunci e momentul să adaugi și
codurile noi** — într-o singură operațiune, în loc de două.

---

## 4. Ce NU ține de CAEN, dar apare din modul în care e construită platforma

Astea nu sunt speculații juridice — sunt fapte despre cod, pe care le știu
sigur, și care ridică întrebări.

### 4.1 Platforma nu restricționează clienții după țară
Înregistrarea e deschisă. Dacă se abonează o firmă sau o persoană fizică din
alt stat UE, intră în discuție TVA-ul din țara clientului, plafonul OSS și
dovada locului clientului. **Mitigare ieftină și imediată**: limităm
înregistrarea la clienți din România până se lămurește. Pot face schimbarea în
cod oricând — spune-mi.

### 4.2 Toți furnizorii de AI și infrastructură sunt din afara României
fal.ai și Anthropic (SUA), Supabase, Vercel, Resend, Stripe (Irlanda). Firmele
mici neplătitoare de TVA ratează frecvent obligația de **cod special de TVA** și
declarațiile aferente pentru servicii cumpărate din afara țării. E prima
întrebare de pus contabilului, pentru că facturile curg deja lunar.

### 4.3 Nivel gratuit și probă de 14 zile
Prima utilizare e gratuită per instrument, plus 14 zile de probă la abonament.
Tratamentul TVA al prestărilor gratuite nu l-am putut verifica.

### 4.4 Poziționarea plătită din director trebuie semnalată
Planul „Promovat" ridică o listare în rezultate contra cost. Regula europeană
(Directiva Omnibus) cere ca plasarea plătită în rezultate **să fie marcată
explicit** ca publicitate. **Nu am putut citi textul** ca să-ți spun formularea
exactă, dar e o cerință pe care o știu ca existentă și care se aplică direct
acestui plan. **În aplicație momentan nu există o astfel de etichetă.** E o
schimbare mică, pot să o fac.

### 4.5 Listăm firme fără ca ele să ceară, și afișăm ratinguri Google
Directorul poate conține firme care nu s-au înscris. Unde datele sunt ale unei
PFA sau ale unei persoane de contact, apare obligația de informare din GDPR
pentru date care nu vin de la persoana vizată. Separat: afișarea ratingurilor
Google ține de termenii Google.

### 4.6 Clienți persoane fizice sau PFA
Dacă platforma vinde și către persoane fizice, nu doar firme, se aplică dreptul
consumatorului: informare, retragere, reguli pentru reînnoirea automată. În
B2B pur, discuția e alta. De stabilit cui vindem, pentru că asta decide ce
trebuie afișat.

---

## 5. Întrebările de pus, în ordine

**Contabilului, de pus acum:**
1. Facturile de la fal.ai, Anthropic, Vercel, Supabase, Stripe, Resend: ce
   entitate le emite, cu sau fără TVA, din ce țară? Avem nevoie de cod special
   de TVA și ce declarații depunem?
2. Venitul din abonamentul SaaS și cel din planul „Promovat" pot fi facturate
   pe obiectul de activitate actual, sau trebuie coduri noi la ONRC?
3. Ce facem dacă se abonează un client din alt stat UE?
4. Proba gratuită și nivelul gratuit — tratament TVA?
5. Ne apropiem de vreun plafon (TVA, microîntreprindere)?

**La ONRC, odată cu actualizarea Rev. 3:**
6. Ce coduri adăugăm pentru SaaS, găzduire și portal web, cu numerele corecte
   din Rev. 3?

**Avocatului, înainte de lansarea directorului:**
7. Etichetarea poziționării plătite.
8. Listarea firmelor fără acordul lor și afișarea ratingurilor Google.
9. Dacă vindem și către persoane fizice: ce documente și ce bifări.
10. Transferul pozelor clienților către furnizori AI din SUA.

---

## 6. Ce pot face eu în cod, la cerere

- eticheta „Promovat / Sponsorizat" pe listările plătite, cu explicația
  criteriului de clasare
- restricționarea înregistrării la clienți din România, până la clarificarea
  TVA-ului transfrontalier
- colectarea și validarea codului de TVA la checkout, dacă rămânem deschiși
  internațional
- nota de informare GDPR pentru listările create fără cererea firmei
- separarea clară, în facturare, a celor trei linii de business, ca să fie ușor
  de alocat pe coduri CAEN diferite

Spune-mi care dintre ele le vrei.
