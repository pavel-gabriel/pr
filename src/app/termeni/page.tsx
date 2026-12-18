import Link from "next/link";
import { COMPANY, pageMetadata } from "@/lib/site";
import { PageShell } from "@/components/marketing/shell";

export const metadata = pageMetadata({
  title: "Termeni și condiții",
  description:
    "Condițiile în care folosești platforma FTF Consulting: abonamente, perioada de probă, reînnoire și anulare, retragere, limitele serviciilor cu AI.",
  path: "/termeni",
});

const H2 = "mb-2 mt-8 font-bold text-neutral-900";

export default function TermsPage() {
  return (
    <PageShell>
      <article className="prose mx-auto max-w-2xl px-4 py-12 text-sm leading-6 text-neutral-700">
        <h1 className="mb-2 text-2xl font-bold text-neutral-900">Termeni și condiții</h1>
        <p className="text-xs text-neutral-500">Ultima actualizare: 18 decembrie 2026</p>

        <h2 className={H2}>1. Cine suntem</h2>
        <p>
          Platforma ftfconsulting.ro este operată de {COMPANY.name} (CUI:{" "}
          {COMPANY.cui}; nr. de ordine în registrul comerțului: {COMPANY.regCom};
          sediul social: {COMPANY.address}). Ne poți scrie la{" "}
          <a href={`mailto:${COMPANY.email}`} className="text-emerald-700 underline">
            {COMPANY.email}
          </a>{" "}
          sau la telefon {COMPANY.phoneDisplay}. Prin crearea unui cont sau prin
          cumpărarea unui serviciu accepți acești termeni.
        </p>

        <h2 className={H2}>2. Ce vindem</h2>
        <ul className="list-disc pl-5">
          <li>
            <strong>Abonamente lunare pe planuri</strong> (Start și Pro) pentru
            meniul digital QR, clipuri video generate cu AI și texte și afișe de
            promovare generate cu AI. Fiecare plan are cote lunare de clipuri și
            de texte, afișate în pagina{" "}
            <Link href="/preturi" className="text-emerald-700 underline">Prețuri</Link>{" "}
            și în contul tău. La prima activare se poate percepe o taxă unică de
            configurare, afișată înainte de plată.
          </li>
          <li>
            <strong>Servicii la cerere</strong>, precum raportul unic de
            monitorizare SEO, plătit o singură dată pentru fiecare raport. Există
            și un abonament lunar de monitorizare SEO, cu raport automat în
            fiecare lună.
          </li>
          <li>
            <strong>Servicii de agenție</strong> (consultanță, SEO, social media,
            marketing digital), care se oferă și se facturează separat, pe baza
            unei oferte sau a unui contract convenit între noi.
          </li>
        </ul>
        <p className="mt-2">
          Auditul SEO gratuit este o analiză orientativă: prima analiză a unui
          site, pentru o adresă de email, este gratuită; o nouă analiză pentru
          același site se face prin raportul unic sau prin monitorizare.
        </p>

        <h2 className={H2}>3. Perioada de probă de 14 zile</h2>
        <p>
          La prima activare a unui abonament plătit al meniului digital poți primi
          o perioadă de probă de 14 zile, în care abonamentul nu se facturează.
          Proba se acordă o singură dată per client: dacă ai avut deja un abonament
          sau o perioadă de probă (inclusiv pe alt restaurant creat cu același
          cont sau același email), un abonament nou începe direct cu plată. Plata
          și metoda de plată sunt gestionate de Stripe.
        </p>

        <h2 className={H2}>4. Reînnoire automată și anulare</h2>
        <p>
          Abonamentele se <strong>reînnoiesc automat</strong> la fiecare lună, la
          prețul planului ales, până când le anulezi. Dacă nu anulezi înainte de
          încheierea perioadei de probă, primul preț lunar se facturează automat
          la sfârșitul ei.
        </p>
        <p className="mt-2">
          Abonamentul meniului digital îl poți anula singur, oricând, din contul
          tău: <em>Abonament → Gestionează plata</em> (portalul clientului,
          oferit de Stripe). Anularea produce efect la sfârșitul perioadei deja
          plătite: până atunci folosești planul în continuare, iar după aceea
          contul trece pe nivelul gratuit (descris mai jos).
        </p>
        <p className="mt-2">
          Abonamentul lunar de monitorizare SEO se anulează printr-un mesaj la{" "}
          {COMPANY.email}. Schimbarea planului (Start ↔ Pro) se face din cont și
          se calculează proporțional cu perioada rămasă.
        </p>
        <p className="mt-2">
          Dacă o plată eșuează, abonamentul poate fi suspendat sau trecut pe
          nivelul gratuit până la actualizarea metodei de plată.
        </p>

        <h2 className={H2}>5. Nivelul gratuit</h2>
        <p>
          Un cont fără abonament plătit are acces limitat la Studio:
        </p>
        <ul className="list-disc pl-5">
          <li>
            <strong>Texte (postări, răspunsuri la recenzii, calendar, adaptare
            multi-canal, scripturi Reels, campanii sezoniere, texte pentru
            afișe):</strong> prima generare din fiecare instrument este gratuită,
            o singură dată pentru contul tău. Pentru a doua generare din același
            instrument este necesar un plan plătit.
          </li>
          <li>
            <strong>Clipuri video:</strong> contul fără abonament are o cotă mică
            de clipuri de probă, afișată în aplicație.
          </li>
        </ul>
        <p className="mt-2">
          Cu un plan plătit se aplică cotele lunare ale planului. Cotele se
          calculează pe lună calendaristică, iar o generare eșuată nu consumă din
          cotă.
        </p>

        <h2 className={H2}>6. Dreptul de retragere</h2>
        <p>
          Platforma se adresează în principal <strong>profesioniștilor</strong>{" "}
          (firme, persoane fizice autorizate, restaurante și alte afaceri). Pentru
          clienții care cumpără în scop profesional, dreptul de retragere din
          contractele la distanță, prevăzut de lege pentru consumatori, nu se
          aplică.
        </p>
        <p className="mt-2">
          Dacă cumperi ca <strong>consumator</strong> (în afara activității tale
          profesionale), ai dreptul legal de a te retrage din contract în 14 zile,
          fără a justifica decizia, în condițiile legii. Pentru servicii digitale
          care încep înainte de expirarea acestui termen, executarea începe doar
          cu <strong>acordul tău expres</strong>, iar legea poate limita sau exclude
          retragerea pentru partea de serviciu deja furnizată sau pentru conținutul
          digital livrat cu acest acord. Poți cere retragerea printr-un mesaj la{" "}
          {COMPANY.email}.
        </p>

        <h2 className={H2}>7. Serviciile cu inteligență artificială</h2>
        <ul className="list-disc pl-5">
          <li>
            Clipurile, textele și afișele din Studio sunt <strong>generate
            automat</strong>. Rezultatul poate conține greșeli, imprecizii sau
            formulări nepotrivite și poate diferi de la o generare la alta.
          </li>
          <li>
            Ești obligat să <strong>verifici rezultatul înainte de publicare</strong>{" "}
            (prețuri, alergeni, date de contact, afirmații despre produse).
          </li>
          <li>
            Nu garantăm acuratețea, caracterul complet sau potrivirea
            rezultatelor pentru un anumit scop.
          </li>
          <li>
            Răspunzi de conținutul pe care îl publici sau îl distribui, inclusiv
            față de terți și de autorități.
          </li>
          <li>
            Prin încărcarea unei poze confirmi că <strong>ai drepturile
            necesare</strong> asupra ei (autor sau licență) și că nu încalcă
            drepturile altor persoane, inclusiv dreptul la imagine. Pozele
            încărcate sunt trimise furnizorilor noștri de AI, conform{" "}
            <Link href="/confidentialitate" className="text-emerald-700 underline">
              politicii de confidențialitate
            </Link>
            .
          </li>
          <li>
            Dacă legea sau platformele unde publici cer să indici că materialul
            este generat cu AI, este responsabilitatea ta să o faci.
          </li>
        </ul>

        <h2 className={H2}>8. Contul și utilizarea corectă</h2>
        <p>
          Ești responsabil de securitatea contului tău și de datele introduse.
          Nu folosi platforma pentru conținut ilegal, înșelător sau care
          încalcă drepturile altora. Putem suspenda un cont care încalcă acești
          termeni sau care abuzează de serviciu.
        </p>

        <h2 className={H2}>9. Reclamații și soluționarea disputelor</h2>
        <p>
          Scrie-ne mai întâi la {COMPANY.email}; revenim cu un răspuns cât mai repede.
          Ca consumator te poți adresa și{" "}
          <a href="https://anpc.ro" target="_blank" rel="noopener noreferrer" className="text-emerald-700 underline">
            ANPC
          </a>{" "}
          sau poți apela la soluționarea alternativă a litigiilor (
          <a href="https://anpc.ro/ce-este-sal/" target="_blank" rel="noopener noreferrer" className="text-emerald-700 underline">
            SAL
          </a>
          ).
        </p>

        <h2 className={H2}>10. Legea aplicabilă</h2>
        <p>
          Acești termeni sunt guvernați de legea română. Litigiile se soluționează
          amiabil, iar în caz contrar de instanțele române competente.
        </p>

        <h2 className={H2}>11. Modificarea termenilor</h2>
        <p>
          Putem modifica acești termeni sau planurile și prețurile. Versiunea
          curentă este cea de pe această pagină, cu data ultimei actualizări. Pentru
          abonamentele active, modificările de preț se aplică de la următoarea
          reînnoire, iar dacă nu ești de acord poți anula înainte de reînnoire.
        </p>
      </article>
    </PageShell>
  );
}
