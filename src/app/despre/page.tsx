import { pageMetadata } from "@/lib/site";
import {
  PageShell, Hero, ButtonLink, Section, Card, CardGrid, CtaBand, LightButton,
} from "@/components/marketing/shell";

export const metadata = pageMetadata({
  title: "Despre noi — parteneri pe termen lung",
  description:
    "FTF Consulting construiește parteneriate pe termen lung cu afaceri locale: consultanță de marketing digital și produse AI pentru promovare.",
  path: "/despre",
});

export default function DesprePage() {
  return (
    <PageShell>
      <Hero
        eyebrow="Despre noi"
        title="Despre FTF Consulting"
        lead="Fiecare colaborare depășește un simplu contract: este un parteneriat. Nu ești doar un client, ci un partener pe termen lung."
      >
        <ButtonLink href="/contact">Hai să ne cunoaștem</ButtonLink>
      </Hero>

      <Section title="Cum lucrăm">
        <CardGrid>
          <Card title="Colaborare strânsă">Succesul se naște dintr-o comunicare deschisă. Nimeni nu îți cunoaște afacerea mai bine decât tine.</Card>
          <Card title="Strategii pe viziunea ta">Lucrăm îndeaproape cu tine și implementăm strategii care reflectă obiectivele tale.</Card>
          <Card title="Respect reciproc">Alegem clienții alături de care putem construi o relație solidă și productivă.</Card>
        </CardGrid>
      </Section>

      <Section title="Ce facem azi" intro="Am pornit de la consultanță în marketing digital și am adăugat produse proprii bazate pe AI.">
        <CardGrid cols={2}>
          <Card title="Consultanță" href="/servicii">SEO, social media, marketing digital și distribuție de materiale promoționale.</Card>
          <Card title="Produse" href="/preturi" cta="Vezi prețurile">Meniuri digitale QR cu video AI, Studio de promovare și monitorizare SEO.</Card>
        </CardGrid>
      </Section>

      <CtaBand title="Începem cu o discuție" text="Spune-ne ce ai nevoie și vedem cum te putem ajuta.">
        <LightButton href="/contact">Contact</LightButton>
        <LightButton href="/seo">Audit SEO gratuit</LightButton>
      </CtaBand>
    </PageShell>
  );
}
