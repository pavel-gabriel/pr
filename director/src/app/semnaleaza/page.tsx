import Link from "next/link";
import type { Metadata } from "next";
import { LegalPage } from "@/components/legal";
import { COMPANY, LEGAL_UPDATED } from "@/lib/company";
import { getListingBySlug } from "@/lib/queries";
import { SITE_NAME, siteUrl } from "@/lib/types";

export const metadata: Metadata = {
  title: "Semnalează o listare",
  description:
    "Anunță o listare greșită, abuzivă sau ilegală ori cere corectarea sau ștergerea datelor tale.",
};

const MOTIVE = {
  eroare: "Informații greșite sau învechite",
  abuz: "Conținut abuziv, înșelător sau care încalcă drepturi",
  ilegal: "Conținut ilegal",
  promovat: "Listare plătită care nu este marcată „Promovat”",
  date: "Date personale: corectare, ștergere sau opoziție",
} as const;
type Motiv = keyof typeof MOTIVE;

function isMotiv(value: string | undefined): value is Motiv {
  return value !== undefined && value in MOTIVE;
}

export default async function ReportPage({
  searchParams,
}: {
  searchParams: Promise<{ firma?: string; motiv?: string }>;
}) {
  const { firma, motiv: motivParam } = await searchParams;
  const motiv: Motiv = isMotiv(motivParam) ? motivParam : "eroare";

  // Slug-ul vine din URL: îl acceptăm doar în forma sigură a slug-urilor din director.
  const slug = firma && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(firma) && firma.length <= 120 ? firma : null;
  const listing = slug ? await getListingBySlug(slug) : null;
  const listingUrl = listing ? `${siteUrl()}/firma/${listing.slug}` : null;

  const subject = `Semnalare ${SITE_NAME}: ${MOTIVE[motiv]}${listing ? ` — ${listing.name}` : ""}`;
  const body = [
    `Motiv: ${MOTIVE[motiv]}`,
    `Adresa exactă (URL) a listării: ${listingUrl ?? "[lipește aici adresa paginii]"}`,
    "",
    motiv === "date"
      ? "Ce dorești: [corectare / ștergere / acces / opoziție]. Datele în cauză și corecția cerută:"
      : "Explicație: de ce este listarea greșită, abuzivă sau ilegală?",
    "[scrie aici]",
    "",
    "Numele tău: [nume]",
    "Emailul tău: [email]",
    motiv === "date"
      ? "Cum te putem identifica (te rugăm să nu trimiți acte de identitate decât dacă îți cerem): [detalii]"
      : "",
    "",
    "Declar că informațiile din această semnalare sunt corecte și complete, în limita cunoștințelor mele, și că o fac cu bună-credință.",
  ]
    .filter((line, i, all) => line !== "" || all[i - 1] !== "")
    .join("\n");
  const mailto = `mailto:${COMPANY.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;

  return (
    <LegalPage title="Semnalează o listare" updated={LEGAL_UPDATED}>
      <p>
        Dacă o listare conține informații false, conținut abuziv sau ilegal, nu
        respectă regula de marcare a reclamelor sau include date personale pe care
        vrei să le corectezi ori să le ștergi, ne poți anunța aici. Procedura
        este descrisă în{" "}
        <Link href="/termeni#semnalare">Termeni și condiții</Link>.
      </p>

      {listing && (
        <p className="rounded-lg bg-white px-4 py-3 shadow-sm">
          Listarea semnalată:{" "}
          <Link href={`/firma/${listing.slug}`}>{listing.name}</Link> ({listing.city.name})
        </p>
      )}

      <h2>1. Alege motivul</h2>
      <ul className="!list-none !pl-0">
        {(Object.keys(MOTIVE) as Motiv[]).map((key) => (
          <li key={key}>
            <Link
              href={`/semnaleaza?${new URLSearchParams({ ...(slug ? { firma: slug } : {}), motiv: key }).toString()}`}
              aria-current={key === motiv ? "true" : undefined}
              className={`block rounded-lg border px-3 py-2 !no-underline ${
                key === motiv
                  ? "border-orange-700 bg-orange-50 !text-orange-900"
                  : "border-neutral-200 bg-white"
              }`}
            >
              {key === motiv ? "● " : "○ "}
              {MOTIVE[key]}
            </Link>
          </li>
        ))}
      </ul>

      <h2>2. Trimite semnalarea</h2>
      <p>
        Butonul de mai jos deschide emailul tău cu un mesaj completat parțial
        (motivul și adresa listării). Adaugă explicația, numele și emailul tău și
        trimite-l la {COMPANY.email}.
      </p>
      <p className="mt-3">
        <a
          href={mailto}
          className="inline-block rounded-lg bg-orange-700 px-5 py-2.5 font-medium !text-white !no-underline hover:bg-orange-800"
        >
          Scrie semnalarea prin email
        </a>
      </p>
      <p>
        Dacă nu se deschide aplicația de email, scrie-ne direct la{" "}
        <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>, cu aceleași
        informații: adresa exactă a listării, explicația, numele și emailul tău,
        plus declarația că semnalarea este făcută cu bună-credință.
      </p>

      <h2>Ce se întâmplă după</h2>
      <p>
        Confirmăm primirea, analizăm semnalarea și îți comunicăm decizia și
        motivele ei. Pentru cereri privind datele personale răspundem în cel mult
        30 de zile. Dacă nu ești de acord cu decizia, ne poți scrie din nou sau te
        poți adresa autorităților (ANSPDCP pentru date personale, ANPC pentru
        consumatori) ori instanței.
      </p>
    </LegalPage>
  );
}
