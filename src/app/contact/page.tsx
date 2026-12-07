import { pageMetadata, organizationJsonLd, COMPANY } from "@/lib/site";
import { PageShell, Hero, Section, CtaBand, LightButton, JsonLd } from "@/components/marketing/shell";

export const metadata = pageMetadata({
  title: "Contact — scrie-ne sau sună-ne",
  description:
    "Contactează FTF Consulting la contact@ftfconsulting.ro sau telefonic pentru o ofertă de SEO, social media, meniu digital QR sau Studio de promovare.",
  path: "/contact",
});

export default function ContactPage() {
  return (
    <PageShell>
      <JsonLd data={organizationJsonLd()} />
      <Hero
        eyebrow="Contact"
        title="Hai să ne cunoaștem!"
        lead="Spune-ne despre afacerea ta și îți răspundem cu o ofertă potrivită."
      />

      <Section title="Date de contact">
        <dl className="grid gap-5 sm:grid-cols-3">
          <div className="min-w-0 rounded-2xl border border-neutral-200 bg-white p-6">
            <dt className="text-sm text-neutral-500">Email</dt>
            <dd className="mt-1 break-words font-medium">
              <a href={`mailto:${COMPANY.email}`} className="text-emerald-700 hover:underline">{COMPANY.email}</a>
            </dd>
          </div>
          <div className="min-w-0 rounded-2xl border border-neutral-200 bg-white p-6">
            <dt className="text-sm text-neutral-500">Telefon</dt>
            <dd className="mt-1 font-medium">
              <a href={`tel:${COMPANY.phone}`} className="text-emerald-700 hover:underline">{COMPANY.phoneDisplay}</a>
            </dd>
          </div>
          <div className="min-w-0 rounded-2xl border border-neutral-200 bg-white p-6">
            <dt className="text-sm text-neutral-500">Facebook</dt>
            <dd className="mt-1 font-medium">
              <a href={COMPANY.facebook} target="_blank" rel="noopener noreferrer" className="text-emerald-700 hover:underline">
                FTF Consulting
              </a>
            </dd>
          </div>
        </dl>
      </Section>

      <CtaBand title="Vrei să începi imediat?" text="Auditul SEO este gratuit, iar planurile pentru meniu digital au 14 zile de probă.">
        <LightButton href="/seo">Audit SEO gratuit</LightButton>
        <LightButton href="/preturi">Vezi prețurile</LightButton>
      </CtaBand>
    </PageShell>
  );
}
