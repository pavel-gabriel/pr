import type { Metadata } from "next";

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}

/** Text afișat cât timp o dată de identificare a firmei nu e completată în .env. */
export const DE_COMPLETAT = "(de completat)";

/** Valoare din variabilă de mediu sau textul de rezervă, ca lipsa să sară în ochi. */
function envOrPlaceholder(value: string | undefined): string {
  const v = value?.trim();
  return v ? v : DE_COMPLETAT;
}

export const COMPANY = {
  name: "FTF Consulting",
  // Date de identificare cerute de legea comerțului electronic. Se completează
  // în .env (NEXT_PUBLIC_*); până atunci apare „(de completat)” în footer.
  cui: envOrPlaceholder(process.env.NEXT_PUBLIC_COMPANY_CUI),
  regCom: envOrPlaceholder(process.env.NEXT_PUBLIC_COMPANY_REGCOM),
  address: envOrPlaceholder(process.env.NEXT_PUBLIC_COMPANY_ADDRESS),
  email: "contact@ftfconsulting.ro",
  phone: "+40785727041",
  phoneDisplay: "0785 727 041",
  facebook: "https://www.facebook.com/people/FTF-Consulting/61566751212163/",
} as const;

/** Metadate per pagină: titlu și descriere distincte, canonical și Open Graph. */
export function pageMetadata(opts: {
  title: string;
  description: string;
  path: string;
  absoluteTitle?: boolean;
}): Metadata {
  const url = `${siteUrl()}${opts.path === "/" ? "" : opts.path}`;
  const fullTitle = opts.absoluteTitle ? opts.title : `${opts.title} | ${COMPANY.name}`;
  return {
    title: opts.absoluteTitle ? { absolute: opts.title } : opts.title,
    description: opts.description,
    alternates: { canonical: url },
    openGraph: {
      type: "website",
      locale: "ro_RO",
      siteName: COMPANY.name,
      title: fullTitle,
      description: opts.description,
      url,
    },
  };
}

/** Bloc JSON-LD ProfessionalService pentru FTF Consulting. */
export function organizationJsonLd() {
  // Datele firmei intră în JSON-LD doar când sunt completate — nu publicăm
  // textul de rezervă în datele structurate.
  const filled = (v: string) => (v === DE_COMPLETAT ? undefined : v);
  const cui = filled(COMPANY.cui);
  const address = filled(COMPANY.address);
  return {
    "@context": "https://schema.org",
    "@type": "ProfessionalService",
    name: COMPANY.name,
    url: siteUrl(),
    email: COMPANY.email,
    telephone: COMPANY.phone,
    ...(cui ? { taxID: cui } : {}),
    ...(address
      ? { address: { "@type": "PostalAddress", streetAddress: address, addressCountry: "RO" } }
      : {}),
    areaServed: { "@type": "Country", name: "România" },
    availableLanguage: "ro",
    sameAs: [COMPANY.facebook],
    description:
      "Meniuri digitale QR cu video AI, Studio de promovare, audit și monitorizare SEO, social media și marketing digital pentru afaceri locale.",
  };
}
