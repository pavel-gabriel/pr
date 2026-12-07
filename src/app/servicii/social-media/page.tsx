import { pageMetadata } from "@/lib/site";
import {
  PageShell, Hero, ButtonLink, Section, Card, CardGrid, CtaBand, LightButton,
} from "@/components/marketing/shell";

export const metadata = pageMetadata({
  title: "Social media marketing — conținut și administrare",
  description:
    "Creare de conținut, administrarea conturilor și monitorizarea brandului pe Facebook, Instagram și alte rețele. Plus Studio de promovare cu AI.",
  path: "/servicii/social-media",
});

export default function SocialMediaPage() {
  return (
    <PageShell>
      <Hero
        eyebrow="Social media marketing"
        title="Conexiuni autentice cu clienții tăi"
        lead="Amplificăm vizibilitatea brandului și atragem clienți noi prin platformele de socializare."
      >
        <ButtonLink href="/contact">Cere o ofertă</ButtonLink>
        <ButtonLink href="/preturi" variant="secondary">Vezi Studio de promovare</ButtonLink>
      </Hero>

      <Section title="Ce facem pentru tine">
        <CardGrid>
          <Card title="Brand monitoring">
            Monitorizăm și îmbunătățim reputația afacerii și analizăm cum este perceput brandul de public.
          </Card>
          <Card title="Social media content">
            Conținut de calitate pentru Facebook, Instagram, LinkedIn sau Pinterest, adaptat obiectivelor tale.
          </Card>
          <Card title="Social media management">
            Dezvoltăm profiluri cu estetică îngrijită și administrăm conturile, interacționând cu publicul.
          </Card>
        </CardGrid>
      </Section>

      <Section title="Fă-o singur, cu Studio de promovare" intro="Dacă preferi să controlezi tu conținutul, Studio îți dă uneltele.">
        <CardGrid>
          <Card title="Postări și calendar">Texte de postări generate cu AI și un calendar de conținut.</Card>
          <Card title="Campanii și Reels">Campanii de sezon și scripturi pentru Reels.</Card>
          <Card title="Recenzii și afișe">Răspunsuri la recenzii și afișe gata de printat.</Card>
        </CardGrid>
      </Section>

      <CtaBand title="Vrei o prezență online coerentă?" text="Spune-ne despre afacerea ta și îți propunem un plan.">
        <LightButton href="/contact">Contactează-ne</LightButton>
        <LightButton href="/preturi">Vezi prețurile</LightButton>
      </CtaBand>
    </PageShell>
  );
}
