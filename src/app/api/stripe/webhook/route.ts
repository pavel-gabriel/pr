import { NextResponse, after } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { planForStripePriceId, type PaidPlan } from "@/lib/plans";
import { generateMonitorReport, type SeoMonitor } from "@/lib/seo/monitor";

// Raportul SEO plătit se generează în fundal (after) după răspunsul către
// Stripe; durata maximă a funcției acoperă și acea muncă.
export const maxDuration = 300;

/** Statusuri în care abonamentul dă dreptul la planul plătit. */
const ACTIVE_STATUSES = ["active", "trialing"];

/** Eroare de bază de date: webhook-ul răspunde 5xx, ca Stripe să reîncerce. */
class WebhookDbError extends Error {}

/** Aruncă dacă interogarea a returnat o eroare; altfel întoarce datele. */
function must<T>(
  result: { data: T; error: { message: string } | null },
  context: string
): T {
  if (result.error) {
    throw new WebhookDbError(`${context}: ${result.error.message}`);
  }
  return result.data;
}

/**
 * Planul unui abonament, din Price ID-ul real al itemilor (sursa de adevăr —
 * se schimbă odată cu upgrade-ul/downgrade-ul). Metadata de la checkout e
 * doar fallback, pentru că se învechește.
 */
function planFromSubscription(sub: Stripe.Subscription): PaidPlan {
  for (const item of sub.items.data) {
    const plan = planForStripePriceId(item.price.id);
    if (plan) return plan;
  }
  const fromMetadata = sub.metadata?.plan;
  if (fromMetadata === "pro" || fromMetadata === "start") return fromMetadata;
  console.error(
    "Abonament Stripe cu preț necunoscut și fără metadata.plan — folosesc planul Start",
    sub.id
  );
  return "start";
}

function customerId(sub: Stripe.Subscription): string {
  return typeof sub.customer === "string" ? sub.customer : sub.customer.id;
}

/**
 * Webhook Stripe — sincronizează abonamentele și planul restaurantului.
 * Configurare: dashboard Stripe → Webhooks → endpoint /api/stripe/webhook cu
 * evenimentele customer.subscription.created / updated / deleted și
 * checkout.session.completed.
 *
 * Semantica de răspuns: 200 pentru evenimentele procesate sau ignorate
 * intenționat; 5xx la orice eroare de bază de date sau de Stripe API, ca
 * Stripe să reîncerce livrarea.
 */
export async function POST(request: Request) {
  const secret = process.env.STRIPE_WEBHOOK_SECRET;
  if (!secret) {
    return NextResponse.json({ error: "Webhook neconfigurat" }, { status: 503 });
  }

  const signature = request.headers.get("stripe-signature");
  if (!signature) {
    return NextResponse.json({ error: "Semnătură lipsă" }, { status: 400 });
  }

  const stripe = getStripe();
  let event: Stripe.Event;
  try {
    event = await stripe.webhooks.constructEventAsync(
      await request.text(),
      signature,
      secret
    );
  } catch {
    return NextResponse.json({ error: "Semnătură invalidă" }, { status: 400 });
  }

  const admin = createAdminClient();
  // Momentul evenimentului (secunde → ISO): reperul pentru ordonare.
  const eventTime = new Date(event.created * 1000).toISOString();

  /**
   * Pornește generarea raportului SEO în fundal, pentru un monitor plătit care
   * nu are încă niciun raport. Idempotent: generateMonitorReport revendică
   * runda printr-un UPDATE condiționat, deci redelivery-urile nu duplică.
   */
  function scheduleFirstMonitorReport(monitorId: string) {
    after(async () => {
      try {
        const { data, error } = await admin
          .from("seo_monitors")
          .select("*")
          .eq("id", monitorId)
          .maybeSingle();
        if (error || !data) return;
        const monitor = data as SeoMonitor;
        if (monitor.status !== "active" || monitor.last_report_at) return;
        await generateMonitorReport(monitor);
      } catch (e) {
        // Rămâne în coada cron-ului (last_report_at e null) — se reia acolo.
        console.error("Generarea raportului SEO a eșuat", monitorId, e);
      }
    });
  }

  /** Abonamentele de monitorizare SEO (metadata.kind = seo_monitor). */
  async function syncSeoMonitorSub(sub: Stripe.Subscription) {
    const monitorId = sub.metadata?.monitor_id;
    if (!monitorId) return;
    const periodEnd = sub.items.data[0]?.current_period_end;
    const active = ACTIVE_STATUSES.includes(sub.status);
    must(
      await admin
        .from("seo_monitors")
        .update({
          status: active ? "active" : "canceled",
          stripe_customer_id: customerId(sub),
          stripe_subscription_id: sub.id,
          paid_until: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
        })
        .eq("id", monitorId)
        .select("id"),
      "seo_monitors update"
    );
    if (active) scheduleFirstMonitorReport(monitorId);
  }

  /**
   * Recalculează planul restaurantului din TOATE abonamentele lui: rămâne pe
   * plan plătit cât timp există măcar un abonament activ/în trial (altfel
   * anularea vechiului abonament după o schimbare de plan l-ar retrograda
   * deși clientul plătește pe cel nou). Dacă baza noastră nu vede niciunul,
   * verificăm și în Stripe — evenimentul abonamentului nou poate fi încă în
   * drum.
   */
  async function recomputeRestaurantPlan(restaurantId: string) {
    const rows =
      must(
        await admin
          .from("subscriptions")
          .select("plan, status, stripe_customer_id, created_at")
          .eq("restaurant_id", restaurantId)
          .order("created_at", { ascending: false }),
        "subscriptions select"
      ) ?? [];

    let plan: PaidPlan | null =
      rows.find((r) => ACTIVE_STATUSES.includes(r.status))?.plan ?? null;

    if (!plan) {
      const customers = new Set(
        rows.map((r) => r.stripe_customer_id).filter((id): id is string => Boolean(id))
      );
      for (const customer of customers) {
        const subs = await stripe.subscriptions.list({
          customer,
          status: "all",
          limit: 100,
        });
        const other = subs.data.find(
          (s) =>
            s.metadata?.kind !== "seo_monitor" &&
            s.metadata?.restaurant_id === restaurantId &&
            ACTIVE_STATUSES.includes(s.status)
        );
        if (other) {
          plan = planFromSubscription(other);
          break;
        }
      }
    }

    // Activ sau în trial → planul plătit; altfel înapoi pe trial (limitat).
    must(
      await admin
        .from("restaurants")
        .update({ plan: plan ?? "trial" })
        .eq("id", restaurantId)
        .select("id"),
      "restaurants update"
    );
  }

  /**
   * Scrie oglinda abonamentului doar dacă evenimentul nu e depășit: Stripe nu
   * garantează ordinea, iar un `updated` vechi nu are voie să suprascrie o
   * stare mai nouă. Reperul e `updated_at`, stocat ca momentul evenimentului.
   */
  async function syncSubscription(initial: Stripe.Subscription) {
    if (initial.metadata?.kind === "seo_monitor") {
      return syncSeoMonitorSub(initial);
    }
    let sub = initial;

    const existing = must(
      await admin
        .from("subscriptions")
        .select("restaurant_id, updated_at")
        .eq("stripe_subscription_id", sub.id)
        .maybeSingle(),
      "subscriptions select"
    );

    const restaurantId = sub.metadata?.restaurant_id ?? existing?.restaurant_id;
    if (!restaurantId) return; // abonament care nu ține de aplicație — ignorat

    if (existing) {
      const storedAt = new Date(existing.updated_at).getTime();
      const eventAt = new Date(eventTime).getTime();
      if (storedAt > eventAt) return; // eveniment depășit — ignorat
      if (storedAt === eventAt) {
        // Aceeași secundă: ordinea nu se poate deduce din timestamp-uri, așa
        // că luăm starea curentă direct din Stripe.
        sub = await stripe.subscriptions.retrieve(sub.id);
      }
    }

    const periodEnd = sub.items.data[0]?.current_period_end;
    const row = {
      restaurant_id: restaurantId,
      stripe_customer_id: customerId(sub),
      stripe_subscription_id: sub.id,
      plan: planFromSubscription(sub),
      status: sub.status,
      current_period_end: periodEnd ? new Date(periodEnd * 1000).toISOString() : null,
      updated_at: eventTime,
    };

    let written = false;
    for (let attempt = 0; attempt < 2 && !written; attempt++) {
      const current = must(
        await admin
          .from("subscriptions")
          .select("id")
          .eq("stripe_subscription_id", sub.id)
          .maybeSingle(),
        "subscriptions select"
      );
      if (!current) {
        const { error } = await admin.from("subscriptions").insert(row);
        if (!error) {
          written = true;
        } else if (error.code !== "23505") {
          throw new WebhookDbError(`subscriptions insert: ${error.message}`);
        }
        // 23505: o livrare concurentă a inserat între timp → reluăm ca update.
        continue;
      }
      // UPDATE condiționat: dacă între timp a scris un eveniment mai nou,
      // niciun rând nu se potrivește și evenimentul curent e depășit.
      const updated =
        must(
          await admin
            .from("subscriptions")
            .update(row)
            .eq("stripe_subscription_id", sub.id)
            .lte("updated_at", eventTime)
            .select("id"),
          "subscriptions update"
        ) ?? [];
      if (updated.length === 0) return; // depășit de un eveniment mai nou
      written = true;
    }
    if (!written) {
      throw new WebhookDbError("subscriptions: scrierea concurentă nu s-a stabilizat");
    }

    await recomputeRestaurantPlan(restaurantId);
  }

  async function handleEvent() {
    switch (event.type) {
      case "customer.subscription.created":
      case "customer.subscription.updated":
      case "customer.subscription.deleted":
        await syncSubscription(event.data.object);
        break;
      case "checkout.session.completed": {
        const session = event.data.object;
        // Plata unică pentru un raport SEO la cerere → monitorul devine activ
        // (UPDATE condiționat: doar din pending_payment) și raportul se
        // generează în fundal, o singură dată (revendicare atomică în
        // generateMonitorReport).
        if (
          session.metadata?.kind === "seo_monitor" &&
          session.mode === "payment" &&
          session.payment_status === "paid"
        ) {
          const monitorId = session.metadata.monitor_id;
          must(
            await admin
              .from("seo_monitors")
              .update({
                status: "active",
                stripe_customer_id:
                  typeof session.customer === "string" ? session.customer : null,
              })
              .eq("id", monitorId)
              .eq("status", "pending_payment")
              .select("id"),
            "seo_monitors update"
          );
          // Și la redelivery: dacă raportul există deja, revendicarea
          // condiționată nu mai lasă nimic de făcut.
          scheduleFirstMonitorReport(monitorId);
        }
        if (session.subscription) {
          const sub = await stripe.subscriptions.retrieve(
            typeof session.subscription === "string"
              ? session.subscription
              : session.subscription.id
          );
          await syncSubscription(sub);
        }
        break;
      }
      default:
        // Evenimente ignorate intenționat — 200, ca Stripe să nu reîncerce.
        break;
    }
  }

  try {
    await handleEvent();
  } catch (e) {
    // Eroare de DB / Stripe API: 5xx → Stripe reîncearcă livrarea.
    console.error("Webhook Stripe eșuat", event.id, event.type, e);
    return NextResponse.json({ error: "Procesare eșuată" }, { status: 500 });
  }

  return NextResponse.json({ received: true });
}
