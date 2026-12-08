import { pageMetadata, organizationJsonLd } from "@/lib/site";
import {
  PageShell, Hero, ButtonLink, Section, Card, CardGrid, CtaBand, LightButton, JsonLd,
} from "@/components/marketing/shell";

export const metadata = pageMetadata({
  title: "FTF Consulting — Meniuri digitale QR, Studio de promovare și SEO",
  description:
    "Meniuri digitale QR cu video AI, Studio de promovare, audit SEO gratuit, social media și marketing digital pentru afaceri locale din România.",
  path: "/",
  absoluteTitle: true,
});

export default function Home() {
  return (
    <PageShell>
      <JsonLd data={organizationJsonLd()} />
      <Hero
        eyebrow="Promovare online pentru afaceri locale"
        title="Mai mulți clienți, online și în local"
        lead="Meniuri digitale cu video AI, conținut pentru social media, audit SEO și servicii clasice de marketing digital — de la același partener."
      >
        <ButtonLink href="/seo">Audit SEO gratuit</ButtonLink>
        <ButtonLink href="/preturi" variant="secondary">Vezi prețurile</ButtonLink>
      </Hero>

      <Section title="Produsele noastre" intro="Instrumente gata de folosit, cu abonament lunar și 14 zile de probă gratuită acolo unde se aplică.">
        <CardGrid>
          <Card title="Meniu digital QR cu video AI" href="/preturi" cta="Vezi planurile">
            Meniu pentru restaurante, cafenele și baruri, deschis de clienți din codul QR. Din poza
            fiecărui preparat generăm un clip video cu AI, ca oaspeții să vadă ce comandă.
          </Card>
          <Card title="Studio de promovare" href="/preturi" cta="Vezi planurile">
            Postări pentru social media scrise cu AI, calendar de conținut, campanii de sezon, scripturi
            pentru Reels, răspunsuri la recenzii și afișe gata de printat.
          </Card>
          <Card title="Audit SEO gratuit" href="/seo" cta="Pornește auditul">
            Introdu adresa site-ului și primești scor, probleme găsite și recomandări concrete. Cu
            monitorizare lunară plătită, vezi cum evoluează site-ul.
          </Card>
          <Card title="Director local de afaceri">
            Vitrina orașului: profiluri cu poze, video și rating Google, pe categorii și specialități.
            Listarea este gratuită, iar planul „Promovat” aduce mai multă vizibilitate.
          </Card>
        </CardGrid>
      </Section>

      <Section title="Servicii de consultanță" intro="Pentru afacerile care vor un specialist alături, nu doar o unealtă.">
        <CardGrid>
          <Card title="SEO" href="/servicii/seo">
            Optimizarea conținutului și structurii site-ului pentru poziții mai bune în Google.
          </Card>
          <Card title="Social media" href="/servicii/social-media">
            Conținut, administrare de conturi și monitorizarea reputației brandului tău.
          </Card>
          <Card title="Marketing digital" href="/servicii/marketing-digital">
            Strategii adaptate afacerii tale și distribuție de materiale promoționale în zona potrivită.
          </Card>
        </CardGrid>
      </Section>

      <Section title="De ce FTF Consulting">
        <CardGrid>
          <Card title="Strategii adaptate">Fiecare afacere e unică, deci fiecare plan pornește de la profilul și domeniul tău.</Card>
          <Card title="Rezultate măsurabile">Urmărim impactul campaniilor și ajustăm strategia pe baza datelor.</Card>
          <Card title="Parteneriat pe termen lung">Lucrăm îndeaproape cu tine, cu respect reciproc și obiective comune.</Card>
        </CardGrid>
      </Section>

      <CtaBand title="Hai să lucrăm împreună" text="Începe cu un audit gratuit sau scrie-ne direct și îți pregătim o ofertă personalizată.">
        <LightButton href="/seo">Audit SEO gratuit</LightButton>
        <LightButton href="/contact">Contactează-ne</LightButton>
      </CtaBand>
    </PageShell>
  );
}
