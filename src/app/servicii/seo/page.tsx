import { pageMetadata } from "@/lib/site";
import {
  PageShell, Hero, ButtonLink, Section, Card, CardGrid, CtaBand, LightButton,
} from "@/components/marketing/shell";

export const metadata = pageMetadata({
  title: "Servicii SEO — optimizare pentru Google",
  description:
    "Optimizare SEO pentru site-ul tău: audit complet, remedierea problemelor, strategie și monitorizare lunară. Începe cu un audit gratuit.",
  path: "/servicii/seo",
});

export default function SeoServicePage() {
  return (
    <PageShell>
      <Hero
        eyebrow="Search Engine Optimization"
        title="SEO: fii găsit de clienții care te caută"
        lead="Optimizăm conținutul și structura site-ului pentru poziții mai bune în Google, Bing și alte motoare de căutare."
      >
        <ButtonLink href="/seo">Audit SEO gratuit</ButtonLink>
        <ButtonLink href="/contact" variant="secondary">Cere o ofertă</ButtonLink>
      </Hero>

      <Section title="Ce este SEO?">
        <p className="max-w-3xl leading-7 text-neutral-700">
          SEO (optimizare pentru motoarele de căutare) este procesul prin care crești vizibilitatea și
          traficul unui site, îmbunătățindu-i poziția în rezultatele organice. Un site optimizat este
          indexat și afișat corect, ceea ce aduce trafic calitativ și relevant.
        </p>
      </Section>

      <Section title="Beneficii">
        <CardGrid cols={2}>
          <Card title="Vizibilitate și trafic">Poziții mai bune în rezultate înseamnă mai multe vizite.</Card>
          <Card title="Credibilitate">Site-urile bine clasate sunt percepute ca fiind de încredere.</Card>
          <Card title="Experiență mai bună">Un site optimizat este mai ușor de navigat.</Card>
          <Card title="Avantaj competitiv">Te diferențiezi și atragi clienți noi, pe termen lung.</Card>
        </CardGrid>
      </Section>

      <Section title="Cum lucrăm" intro="Factorii externi, precum domeniul și poziționarea pe piață, contează și ei.">
        <CardGrid>
          <Card title="1. Audit complet">Identificăm problemele existente. Auditul de bază îl poți face gratuit, singur.</Card>
          <Card title="2. Implementare">Remediem problemele și aplicăm strategia și recomandările.</Card>
          <Card title="3. Monitorizare">Raport lunar pe email, cu evoluția scorului față de luna anterioară.</Card>
        </CardGrid>
      </Section>

      <CtaBand title="Vezi unde stă site-ul tău" text="Scor SEO, probleme găsite și recomandări concrete, în sub un minut.">
        <LightButton href="/seo">Pornește auditul gratuit</LightButton>
        <LightButton href="/preturi">Vezi prețurile</LightButton>
      </CtaBand>
    </PageShell>
  );
}
