import { NextResponse, after } from "next/server";
import type Stripe from "stripe";
import { getStripe } from "@/lib/stripe";
import { createAdminClient } from "@/lib/supabase/admin";
import { planForStripePriceId, SELLING_COUNTRY, type PaidPlan } from "@/lib/plans";
import { sendAdminEmail } from "@/lib/email";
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
 * evenimentele customer.subscription.created / updated / deleted,
 * checkout.session.completed, checkout.session.async_payment_succeeded și
 * checkout.session.async_payment_failed.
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
  /**
   * Țara clientului, din adresa de facturare colectată la checkout.
   * `null` dacă nu o știm încă (de exemplu un trial fără adresă).
   */
  async function customerCountry(id: string | null): Promise<string | null> {
    if (!id) return null;
    try {
      const customer = await stripe.customers.retrieve(id);
      if (customer.deleted) return null;
      return customer.address?.country ?? null;
    } catch {
      return null; // nu blocăm activarea pentru o eroare de rețea
    }
  }

  /**
   * Poartă fiscală: deocamdată vindem doar în România (vezi SELLING_COUNTRY).
   * Un client dintr-un alt stat atrage TVA-ul din țara lui și plafonul OSS,
   * iar noi nu avem încă acel regim pus la punct — așa că nu activăm planul
   * plătit și anunțăm administratorul, ca plata să poată fi restituită.
   *
   * Blocăm DOAR când țara e cunoscută și diferită. O țară necunoscută nu
   * oprește activarea: altfel orice client fără adresă completată ar fi
   * refuzat pe nedrept.
   */
  async function blockedByCountry(
    stripeCustomerId: string | null,
    context: string
  ): Promise<boolean> {
    const country = await customerCountry(stripeCustomerId);
    if (!country || country === SELLING_COUNTRY) return false;
    console.error(
      `[stripe] client din afara zonei de vânzare: ${country} (${context})`
    );
    try {
      await sendAdminEmail(
        `Plată dintr-o țară neacoperită: ${country}`,
        [
          `Un client cu adresa de facturare în ${country} a plătit pentru ${context}.`,
          "",
          "Planul plătit NU a fost activat, pentru că vindem deocamdată doar",
          "clienților cu sediul în România (TVA în țara clientului / OSS).",
          "",
          "De făcut: restituie plata din Stripe sau clarifică regimul cu",
          "contabilul înainte de a activa manual.",
          `Client Stripe: ${stripeCustomerId ?? "necunoscut"}`,
        ].join("\n")
      );
    } catch {
      // Emailul e secundar; refuzul activării s-a produs oricum.
    }
    return true;
  }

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
   * Regula anti-dublură: un restaurant are cel mult UN abonament viu. Dacă
   * există mai multe (două sesiuni Checkout plătite), PĂSTRĂM CEL MAI VECHI
   * (după `created` din Stripe, apoi după id, ca să fie determinist) și le
   * anulăm pe celelalte, rambursând plata deja încasată pe ele. Întoarce true
   * dacă `sub` e una dintre cele anulate (nu se mai oglindește în baza noastră).
   */
  async function resolveDuplicateSubscriptions(
    sub: Stripe.Subscription,
    restaurantId: string
  ): Promise<boolean> {
    const rows =
      must(
        await admin
          .from("subscriptions")
          .select("stripe_customer_id")
          .eq("restaurant_id", restaurantId),
        "subscriptions select"
      ) ?? [];
    const customers = new Set<string>([customerId(sub)]);
    for (const r of rows) if (r.stripe_customer_id) customers.add(r.stripe_customer_id);

    const live = new Map<string, Stripe.Subscription>();
    live.set(sub.id, sub);
    for (const customer of customers) {
      const subs = await stripe.subscriptions.list({
        customer,
        status: "all",
        limit: 100,
      });
      for (const s of subs.data) {
        if (
          s.metadata?.kind !== "seo_monitor" &&
          s.metadata?.restaurant_id === restaurantId &&
          ACTIVE_STATUSES.includes(s.status)
        ) {
          live.set(s.id, s);
        }
      }
    }
    if (live.size < 2) return false;

    const ordered = [...live.values()].sort(
      (x, y) => x.created - y.created || x.id.localeCompare(y.id)
    );
    const [, ...duplicates] = ordered;
    let selfCanceled = false;
    for (const dup of duplicates) {
      // Întâi rambursarea (cu cheie de idempotență), apoi anularea: dacă
      // ceva pică, Stripe reîncearcă, iar abonamentul încă vizibil ca viu
      // reia exact aceiași pași.
      const invoiceId =
        typeof dup.latest_invoice === "string"
          ? dup.latest_invoice
          : dup.latest_invoice?.id;
      if (invoiceId) {
        const payments = await stripe.invoicePayments.list({
          invoice: invoiceId,
          status: "paid",
        });
        for (const p of payments.data) {
          const pi = p.payment.payment_intent;
          const piId = typeof pi === "string" ? pi : pi?.id;
          if (!piId) continue;
          await stripe.refunds.create(
            { payment_intent: piId, metadata: { reason: "abonament_duplicat" } },
            { idempotencyKey: `dup-refund-${dup.id}-${piId}` }
          );
        }
      }
      await stripe.subscriptions.cancel(dup.id, { invoice_now: false, prorate: false });
      console.error("Abonament duplicat anulat și rambursat", dup.id, "restaurant", restaurantId);
      if (dup.id === sub.id) selfCanceled = true;
    }
    return selfCanceled;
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

    // Abonament nou-nouț, viu: verificăm să nu fie dublura altuia.
    if (
      ACTIVE_STATUSES.includes(sub.status) &&
      (await resolveDuplicateSubscriptions(sub, restaurantId))
    ) {
      return; // dublura anulată nu intră în oglindă; `deleted` o va marca anulată
    }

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

    // Poarta fiscală: nu activăm un plan plătit pentru un client din afara
    // României (vezi blockedByCountry).
    if (
      ACTIVE_STATUSES.includes(sub.status) &&
      (await blockedByCountry(customerId(sub), `abonament ${sub.id}`))
    ) {
      return;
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

  /**
   * Plata unică pentru un raport SEO la cerere → monitorul devine activ
   * (UPDATE condiționat: doar din pending_payment) și raportul se generează în
   * fundal, o singură dată (revendicare atomică în generateMonitorReport).
   * Apelată din `completed` (card) și din `async_payment_succeeded`; fiind
   * idempotentă, o livrare repetată sau ambele evenimente nu duplică raportul.
   */
  async function activateSeoMonitorPayment(session: Stripe.Checkout.Session) {
    if (session.metadata?.kind !== "seo_monitor" || session.mode !== "payment") return;
    const monitorId = session.metadata.monitor_id;
    if (!monitorId) return;

    // Aceeași poartă fiscală ca la abonamente. Aici avem adresa direct pe
    // sesiune, deci nu mai interogăm clientul.
    const country = session.customer_details?.address?.country ?? null;
    if (country && country !== SELLING_COUNTRY) {
      await blockedByCountry(
        typeof session.customer === "string" ? session.customer : null,
        `raport SEO (monitor ${monitorId})`
      );
      return;
    }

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
    // Și la redelivery: dacă raportul există deja, revendicarea condiționată
    // nu mai lasă nimic de făcut.
    scheduleFirstMonitorReport(monitorId);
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
        // Card: plata e confirmată chiar acum. Metodele asincrone (debit
        // bancar etc.) închid sesiunea ca „unpaid”; le activează ulterior
        // `async_payment_succeeded`.
        if (session.payment_status === "paid") await activateSeoMonitorPayment(session);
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
      case "checkout.session.async_payment_succeeded":
        await activateSeoMonitorPayment(event.data.object);
        break;
      case "checkout.session.async_payment_failed": {
        // Plata asincronă a eșuat: monitorul rămâne în pending_payment
        // (neactivat, fără raport). Doar logăm — clientul poate relua plata.
        const session = event.data.object;
        if (session.metadata?.kind === "seo_monitor") {
          console.error("Plata asincronă pentru raportul SEO a eșuat", session.id);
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
