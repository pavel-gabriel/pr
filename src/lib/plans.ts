import type { Plan } from "./types";

/**
 * Configurația planurilor. Prețurile afișate sunt orientative — sursa de
 * adevăr pentru încasări sunt Price ID-urile din Stripe (.env).
 */
export const PLANS: Record<
  Plan,
  {
    name: string;
    monthlyPriceRon: number | null;
    videosPerMonth: number;
    textsPerMonth: number;
    description: string;
  }
> = {
  trial: {
    name: "Trial",
    monthlyPriceRon: null,
    videosPerMonth: 3,
    textsPerMonth: 10,
    description: "14 zile gratuit — meniu complet și 3 clipuri video AI de probă.",
  },
  start: {
    name: "Start",
    monthlyPriceRon: 149,
    videosPerMonth: 10,
    textsPerMonth: 50,
    description:
      "Meniu digital QR nelimitat + 10 clipuri video AI pe lună pentru preparatele tale.",
  },
  pro: {
    name: "Pro",
    monthlyPriceRon: 249,
    videosPerMonth: 30,
    textsPerMonth: 200,
    description:
      "30 de clipuri video AI pe lună, export vertical 9:16 pentru social media și branding avansat.",
  },
};

/** Câte generări video mai are un restaurant în luna curentă. */
export function videosRemaining(plan: Plan, usedThisMonth: number): number {
  return Math.max(0, PLANS[plan].videosPerMonth - usedThisMonth);
}

// ── Corespondența Stripe: Price ID ↔ plan (un singur loc) ─────────────────

/** Planurile plătite care au un Price ID în Stripe. */
export type PaidPlan = "start" | "pro";

/** Price ID-ul Stripe al unui plan plătit (din .env). */
export function stripePriceIdForPlan(plan: PaidPlan): string | undefined {
  return plan === "start"
    ? process.env.STRIPE_PRICE_START
    : process.env.STRIPE_PRICE_PRO;
}

/**
 * Planul corespunzător unui Price ID Stripe, sau null dacă nu e un preț de
 * plan (ex. taxa de configurare). Sursa de adevăr pentru planul unui
 * abonament — metadata de la checkout se învechește la schimbarea planului.
 */
export function planForStripePriceId(priceId: string | null | undefined): PaidPlan | null {
  if (!priceId) return null;
  if (priceId === process.env.STRIPE_PRICE_START) return "start";
  if (priceId === process.env.STRIPE_PRICE_PRO) return "pro";
  return null;
}


// ── Linii de business (pentru încadrarea pe coduri CAEN) ──────────────────

/**
 * Platforma vinde trei lucruri cu substanță economică diferită, iar asta
 * contează pentru încadrarea pe coduri CAEN și pentru contabilitate:
 *
 *  - `publicitate` — creație publicitară: texte, afișe, clipuri, audit și
 *    monitorizare SEO, servicii de agenție. Asta e chiar miezul codului 7311.
 *  - `software`    — închiriere de software: meniul digital QR, pe care
 *    clientul îl administrează singur. Venitul e chirie, nu onorariu.
 *  - `portal`      — operarea unui portal web propriu și vânzarea de
 *    poziționare în el (planul „Promovat" din director).
 *  - `mixt`        — un produs care le combină (vezi abonamentul mai jos).
 *
 * Eticheta merge în metadata Stripe la fiecare plată, ca veniturile să poată
 * fi separate pe linii fără să fie nevoie de reconstituire manuală.
 */
export const BUSINESS_LINES = {
  publicitate: "Creație publicitară",
  software: "Închiriere software (SaaS)",
  portal: "Portal web și plasare plătită",
  mixt: "Mixt (software + publicitate)",
} as const;

export type BusinessLine = keyof typeof BUSINESS_LINES;

/**
 * Abonamentul platformei e deliberat marcat `mixt`: include și accesul la
 * meniul digital (software), și generarea de clipuri și texte de promovare
 * (publicitate). La o eventuală separare pe coduri CAEN, el e produsul care
 * va trebui discutat cu contabilul, nu celelalte.
 */
export const BUSINESS_LINE_BY_PRODUCT = {
  abonament_platforma: "mixt",
  taxa_setup: "publicitate",
  seo_raport_unic: "publicitate",
  seo_monitorizare: "publicitate",
  director_promovat: "portal",
} as const satisfies Record<string, BusinessLine>;

// ── Zona de vânzare ───────────────────────────────────────────────────────

/**
 * Deocamdată vindem doar clienților cu sediul în România.
 *
 * Motivul e fiscal, nu tehnic: un client dintr-un alt stat UE atrage TVA-ul
 * din țara lui, plafonul OSS și obligația de a dovedi locul clientului.
 * Până când asta e clarificată cu contabilul, colectăm adresa de facturare
 * la plată (dovada locului) și refuzăm activarea pentru alte țări.
 */
export const SELLING_COUNTRY = "RO";
