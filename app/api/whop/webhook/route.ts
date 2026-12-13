import { NextResponse } from "next/server";
import { getWhopPayment, recordWhopPayment, trackWhopPurchase, verifyWhopWebhook } from "@/lib/whop";
import { evidence } from "@/lib/evidence";
import { isHomePayment, recordHomeWhopPayment, trackHomeWhopPurchase } from "@/lib/whop-home";

// Whop avisa aquí cada pago (evento payment.succeeded): página principal (metadata.market = "home"), /us e /india.
// Se vuelve a leer el pago desde la API de Whop: así no dependemos de lo que trae el aviso.
export async function POST(req: Request) {
  const raw = await req.text();
  if (!verifyWhopWebhook(raw, req.headers)) return NextResponse.json({ ok: false }, { status: 401 });

  let event: { type?: string; data?: { id?: string } };
  try { event = JSON.parse(raw); } catch { return NextResponse.json({ ok: true }); }
  // Reembolsos y disputas: se guardan tal cual en la evidencia (no se quita el acceso automáticamente).
  if (event.type && /refund|dispute/i.test(event.type)) {
    const d = (event.data ?? {}) as Record<string, unknown>;
    const payment = (d.payment ?? {}) as Record<string, unknown>;
    const email = String(d.customer_email ?? payment.customer_email ?? (d.user as Record<string, unknown> | undefined)?.email ?? "sin-correo");
    await evidence({ email, kind: "whop_event", payment_id: String(d.payment_id ?? payment.id ?? d.id ?? ""), detail: { type: event.type, data: d } });
    console.warn("webhook Whop:", event.type, d.id);
    return NextResponse.json({ ok: true });
  }
  if (event.type !== "payment.succeeded" || !event.data?.id) return NextResponse.json({ ok: true });

  try {
    const p = await getWhopPayment(event.data.id);
    const site = process.env.NEXT_PUBLIC_SITE_URL || new URL(req.url).origin;
    if (isHomePayment(p)) {
      const h = await recordHomeWhopPayment(p, site);
      if (h.saved || p.status === "paid") await trackHomeWhopPurchase(p, site);
      else console.warn("webhook Whop (home): pago sin registrar", p.id, p.status);
      // Pagado pero sin correo (a la llave de la API le falta el permiso member:email:read): 500 para que Whop reintente.
      if (!h.saved && p.status === "paid") return NextResponse.json({ ok: false, error: "pago sin correo" }, { status: 500 });
      return NextResponse.json({ ok: true });
    }
    const r = await recordWhopPayment(p, site);
    if (r.market && (r.saved || p.status === "paid")) await trackWhopPurchase(p, r.market, site);
    else console.warn("webhook Whop: pago sin registrar", p.id, p.status, r.market?.id ?? "sin mercado");
    if (!r.saved && r.market && p.status === "paid") return NextResponse.json({ ok: false, error: "pago sin correo" }, { status: 500 });
  } catch (err) {
    // Sin 2xx, Whop reintenta el aviso.
    console.error("webhook Whop", err);
    return NextResponse.json({ ok: false }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
