import { COMPANY } from "@/lib/site";
import { PageShell } from "@/components/marketing/shell";

export const metadata = {
  title: "Politica de confidențialitate",
  description: "Cum prelucrăm datele personale la FTF Consulting.",
};

export default function PrivacyPage() {
  return (
    <PageShell>
      <article className="prose mx-auto max-w-2xl px-4 py-12 text-sm leading-6 text-neutral-700">
        <h1 className="mb-6 text-2xl font-bold text-neutral-900">
          Politica de confidențialitate
        </h1>

        <h2 className="mb-2 mt-6 font-bold text-neutral-900">Cine suntem</h2>
        <p>
          FTF Consulting (ftfconsulting.ro) — operator de date pentru platforma
          de meniuri digitale și servicii de marketing online (CUI:{" "}
          {COMPANY.cui}; sediul social: {COMPANY.address}). Ne poți contacta la
          contact@ftfconsulting.ro sau la telefon {COMPANY.phoneDisplay}.
        </p>

        <h2 className="mb-2 mt-6 font-bold text-neutral-900">
          Ce date colectăm și de ce
        </h2>
        <ul className="list-disc pl-5">
          <li>
            <strong>Audit SEO gratuit:</strong> emailul și adresa site-ului pe care
            le introduci în formular. Le folosim ca să generăm analiza, să-ți
            trimitem raportul pe email și să-ți propunem servicii de optimizare
            sau de monitorizare SEO (inclusiv dacă ceri o ofertă). Adresa
            site-ului este trimisă și către Google PageSpeed Insights, ca să
            analizeze pagina. Temei: consimțământul tău, exprimat prin bifarea
            acordului la trimitere. Te poți opune oricând propunerilor de
            servicii sau îți poți retrage consimțământul scriindu-ne la
            contact@ftfconsulting.ro; retragerea nu afectează prelucrarea
            făcută înainte de ea.
          </li>
          <li>
            <strong>Cont de client:</strong> nume, email, datele restaurantului
            și conținutul meniului — pentru furnizarea serviciului. Temei:
            executarea contractului.
          </li>
          <li>
            <strong>Poze încărcate în Studio:</strong> pozele preparatelor sau
            ale afișelor pe care le încarci. Le folosim ca să generăm clipul
            video sau afișul cerut de tine. Temei: executarea contractului. Te
            rugăm să încarci doar poze asupra cărora ai drepturi și, pe cât
            posibil, fără persoane identificabile.
          </li>
          <li>
            <strong>Texte introduse în Studio</strong> (numele afacerii,
            descrieri, textul unei recenzii): le folosim ca să generăm textele
            de promovare cerute. Temei: executarea contractului.
          </li>
          <li>
            <strong>Plăți:</strong> sunt procesate de Stripe; nu stocăm datele
            cardului.
          </li>
        </ul>

        <h2 className="mb-2 mt-6 font-bold text-neutral-900">
          Cât timp păstrăm datele
        </h2>
        <p>
          Rapoartele de audit și cererile de ofertă — maximum 2 ani. Datele de
          cont, meniul, pozele și textele generate — cât timp ai contul activ;
          la cererea ta de ștergere sau la închiderea contului le ștergem, cu
          excepția celor pe care legea ne obligă să le păstrăm. Documentele
          financiar-contabile (facturi, plăți) — perioada impusă de lege, de
          regulă 10 ani. Furnizorii de mai jos păstrează datele după regulile
          lor proprii, descrise în politicile lor.
        </p>

        <h2 className="mb-2 mt-6 font-bold text-neutral-900">
          Cui transmitem date
        </h2>
        <p>
          Folosim furnizori (persoane împuternicite) strict necesari
          funcționării. Nu vindem date către terți.
        </p>
        <ul className="mt-2 list-disc pl-5">
          <li>
            <strong>Supabase</strong> — găzduirea bazei de date, a conturilor și a
            fișierelor încărcate.
          </li>
          <li>
            <strong>Vercel</strong> — găzduirea aplicației și a site-ului.
          </li>
          <li>
            <strong>Stripe</strong> — procesarea plăților și a abonamentelor;
            datele cardului ajung doar la Stripe.
          </li>
          <li>
            <strong>Resend</strong> — trimiterea emailurilor (rapoarte,
            notificări).
          </li>
          <li>
            <strong>Google PageSpeed Insights</strong> — primește adresa
            site-ului introdus în auditul SEO, ca să îl analizeze.
          </li>
          <li>
            <strong>fal.ai (SUA)</strong> — generarea clipurilor video.
          </li>
          <li>
            <strong>Anthropic (SUA)</strong> — generarea textelor de promovare.
          </li>
        </ul>

        <h2 className="mb-2 mt-6 font-bold text-neutral-900">
          Transferuri în afara Uniunii Europene (AI)
        </h2>
        <p>
          Generarea cu AI se face prin doi furnizori din Statele Unite, deci
          datele trimise lor ies din Uniunea Europeană:
        </p>
        <ul className="mt-2 list-disc pl-5">
          <li>
            <strong>fal.ai</strong> primește poza pe care o încarci pentru un clip
            video (prin adresa ei din spațiul nostru de stocare) și descrierea
            clipului, ca să producă videoclipul. Fără aceste date serviciul nu
            poate fi prestat.
          </li>
          <li>
            <strong>Anthropic</strong> primește textele pe care le introduci în
            Studio (numele afacerii, descrieri, textul recenziei la care
            răspunzi), ca să genereze textele cerute. Pozele nu sunt trimise
            către Anthropic.
          </li>
        </ul>
        <p className="mt-2">
          Transferurile se bazează pe garanțiile prevăzute de GDPR pentru
          transferuri în afara UE; poți cere detalii la
          contact@ftfconsulting.ro. Nu încărca poze
          sau texte pe care nu vrei să le trimiți unor furnizori din afara UE.
        </p>

        <h2 className="mb-2 mt-6 font-bold text-neutral-900">Drepturile tale</h2>
        <p>
          Ai dreptul de acces, rectificare, ștergere, restricționare, portare și
          opoziție, dreptul de a-ți retrage consimțământul oricând, precum și
          dreptul de a depune plângere la ANSPDCP (dataprotection.ro). Pentru
          exercitarea lor scrie-ne la contact@ftfconsulting.ro sau sună-ne la{" "}
          {COMPANY.phoneDisplay} și răspundem în maximum 30 de zile.
        </p>
      </article>
    </PageShell>
  );
}
