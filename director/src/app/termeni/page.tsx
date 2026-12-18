import Link from "next/link";
import type { Metadata } from "next";
import { LegalPage } from "@/components/legal";
import { ANPC_URL, COMPANY, LEGAL_UPDATED, SAL_URL } from "@/lib/company";
import { SITE_NAME } from "@/lib/types";

export const metadata: Metadata = {
  title: "Termeni și condiții",
  description: `Regulile de utilizare a ${SITE_NAME}: listări, planul „Promovat”, moderare, răspundere și reclamații.`,
};

export default function TermsPage() {
  return (
    <LegalPage title="Termeni și condiții" updated={LEGAL_UPDATED}>
      <h2>1. Cine suntem și ce oferim</h2>
      <p>
        {SITE_NAME} este un director local de afaceri operat de {COMPANY.name}{" "}
        (CUI: {COMPANY.cui}; nr. registrul comerțului: {COMPANY.regCom}; sediu
        social: {COMPANY.address}). Vizitatorii pot căuta firme pe orașe,
        categorii și specialități; firmele își pot lista afacerea. Folosind site-ul
        accepți acești termeni.
      </p>

      <h2>2. Listarea de bază și contul</h2>
      <p>
        Listarea de bază este gratuită. Pentru a adăuga o listare ai nevoie de un
        cont cu date reale. Fiecare listare nouă este verificată de noi înainte
        de publicare și poate fi aprobată sau respinsă. Verificarea nu înseamnă
        că garantăm exactitatea informațiilor.
      </p>

      <h2>3. Regulile de listare</h2>
      <p>Când trimiți o listare, te angajezi că:</p>
      <ul>
        <li>reprezinți firma sau ai dreptul de a o lista, iar datele sunt reale și actuale;</li>
        <li>ai drepturile asupra pozelor, textelor și materialelor video trimise și, unde apar persoane, acordul lor;</li>
        <li>nu publici conținut ilegal, înșelător, defăimător, discriminatoriu sau care încalcă drepturile altora;</li>
        <li>
          nota și numărul de recenzii pe care le completezi corespund realității.
          Le afișăm marcate ca declarate de tine și neverificate, nu ca recenzii
          Google, și nu influențează ordinea rezultatelor;
        </li>
        <li>nu listezi aceeași afacere de mai multe ori și nu te dai drept altă firmă.</li>
      </ul>
      <p>
        Ne dai dreptul neexclusiv de a afișa public conținutul trimis, cât timp
        listarea este publicată.
      </p>

      <h2>4. Profiluri create de noi și revendicare</h2>
      <p>
        Administratorul poate crea profiluri pentru afaceri locale, fără cererea
        firmei. Titularul își poate revendica profilul gratuit, printr-un formular
        pe pagina profilului; verificăm cererea, de regulă în cel mult 24 de ore
        lucrătoare. Despre datele din aceste profiluri și drepturile persoanelor
        vizate găsești informații în{" "}
        <Link href="/confidentialitate#listari-fara-cerere">politica de confidențialitate</Link>.
      </p>

      <h2>5. Planul „Promovat”</h2>
      <ul>
        <li>
          Este un abonament lunar, per listare, plătit prin Stripe; prețul îți
          este afișat înainte de plată. Planul se adresează profesioniștilor.
        </li>
        <li>
          Efectul: listarea este ordonată înaintea celor nepromovate și poartă
          vizibil eticheta „Promovat · reclamă”, în toate locurile unde apare
          (inclusiv în rezultatele asistentului AI). Planul nu schimbă datele
          listării și nu garantează un anumit număr de vizualizări sau clienți.
        </li>
        <li>
          Criteriile exacte de ordonare sunt descrise în pagina{" "}
          <Link href="/clasament">Cum ordonăm rezultatele</Link>.
        </li>
        <li>
          Cât timp abonamentul este activ, statutul rămâne activ. Dacă abonamentul
          încetează sau plata eșuează, statutul și poziția dispar. Poți cere
          încetarea abonamentului scriind la {COMPANY.email}.
        </li>
        <li>
          Putem retrage planul și eticheta pentru o listare care încalcă acești
          termeni.
        </li>
      </ul>

      <h2>6. Moderare</h2>
      <p>
        Putem respinge, modifica, ascunde sau șterge o listare ori o parte din ea
        dacă încalcă acești termeni sau legea, ori dacă datele nu pot fi
        verificate. Când este posibil, îți spunem motivul și îți dăm posibilitatea
        de a răspunde. Moderăm după regulile de aici, iar deciziile pot fi
        contestate scriindu-ne la {COMPANY.email}.
      </p>

      <h2>7. Răspundere</h2>
      <ul>
        <li>
          Firma răspunde pentru datele, pozele și textele pe care le trimite.
          Directorul găzduiește și afișează aceste informații și nu le garantează.
        </li>
        <li>
          Ratingurile și recenziile Google sunt introduse de firmă sau de
          administrator și pot fi neactualizate. Nu sunt verificate automat.
        </li>
        <li>
          Asistentul AI este un ajutor de căutare și poate greși; nu este o
          recomandare. Verifică datele de contact și programul înainte de a te
          deplasa.
        </li>
        <li>
          Nu răspundem pentru conținutul site-urilor externe către care trimit
          listările, nici pentru întreruperi ale serviciului. Nu limităm
          răspunderea acolo unde legea nu permite.
        </li>
      </ul>

      <h2 id="semnalare">8. Semnalarea conținutului: notificare și acțiune</h2>
      <p>
        Oricine poate semnala o listare greșită, abuzivă sau ilegală (inclusiv o
        plasare plătită fără etichetă) prin pagina{" "}
        <Link href="/semnaleaza">Semnalează o listare</Link> sau la {COMPANY.email}.
        Semnalarea trebuie să conțină:
      </p>
      <ol>
        <li>adresa exactă (URL) a listării;</li>
        <li>o explicație a motivului pentru care este greșită, abuzivă sau ilegală;</li>
        <li>numele și emailul tău;</li>
        <li>declarația că informațiile sunt corecte și complete, făcută cu bună-credință.</li>
      </ol>
      <p>
        Îți confirmăm primirea, analizăm semnalarea cu atenție și obiectivitate și
        îți comunicăm decizia și motivele ei. Dacă hotărâm să ascundem sau să
        ștergem o listare, informăm și firma, cu motivele, iar ea poate contesta
        decizia la aceeași adresă. Semnalările evident nefondate sau repetate abuziv
        pot fi respinse.
      </p>

      <h2>9. Reclamații și litigii</h2>
      <p>
        Pentru orice reclamație scrie-ne la {COMPANY.email}; încercăm mai întâi
        soluționarea amiabilă. Te poți adresa și{" "}
        <a href={ANPC_URL} rel="noopener noreferrer">ANPC</a> sau unei entități de{" "}
        <a href={SAL_URL} rel="noopener noreferrer">soluționare alternativă a litigiilor (SAL)</a>.
        Legea aplicabilă este cea română; litigiile se soluționează de instanțele
        competente din România.
      </p>

      <h2>10. Modificări</h2>
      <p>
        Putem actualiza acești termeni; versiunea în vigoare este cea publicată
        aici, cu data ultimei actualizări. Continuarea folosirii serviciului după
        modificare înseamnă acceptarea ei.
      </p>
    </LegalPage>
  );
}
