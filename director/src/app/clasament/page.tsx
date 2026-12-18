import Link from "next/link";
import type { Metadata } from "next";
import { LegalPage } from "@/components/legal";
import { PromotedBadge } from "@/components/promoted-badge";
import { LEGAL_UPDATED } from "@/lib/company";
import { SITE_NAME } from "@/lib/types";

export const metadata: Metadata = {
  title: "Cum ordonăm rezultatele și ce înseamnă „Promovat”",
  description:
    "Criteriile după care sunt ordonate listările și semnalarea plasărilor plătite (reclame).",
};

export default function RankingPage() {
  return (
    <LegalPage title="Cum ordonăm rezultatele" updated={LEGAL_UPDATED}>
      <p>
        Pe {SITE_NAME}, listarea de bază este gratuită. Există și un plan plătit,
        „Promovat”, care ridică o listare în rezultate. Orice listare plătită este
        marcată vizibil, în toate locurile unde apare, cu eticheta:
      </p>
      <p className="py-2">
        <PromotedBadge />
      </p>
      <p>
        Eticheta înseamnă că firma plătește pentru poziționare: este o reclamă,
        nu o recomandare a directorului.
      </p>

      <h2>Criteriile de ordonare</h2>
      <p>
        În paginile de oraș, de categorie și de specialitate, pe prima pagină și
        în rezultatele asistentului AI, listările se ordonează astfel:
      </p>
      <ol>
        <li>
          <strong>Mai întâi listările „Promovat”</strong> (cele cu plan plătit
          activ sau activat manual de administrator). Între ele, ordinea
          următoare se aplică la fel.
        </li>
        <li>
          <strong>Apoi cele mai noi listări</strong>, de la cea mai recent
          adăugată la cea mai veche.
        </li>
        <li>
          <strong>Nota afișată NU influențează ordinea.</strong> Nota și numărul
          de recenzii sunt completate de firmă în formularul propriu, nu sunt
          preluate din Google și nu sunt verificate de noi — de aceea le afișăm
          marcate ca declarate de firmă și nu le folosim la ordonare.
        </li>
        <li>
          La egalitate, ordinea este una tehnică și stabilă (după identificatorul
          intern), care nu ține de calitatea afacerii.
        </li>
      </ol>
      <p>
        Nu folosim alte criterii: nici numărul de vizualizări, nici istoricul
        utilizatorului, nici apropierea de tine. Nu există personalizare.
      </p>

      <h2>Despre nota afișată</h2>
      <p>
        Nota și numărul de recenzii sunt <strong>completate manual</strong> de
        administrator sau de firma care își administrează profilul. Nu sunt
        preluate din Google, nu sunt sincronizate și nu le verifică nimeni. De
        aceea le afișăm marcate ca „declarată de firmă, neverificată” și nu le
        folosim la ordonarea rezultatelor.
      </p>
      <p>
        Pentru recenziile reale folosește linkul către Google Maps din profil,
        acolo unde firma l-a completat.
      </p>

      <h2>Planul „Promovat”</h2>
      <p>
        Planul este un abonament lunar, per listare, plătit prin Stripe. Cât timp
        abonamentul este activ, listarea apare marcată și ordonată în față. La
        încetarea abonamentului, marcajul și poziția dispar. Administratorul
        poate activa planul și manual; și în acest caz eticheta apare la fel.
        Detalii în{" "}
        <Link href="/termeni">Termeni și condiții</Link>.
      </p>

      <h2>Asistentul AI</h2>
      <p>
        Asistentul AI doar transformă cererea ta în filtre de căutare (oraș,
        categorie, specialitate, notă declarată). Rezultatele lui sunt ordonate după
        aceleași criterii ca mai sus, iar listările plătite apar cu aceeași
        etichetă. Asistentul nu primește conținutul listărilor și nu decide ce
        „recomandă”.
      </p>

      <h2>Întrebări</h2>
      <p>
        Dacă observi o listare plătită fără etichetă, <Link href="/semnaleaza">semnalează-ne</Link>.
      </p>
    </LegalPage>
  );
}
