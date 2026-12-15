import { NextResponse } from "next/server";

// El panel de pago avisa aquí cuando Whop no carga, tarda o el comprador se va a la página de Whop.
// Solo se escribe en los logs de Vercel (buscar "checkout-issue") para medir cuántos compradores lo sufren.
export async function POST(req: Request) {
  const body = await req.json().catch(() => null);
  const h = req.headers;
  console.warn("checkout-issue", JSON.stringify({
    kind: String(body?.kind ?? "").slice(0, 40),
    plan: String(body?.plan ?? "").slice(0, 40),
    ms: Number(body?.ms) || 0,
    online: body?.online,
    country: h.get("x-vercel-ip-country"),
    city: h.get("x-vercel-ip-city"),
    ua: (h.get("user-agent") ?? "").slice(0, 160),
  }));
  return NextResponse.json({ ok: true });
}
