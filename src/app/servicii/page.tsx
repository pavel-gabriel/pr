import { pageMetadata } from "@/lib/site";
import {
  PageShell, Hero, ButtonLink, Section, Card, CardGrid, CtaBand, LightButton,
} from "@/components/marketing/shell";

export const metadata = pageMetadata({
  title: "Servicii de marketing digital și produse AI",
  description:
    "SEO, social media, distribuție de materiale promoționale, meniuri digitale QR cu video AI, Studio de promovare și monitorizare SEO.",
  path: "/servicii",
});

export default function ServiciiPage() {
  return (
    <PageShell>
      <Hero
        eyebrow="Servicii"
        title="Tot ce îți trebuie pentru promovarea online"
        lead="Consultanță clasică de marketing digital și produse noi bazate pe AI, pentru restaurante și afaceri locale."
      >
        <ButtonLink href="/seo">Audit SEO gratuit</ButtonLink>
        <ButtonLink href="/contact" variant="secondary">Cere o ofertă</ButtonLink>
      </Hero>

      <Section title="Consultanță" intro="Specialiști care preiau munca, cu strategie adaptată afacerii tale.">
        <CardGrid>
          <Card title="SEO" href="/servicii/seo">
            Optimizare pentru motoarele de căutare: audit, remedieri și mentenanță.
          </Card>
          <Card title="Social media marketing" href="/servicii/social-media">
            Conținut, administrarea conturilor și monitorizarea brandului.
          </Card>
          <Card title="Marketing digital" href="/servicii/marketing-digital">
            Strategie, avantajele promovării online și distribuție de materiale promoționale.
          </Card>
        </CardGrid>
      </Section>

      <Section title="Produse" intro="Soluții pe care le folosești singur, cu abonament lunar.">
        <CardGrid cols={2}>
          <Card title="Meniu digital QR cu video AI" href="/preturi" cta="Vezi prețurile">
            Meniu accesat din codul QR, cu poze, traduceri în engleză și clipuri video generate cu AI
            pentru fiecare preparat.
          </Card>
          <Card title="Studio de promovare" href="/preturi" cta="Vezi prețurile">
            Postări AI, calendar de conținut, campanii de sezon, scripturi pentru Reels, răspunsuri la
            recenzii și afișe de printat.
          </Card>
          <Card title="Audit SEO și monitorizare" href="/seo" cta="Pornește auditul">
            Audit gratuit, apoi monitorizare lunară cu raport pe email sau un raport unic la cerere.
          </Card>
          <Card title="Director local de afaceri">
            Profil al afacerii tale în vitrina orașului, cu listare gratuită sau plan „Promovat”.
          </Card>
        </CardGrid>
      </Section>

      <CtaBand title="Nu știi de unde să începi?" text="Auditul SEO este gratuit și durează sub un minut. Din rezultat vedem împreună ce merită făcut întâi.">
        <LightButton href="/seo">Începe auditul</LightButton>
        <LightButton href="/contact">Scrie-ne</LightButton>
      </CtaBand>
    </PageShell>
  );
}
