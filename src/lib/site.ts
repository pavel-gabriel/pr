import type { Metadata } from "next";

export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000").replace(/\/$/, "");
}

export const COMPANY = {
  name: "FTF Consulting",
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
  return {
    "@context": "https://schema.org",
    "@type": "ProfessionalService",
    name: COMPANY.name,
    url: siteUrl(),
    email: COMPANY.email,
    telephone: COMPANY.phone,
    areaServed: { "@type": "Country", name: "România" },
    availableLanguage: "ro",
    sameAs: [COMPANY.facebook],
    description:
      "Meniuri digitale QR cu video AI, Studio de promovare, audit și monitorizare SEO, social media și marketing digital pentru afaceri locale.",
  };
}
