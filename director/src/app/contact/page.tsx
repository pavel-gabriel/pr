import Link from "next/link";
import type { Metadata } from "next";
import { LegalPage } from "@/components/legal";
import { COMPANY, LEGAL_UPDATED } from "@/lib/company";
import { SITE_NAME } from "@/lib/types";

export const metadata: Metadata = {
  title: "Contact",
  description: `Datele de contact ale operatorului ${SITE_NAME}.`,
};

export default function ContactPage() {
  return (
    <LegalPage title="Contact" updated={LEGAL_UPDATED}>
      <p>
        {SITE_NAME} este operat de {COMPANY.name}. Ne poți scrie sau suna pentru
        orice legat de director.
      </p>
      <ul>
        <li>
          Email: <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a>
        </li>
        <li>
          Telefon: <a href={`tel:${COMPANY.phone}`}>{COMPANY.phoneDisplay}</a>
        </li>
        <li>Sediu social: {COMPANY.address}</li>
      </ul>

      <h2>Semnalarea unei listări greșite sau abuzive</h2>
      <p>
        Pentru informații false, conținut ilegal sau abuziv, o listare plătită
        fără etichetă sau o firmă care nu există, folosește pagina{" "}
        <Link href="/semnaleaza">Semnalează o listare</Link>.
      </p>

      <h2 id="date-personale">Date personale: corectare, ștergere, acces</h2>
      <p>
        Dacă ești o persoană fizică (de exemplu titular de PFA sau persoană de
        contact) și datele tale apar într-o listare, poți cere corectarea,
        ștergerea sau restricționarea lor ori te poți opune afișării. Folosește{" "}
        <Link href="/semnaleaza?motiv=date">formularul dedicat</Link> sau scrie-ne
        la {COMPANY.email}. Răspundem în cel mult 30 de zile. Detalii:{" "}
        <Link href="/confidentialitate">politica de confidențialitate</Link>.
      </p>

      <h2>Soluționarea litigiilor</h2>
      <p>
        Pentru reclamații te poți adresa mai întâi nouă. Mai poți apela la ANPC
        și la entitățile de soluționare alternativă a litigiilor (SAL); linkurile
        sunt în subsolul site-ului.
      </p>
    </LegalPage>
  );
}
