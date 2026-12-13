import { headers } from "next/headers";
import { currentSession } from "./session";
import { type Evidence, saveEvidence } from "./supabase";
import type { WhopPayment } from "./whop";

// Evidencia para ganar disputas y reembolsos: compra, aceptación de términos, entrega del correo,
// ingresos, descargas y clases vistas, con fecha, IP, navegador y país. Nunca rompe el flujo si falla.

// Aceptación en el checkout de Whop (components/WhopPanel.tsx): casilla obligatoria "Acepto todos los términos y condiciones"
// y el aviso de Whop con los Términos del servicio y la Política de devoluciones de metodoatomico.lat.
export const CONSENT_TEXT =
  "Casilla obligatoria en el checkout de Whop: «Acepto todos los términos y condiciones.» · «Al comprar, aceptas las políticas de metodoatomico.lat: Términos del servicio, Política de privacidad y Política de devoluciones.»";

const siteVersion = () => process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 12) || "local";

export async function requestMeta() {
  try {
    const h = await headers();
    return {
      ip: h.get("x-forwarded-for")?.split(",")[0].trim() || undefined,
      user_agent: h.get("user-agent")?.slice(0, 400) || undefined,
      country: h.get("x-vercel-ip-country") || undefined,
    };
  } catch {
    return {};
  }
}

export async function evidence(e: Evidence) {
  await saveEvidence(e).catch((err) => console.error("evidencia", e.kind, err));
}

// Para lo que hace el comprador con sesión iniciada (descargas, clases).
export async function evidenceForSession(kind: string, detail: Record<string, unknown>) {
  const s = await currentSession().catch(() => null);
  if (!s) return;
  await evidence({ email: s.email, kind, ...(await requestMeta()), detail });
}

// La compra tal como la registra Whop (IP y navegador del pago, nombre y país de facturación) y los términos vigentes.
export async function evidencePurchase(p: WhopPayment, site: string, extra: Record<string, unknown> = {}) {
  const email = p.customer_email?.trim().toLowerCase();
  if (!email) return;
  await evidence({
    email,
    kind: "purchase",
    payment_id: p.id,
    ip: p.ip_address || undefined,
    user_agent: p.user_agent || undefined,
    country: p.billing_address?.country || undefined,
    dedup_key: `purchase:${p.id}`,
    detail: {
      processor: "whop",
      status: p.status,
      paid_at: p.paid_at,
      total: p.total,
      usd_total: p.usd_total,
      plan: p.variant_id,
      billing_name: p.billing_address?.name || p.user?.name || null,
      billing_country: p.billing_address?.country || null,
      market: p.metadata?.market || null,
      visitor_id: p.metadata?.vid || null,
      // fbclid/fbc, fbp, ttclid, ttp, utm…: lo que el checkout mandó a Whop desde el navegador del comprador.
      attribution: p.metadata ?? {},
      consent_text: CONSENT_TEXT,
      terms_url: `${site}/terminos-y-condiciones`,
      refund_policy_url: `${site}/garantia-y-reembolsos`,
      site_version: siteVersion(),
      ...extra,
    },
  });
}

// Respuesta de Meta y TikTok al Purchase del servidor: prueba de que la conversión se envió (o por qué falló).
export async function evidenceConversion(p: WhopPayment, results: Record<string, unknown>) {
  await evidence({
    email: p.customer_email?.trim().toLowerCase() || "sin-correo",
    kind: "conversion_sent",
    payment_id: p.id,
    detail: { event_id: `purchase_${p.id}`, sent_at: new Date().toISOString(), attribution: p.metadata ?? {}, ...results },
  });
}

// El navegador del comprador vuelve a la página de gracias justo después de pagar (mismo dispositivo que pagó).
export async function evidenceCheckoutReturn(p: WhopPayment, page: string) {
  const email = p.customer_email?.trim().toLowerCase();
  if (!email) return;
  await evidence({
    email,
    kind: "checkout_return",
    payment_id: p.id,
    ...(await requestMeta()),
    dedup_key: `checkout_return:${p.id}`,
    detail: { page, consent_text: CONSENT_TEXT, site_version: siteVersion() },
  });
}

// Correo de acceso entregado a Brevo (con su messageId para pedir la constancia de entrega).
export async function evidenceWelcome(email: string, paymentId: string, mail: { subject: string }, messageId?: string) {
  await evidence({
    email,
    kind: "welcome_email",
    payment_id: paymentId,
    dedup_key: `welcome_email:${paymentId}`,
    detail: { provider: "brevo", message_id: messageId || null, subject: mail.subject, sent_at: new Date().toISOString() },
  });
}
