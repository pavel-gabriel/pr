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
