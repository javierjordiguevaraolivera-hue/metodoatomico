import { NextResponse } from "next/server";
import { sendEmail } from "@/lib/brevo";
import { langFromWelcomeSubject, reminderEmail } from "@/lib/emails-reminder";
import { evidence } from "@/lib/evidence";
import { marketFromOrderId } from "@/lib/markets";
import { findCustomer, findEvidence, hasLoggedIn, paidOrdersBetween } from "@/lib/supabase";

// Vercel Cron (vercel.json), cada hora: a quien pagó hace entre 12 y 48 horas y nunca entró a su acceso
// le manda UN recordatorio. Queda en evidence_log ("reminder_email"): sirve como segunda prueba de entrega.
// Con ?dry=1 solo lista a quién se lo mandaría.
export const dynamic = "force-dynamic";
const HOUR = 3600_000;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) return new NextResponse("No autorizado", { status: 401 });

  const dry = new URL(req.url).searchParams.get("dry") === "1";
  const site = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
  const now = Date.now();
  const orders = await paidOrdersBetween(new Date(now - 48 * HOUR).toISOString(), new Date(now - 12 * HOUR).toISOString());

  const result: { email: string; payment_id: string; status: string }[] = [];
  const seen = new Set<string>();
  for (const o of orders) {
    const email = o.email;
    try {
      if (seen.has(email)) { result.push({ email, payment_id: o.payment_id, status: "repetido" }); continue; }
      seen.add(email);
      if (await hasLoggedIn(email)) { result.push({ email, payment_id: o.payment_id, status: "ya entró" }); continue; }
      const key = `reminder_email:${o.payment_id}`;
      if (await findEvidence(key)) { result.push({ email, payment_id: o.payment_id, status: "ya recordado" }); continue; }

      const market = marketFromOrderId(o.order_id);
      const welcome = await findEvidence(`welcome_email:${o.payment_id}`);
      const lang = langFromWelcomeSubject(welcome?.detail?.subject, market);
      if (dry) { result.push({ email, payment_id: o.payment_id, status: `se enviaría (${market?.id ?? "home"}, ${lang})` }); continue; }

      const customer = await findCustomer(email);
      const mail = reminderEmail({ site, email, firstName: customer?.first_name || undefined, market, lang });
      const sent = await sendEmail({ to: email, ...mail });
      await evidence({
        email, kind: "reminder_email", payment_id: o.payment_id, dedup_key: key,
        detail: { provider: "brevo", message_id: sent.messageId || null, subject: mail.subject, reason: "sin ingresos 12 h después de la compra", sent_at: new Date().toISOString() },
      });
      result.push({ email, payment_id: o.payment_id, status: "enviado" });
    } catch (e) {
      console.error("recordatorio", o.payment_id, e);
      result.push({ email, payment_id: o.payment_id, status: "error" });
    }
  }
  return NextResponse.json({ dry, revisados: orders.length, result });
}
