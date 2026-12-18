import Link from "next/link";
import type { Metadata } from "next";
import { LegalPage } from "@/components/legal";
import { COMPANY, LEGAL_UPDATED } from "@/lib/company";
import { SITE_NAME } from "@/lib/types";

export const metadata: Metadata = {
  title: "Politica de confidențialitate",
  description: `Cum prelucrăm datele personale în ${SITE_NAME}: ce date, de ce, cât timp, cu cine le partajăm și ce drepturi ai.`,
};

export default function PrivacyPage() {
  return (
    <LegalPage title="Politica de confidențialitate" updated={LEGAL_UPDATED}>
      <h2>Cine suntem</h2>
      <p>
        {SITE_NAME} este un director local de afaceri operat de {COMPANY.name}{" "}
        (CUI: {COMPANY.cui}; nr. registrul comerțului: {COMPANY.regCom}; sediu
        social: {COMPANY.address}), operator de date personale. Ne poți contacta
        la <a href={`mailto:${COMPANY.email}`}>{COMPANY.email}</a> sau la
        telefon {COMPANY.phoneDisplay}.
      </p>

      <h2>Ce date prelucrăm, de ce și pe ce temei</h2>
      <ul>
        <li>
          <strong>Contul tău</strong> (nume, email, parolă păstrată doar sub formă
          criptografică de furnizorul de autentificare): ca să poți adăuga și
          administra listări. Temei: executarea contractului (art. 6 alin. 1 lit. b
          GDPR).
        </li>
        <li>
          <strong>Listările</strong> (denumire, descriere, adresă, telefon, email,
          site, program, rating Google declarat, poze, video): ca să afișăm public
          profilul afacerii. Sunt publice, deci le vede oricine. Dacă datele
          privesc o persoană fizică (de exemplu un PFA), sunt date personale. Temei:
          executarea contractului când listarea o trimiți tu; interesul legitim
          (art. 6 alin. 1 lit. f) pentru profilurile create de noi, vezi mai jos.
        </li>
        <li>
          <strong>Pozele și materialele video</strong> trimise de firme: se
          păstrează în stocarea Supabase și se afișează public în listare. Nu
          încărca imagini cu persoane fără acordul lor.
        </li>
        <li>
          <strong>Cererile de revendicare</strong> (nume, email, telefon, funcția
          și mesajul tău): ca să verificăm că reprezinți firma. Temei: pașii
          premergători încheierii contractului, la cererea ta, și interesul
          legitim de a preveni preluarea abuzivă a profilurilor.
        </li>
        <li>
          <strong>Vizualizările</strong>: pentru fiecare profil păstrăm doar un
          contor zilnic agregat, folosit în statisticile oferite firmei. Nu
          stocăm adresa IP, un identificator al vizitatorului sau cookie-uri
          pentru asta. Nu sunt date personale.
        </li>
        <li>
          <strong>Asistentul AI</strong>: textul cererii tale (maximum 300 de
          caractere) este trimis către Anthropic ca să fie transformat în filtre
          de căutare. Nu trimitem adresa IP și nici conținutul listărilor. Nu
          scrie în cerere date personale. Dacă serviciul AI nu e configurat sau nu
          răspunde, cererea e analizată local, fără a pleca din aplicație. Temei:
          interesul legitim de a-ți oferi funcția cerută.
        </li>
        <li>
          <strong>Plafonarea cererilor către asistent</strong>: ca să prevenim
          abuzul și costurile nejustificate, păstrăm un hash cu cheie secretă
          (HMAC) al adresei IP, nu adresa în clar, împreună cu un contor de
          cereri. Este o dată pseudonimizată. Înregistrările expiră și se șterg
          după aproximativ 2 zile. Temei: interesul legitim de securitate.
        </li>
        <li>
          <strong>Plata planului „Promovat”</strong>: se face prin Stripe; nu
          vedem și nu stocăm datele cardului. Păstrăm doar starea abonamentului
          pentru listarea respectivă și documentele contabile cerute de lege.
          Temei: executarea contractului și obligația legală.
        </li>
      </ul>

      <h2>Cookie-uri</h2>
      <p>
        Folosim doar cookie-uri strict necesare, pentru sesiunea de autentificare
        a utilizatorilor cu cont. Nu folosim cookie-uri de analiză sau de
        publicitate, deci nu afișăm un banner de consimțământ.
      </p>

      <h2 id="listari-fara-cerere">Listări create fără cererea firmei</h2>
      <p>
        Unele profiluri sunt create de administratorul directorului, nu de firmă
        (în paginile lor apare „nerevendicat”). Ele conțin informații despre
        afacere: denumire, adresă, telefon, site, program, descriere, poze și
        ratingul Google, introdus manual de administrator. Dacă firma este un
        PFA sau profilul conține numele ori datele de contact ale unei persoane
        fizice, o informăm astfel, conform art. 14 GDPR:
      </p>
      <ul>
        <li>operatorul este {COMPANY.name}, cu datele de contact de mai sus;</li>
        <li>
          scopul este listarea afacerilor locale într-un director public; temeiul
          este interesul legitim (art. 6 alin. 1 lit. f);
        </li>
        <li>datele nu au fost obținute de la persoana vizată, ci introduse de administrator;</li>
        <li>
          poți cere oricând sursa exactă, corectarea, ștergerea sau te poți opune
          afișării. Folosește{" "}
          <Link href="/semnaleaza?motiv=date">formularul dedicat</Link> sau scrie-ne
          la {COMPANY.email}. Dacă ești titularul afacerii, poți și să
          revendici profilul.
        </li>
      </ul>

      <h2>Cât timp păstrăm datele</h2>
      <ul>
        <li>Contul și listările: cât timp contul există și listarea este publicată; le ștergem la cererea ta.</li>
        <li>Profilurile create de noi: cât timp afacerea este activă sau până ceri ștergerea.</li>
        <li>Cererile de revendicare: până la soluționare și apoi cel mult 12 luni.</li>
        <li>Hash-ul IP pentru plafonare: aproximativ 2 zile.</li>
        <li>Documentele de plată: cât cere legea contabilă.</li>
      </ul>

      <h2>Cui transmitem datele</h2>
      <ul>
        <li>
          <strong>Supabase</strong>: baza de date, autentificarea și stocarea
          pozelor (găzduire).
        </li>
        <li>
          <strong>Anthropic</strong>: procesează textul cererilor către asistentul
          AI, descris mai sus.
        </li>
        <li>
          <strong>Stripe</strong>: procesează plățile planului „Promovat”.
        </li>
        <li>
          <strong>Furnizorul de găzduire al aplicației</strong>, pentru servirea
          paginilor.
        </li>
      </ul>
      <p>
        Nu vindem date personale. Informațiile din listări sunt publice prin
        natura serviciului.
      </p>

      <h2>Transferuri în afara UE</h2>
      <p>
        Unii dintre acești furnizori (de exemplu Anthropic și Stripe) sunt
        companii din afara Uniunii Europene sau pot prelucra date în afara ei.
        Transferurile se bazează pe garanțiile din GDPR: decizia de adecvare a
        Comisiei Europene (de exemplu Cadrul UE–SUA privind confidențialitatea
        datelor) sau clauzele contractuale standard.
      </p>

      <h2>Drepturile tale</h2>
      <p>
        Ai dreptul de acces, rectificare, ștergere, restricționare, portabilitate
        și opoziție, precum și dreptul de a-ți retrage consimțământul, când
        prelucrarea se bazează pe el. Scrie-ne la {COMPANY.email} sau folosește{" "}
        <Link href="/semnaleaza?motiv=date">formularul dedicat</Link>; răspundem în
        cel mult 30 de zile. Ai și dreptul de a depune plângere la Autoritatea
        Națională de Supraveghere a Prelucrării Datelor cu Caracter Personal
        (ANSPDCP, <a href="https://www.dataprotection.ro" rel="noopener noreferrer">dataprotection.ro</a>).
      </p>
    </LegalPage>
  );
}
