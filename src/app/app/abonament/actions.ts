"use server";

import { redirect } from "next/navigation";
import type Stripe from "stripe";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { getStripe, isStripeConfigured } from "@/lib/stripe";
import { PLANS, planForStripePriceId, stripePriceIdForPlan, BUSINESS_LINE_BY_PRODUCT } from "@/lib/plans";
import { getOwnedRestaurant } from "../actions";

/** Zile de probă gratuită — se acordă o singură dată per client. */
const TRIAL_DAYS = 14;

/** Statusuri în care abonamentul încă există și se facturează. */
const LIVE_STATUSES = ["active", "trialing", "past_due", "unpaid"];

function billingError(message: string): never {
  redirect(`/app/abonament?error=${encodeURIComponent(message)}`);
}

/**
 * Starea abonamentelor Stripe ale acestui client, citită direct din Stripe
 * (sursa de adevăr — webhook-ul poate fi în urmă):
 *  - `live`: abonamentul curent al restaurantului (activ/în trial/restant);
 *  - `hadTrial`: clientul a avut vreodată o perioadă de probă;
 *  - `hadAnySub`: a existat vreodată un abonament (pentru taxa de configurare).
 * Căutăm după customer-ii din baza noastră ȘI după emailul contului, ca un
 * restaurant șters și recreat să nu reseteze trial-ul.
 */
async function loadSubscriptionState(
  stripe: ReturnType<typeof getStripe>,
  restaurantId: string,
  customerIds: string[],
  email: string | undefined
) {
  const ids = new Set(customerIds);
  if (email) {
    const byEmail = await stripe.customers.list({ email, limit: 10 });
    for (const customer of byEmail.data) ids.add(customer.id);
  }

  let live: Stripe.Subscription | null = null;
  let hadTrial = false;
  let hadAnySub = false;
  for (const customer of ids) {
    const subs = await stripe.subscriptions.list({
      customer,
      status: "all",
      limit: 100,
    });
    for (const sub of subs.data) {
      // Abonamentele de monitorizare SEO nu țin de restaurant.
      if (sub.metadata?.kind === "seo_monitor") continue;
      hadAnySub = true;
      if (sub.trial_start) hadTrial = true;
      if (
        sub.metadata?.restaurant_id === restaurantId &&
        LIVE_STATUSES.includes(sub.status) &&
        !live
      ) {
        live = sub;
      }
    }
  }
  return { live, hadTrial, hadAnySub };
}

export async function startCheckout(formData: FormData) {
  const restaurant = await getOwnedRestaurant();
  if (!restaurant) redirect("/app");

  if (!isStripeConfigured()) {
    billingError("Plățile nu sunt configurate.");
  }

  const plan = String(formData.get("plan"));
  if (plan !== "start" && plan !== "pro") {
    billingError("Plan necunoscut.");
  }
  const priceId = stripePriceIdForPlan(plan);
  if (!priceId) billingError("Plățile nu sunt configurate.");

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=/app/abonament");

  const stripe = getStripe();
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL!;
  const admin = createAdminClient();

  // Abonamentele deja înregistrate pentru restaurantele contului (nu doar
  // pentru cel curent) — ca să recunoaștem un client care revine.
  const { data: ownedRestaurants, error: ownedError } = await admin
    .from("restaurants")
    .select("id")
    .eq("owner_id", user.id);
  if (ownedError) billingError("Nu am putut verifica abonamentul. Încearcă din nou.");

  const { data: priorRows, error: priorError } = await admin
    .from("subscriptions")
    .select("stripe_customer_id, created_at")
    .in(
      "restaurant_id",
      (ownedRestaurants ?? []).map((r) => r.id)
    )
    .order("created_at", { ascending: false });
  if (priorError) billingError("Nu am putut verifica abonamentul. Încearcă din nou.");

  const customerIds = Array.from(
    new Set(
      (priorRows ?? [])
        .map((r) => r.stripe_customer_id)
        .filter((id): id is string => Boolean(id))
    )
  );

  let state: Awaited<ReturnType<typeof loadSubscriptionState>> | null = null;
  try {
    state = await loadSubscriptionState(stripe, restaurant.id, customerIds, user.email);
  } catch {
    state = null;
  }
  if (!state) billingError("Nu am putut verifica abonamentul la Stripe. Încearcă din nou.");

  // ── Schimbare de plan: se modifică abonamentul existent ────────────────
  // Un Checkout nou ar crea un al doilea abonament (dublă facturare, iar la
  // anularea celui vechi webhook-ul ar retrograda restaurantul).
  if (state.live) {
    const live = state.live;
    if (live.status === "past_due" || live.status === "unpaid") {
      billingError(
        "Abonamentul are o plată restantă. Actualizează metoda de plată din „Gestionează plata” înainte de a schimba planul."
      );
    }
    const item =
      live.items.data.find((i) => planForStripePriceId(i.price.id)) ??
      live.items.data[0];
    if (!item) billingError("Abonamentul curent nu poate fi modificat. Scrie-ne la contact@ftfconsulting.ro.");
    if (item.price.id === priceId) {
      billingError(`Ai deja planul ${PLANS[plan].name}.`);
    }

    let updateFailed = false;
    try {
      await stripe.subscriptions.update(live.id, {
        items: [{ id: item.id, price: priceId }],
        proration_behavior: "create_prorations",
        metadata: { restaurant_id: restaurant.id, plan },
      });
    } catch {
      updateFailed = true;
    }
    if (updateFailed) {
      billingError("Nu am putut schimba planul. Încearcă din nou sau scrie-ne la contact@ftfconsulting.ro.");
    }
    // Planul în aplicație se actualizează din webhook (customer.subscription.updated).
    redirect("/app/abonament?success=1");
  }

  // ── Abonament nou ──────────────────────────────────────────────────────
  const setupPrice = process.env.STRIPE_PRICE_SETUP;
  // Taxa de configurare și proba gratuită se acordă o singură dată.
  const isReturning = state.hadAnySub || (priorRows ?? []).length > 0;
  const grantTrial = !state.hadTrial && !isReturning && restaurant.plan === "trial";
  // Mereu cu un customer Stripe al nostru: fără el sesiunile deschise nu pot fi
  // găsite (Checkout cu doar `customer_email` nu are customer până la plată).
  // Cheia de idempotență face ca două cereri simultane să primească același
  // customer, nu doi.
  let customerId = customerIds[0];
  if (!customerId) {
    try {
      const created = await stripe.customers.create(
        { email: user.email, metadata: { owner_id: user.id } },
        { idempotencyKey: `aditie-customer-${user.id}` }
      );
      customerId = created.id;
    } catch {
      billingError("Nu am putut deschide plata. Încearcă din nou.");
    }
  }

  // Sesiuni Checkout deja deschise pentru acest restaurant: dacă e pentru
  // același plan o refolosim, altfel o expirăm — așa două sesiuni nu pot fi
  // plătite amândouă și nu apar două abonamente.
  let reuseUrl: string | null = null;
  try {
    const open = await stripe.checkout.sessions.list({
      customer: customerId,
      status: "open",
      limit: 100,
    });
    for (const s of open.data) {
      if (s.mode !== "subscription" || s.metadata?.restaurant_id !== restaurant.id) continue;
      if (s.metadata?.plan === plan && s.url && !reuseUrl) {
        reuseUrl = s.url;
      } else {
        await stripe.checkout.sessions.expire(s.id);
      }
    }
  } catch {
    billingError("Nu am putut verifica plățile în curs. Încearcă din nou.");
  }
  if (reuseUrl) redirect(reuseUrl);

  // `business_line` ajunge în metadata ca veniturile să poată fi separate pe
  // linii (vezi BUSINESS_LINES în src/lib/plans.ts). Abonamentul e `mixt`:
  // include și software, și creație publicitară.
  const businessLine = BUSINESS_LINE_BY_PRODUCT.abonament_platforma;

  const sessionParams: Stripe.Checkout.SessionCreateParams = {
    mode: "subscription",
    customer: customerId,
    line_items: [
      { price: priceId, quantity: 1 },
      ...(setupPrice && !isReturning ? [{ price: setupPrice, quantity: 1 }] : []),
    ],
    // Obligatorie: adresa de facturare e dovada locului clientului, de care
    // depinde tratamentul TVA. Fără ea nu putem nici verifica țara, nici
    // justifica regimul aplicat.
    billing_address_collection: "required",
    subscription_data: {
      trial_period_days: grantTrial ? TRIAL_DAYS : undefined,
      metadata: { restaurant_id: restaurant.id, plan, business_line: businessLine },
    },
    metadata: { restaurant_id: restaurant.id, plan, business_line: businessLine },
    success_url: `${siteUrl}/app/abonament?success=1`,
    cancel_url: `${siteUrl}/app/abonament`,
    locale: "ro",
  };

  // Cheie de idempotență pe fereastră de 10 minute: două cereri simultane
  // pentru același plan primesc aceeași sesiune, nu două.
  const bucket = Math.floor(Date.now() / (10 * 60 * 1000));
  const idempotencyKey = `aditie-checkout-${restaurant.id}-${plan}-${grantTrial ? "t" : "n"}-${isReturning ? "r" : "f"}-${bucket}`;
  let session: Stripe.Checkout.Session;
  try {
    session = await stripe.checkout.sessions.create(sessionParams, { idempotencyKey });
  } catch {
    billingError("Nu am putut deschide plata. Încearcă din nou.");
  }
  if (!session.url) billingError("Nu am putut deschide plata. Încearcă din nou.");

  redirect(session.url);
}

/** Portalul Stripe — clientul își gestionează singur plata/anularea. */
export async function openBillingPortal() {
  const restaurant = await getOwnedRestaurant();
  if (!restaurant) redirect("/app");
  if (!isStripeConfigured()) {
    redirect(`/app/abonament?error=${encodeURIComponent("Plățile nu sunt configurate.")}`);
  }

  const supabase = await createClient();
  const { data: subscription, error: subscriptionError } = await supabase
    .from("subscriptions")
    .select("stripe_customer_id")
    .eq("restaurant_id", restaurant.id)
    .not("stripe_customer_id", "is", null)
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  if (subscriptionError) {
    redirect(
      `/app/abonament?error=${encodeURIComponent("Nu am putut citi abonamentul. Încearcă din nou.")}`
    );
  }
  if (!subscription?.stripe_customer_id) {
    redirect(
      `/app/abonament?error=${encodeURIComponent("Nu există încă un abonament plătit pentru acest cont.")}`
    );
  }

  const stripe = getStripe();
  const portal = await stripe.billingPortal.sessions.create({
    customer: subscription.stripe_customer_id,
    return_url: `${process.env.NEXT_PUBLIC_SITE_URL}/app/abonament`,
  });

  redirect(portal.url);
}
