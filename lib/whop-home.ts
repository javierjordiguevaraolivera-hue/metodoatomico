import { sendEmail } from "./brevo";
import { CURRENCY, PRICE_USD, PRODUCT_NAME } from "./config";
import { welcomeEmail } from "./emails";
import { type Person, sendMetaEvent } from "./meta";
import { evidenceConversion, evidencePurchase, evidenceWelcome } from "./evidence";
import { claimWelcome, releaseWelcome, saveCustomer, saveOrder } from "./supabase";
import { sendTikTokEvent } from "./tiktok";
import type { WhopPayment } from "./whop";

// Ventas de la página principal cobradas con Whop (antes dLocal Go).
// Mismas tablas, mismo correo de bienvenida (/acceso) y mismos píxeles que la página principal.

export function isHomePayment(p: WhopPayment) {
  if (p.metadata?.market === "home") return true;
  const plan = process.env.NEXT_PUBLIC_WHOP_PLAN_LATAM;
  return Boolean(plan && p.variant_id === plan);
}

const splitName = (full?: string | null) => {
  const parts = (full ?? "").trim().split(/\s+/).filter(Boolean);
  return { first: parts[0], last: parts.slice(1).join(" ") || undefined };
};

export async function recordHomeWhopPayment(p: WhopPayment, site: string) {
  const email = p.customer_email?.trim().toLowerCase();
  if (p.status !== "paid" || !email) return { saved: false as const };

  const { first, last } = splitName(p.billing_address?.name || p.user?.name);
  const country = p.billing_address?.country || undefined;
  await saveCustomer({ email, first_name: first, last_name: last, country });
  await saveOrder({
    payment_id: p.id,
    email,
    order_id: `home_${p.metadata?.vid || "sin-visitante"}`,
    amount: p.total ? Number(p.total.amount) : null,
    currency: (p.total?.currency || p.currency || "").toUpperCase() || null,
    country: country ?? null,
    status: "paid",
    paid_at: p.paid_at || new Date().toISOString(),
  });
  await evidencePurchase(p, site);

  if (!(await claimWelcome(p.id))) return { saved: true as const, welcome: "ya enviada" };
  try {
    const mail = welcomeEmail({ site, email, firstName: first });
    const sent = await sendEmail({ to: email, name: [first, last].filter(Boolean).join(" "), ...mail });
    await evidenceWelcome(email, p.id, mail, sent.messageId);
    return { saved: true as const, welcome: "enviada" };
  } catch (err) {
    await releaseWelcome(p.id).catch(() => {});
    throw err;
  }
}

// Purchase a Meta y CompletePayment a TikTok con los píxeles de la página principal, siempre $25 USD,
// con el mismo event_id que el navegador en /gracias ("purchase_<pay_…>").
export async function trackHomeWhopPurchase(p: WhopPayment, site: string, browser?: Partial<Person>) {
  const { first, last } = splitName(p.billing_address?.name || p.user?.name);
  const md = p.metadata ?? {};
  const person: Person = {
    ip: p.ip_address || undefined,
    userAgent: p.user_agent || undefined,
    fbp: md.fbp || undefined,
    fbc: md.fbc || undefined,
    ttp: md.ttp || undefined,
    ttclid: md.ttclid || undefined,
    ...browser,
    email: p.customer_email || undefined,
    firstName: first,
    lastName: last,
    phone: p.customer_phone || undefined,
    country: p.billing_address?.country || browser?.country,
    city: p.billing_address?.city || browser?.city,
    region: p.billing_address?.state || browser?.region,
    zip: p.billing_address?.postal_code || browser?.zip,
    externalId: md.vid || browser?.externalId,
  };
  const id = `purchase_${p.id}`;
  const sourceUrl = `${site}/gracias`;
  const [meta, tiktok] = await Promise.all([
    sendMetaEvent({ name: "Purchase", id, sourceUrl, person, customData: { value: PRICE_USD, currency: CURRENCY, content_name: PRODUCT_NAME, content_type: "product", order_id: p.id } }),
    sendTikTokEvent({ name: "CompletePayment", id, sourceUrl, person, value: PRICE_USD, currency: CURRENCY, contentName: PRODUCT_NAME }),
  ]);
  await evidenceConversion(p, { meta, tiktok, market: "home" });
  return { meta, tiktok };
}
