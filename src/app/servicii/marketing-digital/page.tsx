import { pageMetadata } from "@/lib/site";
import {
  PageShell, Hero, ButtonLink, Section, Card, CardGrid, CtaBand, LightButton,
} from "@/components/marketing/shell";

export const metadata = pageMetadata({
  title: "Marketing digital și distribuție de materiale promoționale",
  description:
    "Strategii de marketing digital adaptate afacerii tale și distribuție de materiale promoționale în cutii poștale, stradal sau ca mostre.",
  path: "/servicii/marketing-digital",
});

export default function MarketingDigitalPage() {
  return (
    <PageShell>
      <Hero
        eyebrow="Marketing digital"
        title="Promovare online care aduce rezultate"
        lead="Creăm strategii adaptate profilului și domeniului tău, iar echipa noastră le transformă în realitate."
      >
        <ButtonLink href="/contact">Cere o ofertă</ButtonLink>
        <ButtonLink href="/seo" variant="secondary">Audit SEO gratuit</ButtonLink>
      </Hero>

      <Section title="Avantajele marketingului digital">
        <CardGrid>
          <Card title="Publicul țintă, direct">Nu mai pierzi timp căutând clienți: ajungi la cei potriviți.</Card>
          <Card title="Rezultate măsurabile">Vezi exact impactul campaniilor și optimizezi în timp real.</Card>
          <Card title="Încredere și reputație">Construiești o reputație solidă online.</Card>
          <Card title="Rețele sociale">Facebook, Instagram sau TikTok devin ambasadorii brandului tău.</Card>
          <Card title="Acoperire largă">Ajungi la clienți din orice zonă, în câteva clicuri.</Card>
          <Card title="Vânzări mai mari">O strategie bună se vede în vânzări.</Card>
        </CardGrid>
      </Section>

      <Section title="Distribuție de materiale promoționale" intro="O metodă directă și țintită de a-ți prezenta produsele exact publicului potrivit.">
        <CardGrid>
          <Card title="În cutii poștale sau pe clanțe">
            Acoperă arii extinse, iar informația ajunge rapid la un public larg. Ideal în zona de influență
            a magazinului, pentru promovarea ofertelor.
          </Card>
          <Card title="Stradal, prin înmânare sau pe parbrize">
            Măsori date în timp real și alegi grupul țintă după vârstă, sex sau statut. Primești feedback direct din teren.
          </Card>
          <Card title="Livrarea mostrelor promoționale">
            Livrare verificabilă, cu semnătură și raport zilnic al produselor predate, către birouri și instituții.
          </Card>
        </CardGrid>
      </Section>

      <CtaBand title="Hai să lucrăm împreună" text="Îți pregătim o ofertă potrivită pentru bugetul și obiectivele tale.">
        <LightButton href="/contact">Contactează-ne</LightButton>
        <LightButton href="/servicii">Toate serviciile</LightButton>
      </CtaBand>
    </PageShell>
  );
}
