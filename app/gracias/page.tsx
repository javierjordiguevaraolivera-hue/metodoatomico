import type { Metadata } from "next";
import { cookies } from "next/headers";
import Pixels from "@/components/Pixels";
import { CURRENCY, PRICE_USD, PRODUCT_NAME } from "@/lib/config";
import { getPayment, type DlocalPayment } from "@/lib/dlocal";
import Icon from "@/components/Icon";
import { personFromRequest, sendMetaEvent } from "@/lib/meta";
import { recordPaidPayment } from "@/lib/orders";
import { sendTikTokEvent } from "@/lib/tiktok";
import { getWhopPayment, type WhopPayment } from "@/lib/whop";
import { evidenceCheckoutReturn } from "@/lib/evidence";
import { isHomePayment, recordHomeWhopPayment, trackHomeWhopPurchase } from "@/lib/whop-home";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Gracias · Método Atómico", robots: { index: false } };

// A esta página vuelve la persona después de pagar (tarjeta, 3D Secure o checkout de dLocal Go).
// El pago se busca por la cookie que dejó /api/checkout/create (o por ?payment_id si dLocal lo agrega).
export default async function Gracias({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const q = await searchParams;
  const site = process.env.NEXT_PUBLIC_SITE_URL || "";
  const fromQuery = typeof q.payment_id === "string" ? q.payment_id : undefined;

  // Whop (checkout actual de la página principal): vuelve con ?payment=pay_… (o payment_id=pay_…).
  const whopId = [q.payment, q.payment_id].find((v): v is string => typeof v === "string" && v.startsWith("pay_"));
  if (whopId) return <GraciasWhop id={whopId} site={site} status={typeof q.status === "string" ? q.status : ""} />;

  // dLocal Go (checkout anterior): el pago se busca por la cookie que dejó /api/checkout/create (o por ?payment_id).
  const id = fromQuery || (await cookies()).get("ma_pid")?.value;
  const payment: DlocalPayment | null = id ? await getPayment(id).catch(() => null) : null;
  const paid = payment?.status === "PAID";
  const eventId = paid ? `purchase_${payment.id}` : "";

  if (paid) {
    // Por si el aviso de dLocal Go todavía no llegó: registra la compra y manda la bienvenida (una sola vez).
    await recordPaidPayment(payment, site || "https://www.metodoatomico.lat").catch((err) => console.error("gracias: registrar compra", err));
    const base = await personFromRequest();
    const person = { ...base, email: payment.payer?.email, firstName: payment.payer?.first_name, lastName: payment.payer?.last_name, country: payment.country || base.country };
    const sourceUrl = `${site}/gracias`;
    await Promise.all([
      sendMetaEvent({ name: "Purchase", id: eventId, sourceUrl, person, customData: { value: PRICE_USD, currency: CURRENCY, content_name: PRODUCT_NAME, content_type: "product", order_id: payment.order_id } }),
      sendTikTokEvent({ name: "CompletePayment", id: eventId, sourceUrl, person, value: PRICE_USD, currency: CURRENCY, contentName: PRODUCT_NAME }),
    ]);
  }

  const pending = payment?.status === "PENDING";

  return (
    <Card
      paid={paid}
      pending={pending}
      eventId={eventId}
      email={payment?.payer?.email}
      userData={paid ? { em: payment.payer?.email?.toLowerCase(), fn: payment.payer?.first_name?.toLowerCase(), ln: payment.payer?.last_name?.toLowerCase(), country: payment.country?.toLowerCase() } : {}}
    />
  );
}

async function GraciasWhop({ id, site, status }: { id: string; site: string; status: string }) {
  const payment: WhopPayment | null = await getWhopPayment(id).catch((err) => { console.error("gracias: Whop", err); return null; });
  const paid = payment?.status === "paid";
  const home = payment ? isHomePayment(payment) : false;
  if (paid && home) {
    // Por si el aviso de Whop todavía no llegó: registra la compra y manda la bienvenida (una sola vez).
    const url = site || "https://www.metodoatomico.lat";
    await recordHomeWhopPayment(payment, url).catch((err) => console.error("gracias: registrar compra", err));
    await evidenceCheckoutReturn(payment, "/gracias");
    const browser = await personFromRequest();
    await trackHomeWhopPurchase(payment, url, browser).catch((err) => console.error("gracias: eventos", err));
  }
  const ok = paid && home;
  const email = payment?.customer_email?.toLowerCase() ?? "";
  const name = (payment?.billing_address?.name || payment?.user?.name || "").trim().split(/\s+/).filter(Boolean);
  const failed = status === "failed" || status === "canceled";
  return (
    <Card
      paid={ok}
      pending={Boolean(payment) && !paid && !failed}
      eventId={ok ? `purchase_${payment.id}` : ""}
      email={email}
      userData={ok ? { em: email || undefined, fn: name[0]?.toLowerCase(), ln: name.slice(1).join(" ").toLowerCase() || undefined, country: payment.billing_address?.country?.toLowerCase() || undefined } : {}}
    />
  );
}

function Card({ paid, pending, eventId, email, userData }: {
  paid: boolean;
  pending: boolean;
  eventId: string;
  email?: string | null;
  userData: { em?: string; fn?: string; ln?: string; country?: string };
}) {
  return (
    <main style={{ minHeight: "100dvh", display: "flex", alignItems: "center", justifyContent: "center", padding: 24, boxSizing: "border-box", background: "#120A2A", color: "#F7F4FF", fontFamily: "Inter, system-ui, sans-serif" }}>
      <Pixels
        purchase={paid ? { eventId, value: PRICE_USD, currency: CURRENCY } : undefined}
        userData={userData}
      />
      <div style={{ width: "100%", maxWidth: 560, background: "#1D1240", border: "1px solid #35276A", borderRadius: 24, padding: 32, boxSizing: "border-box", display: "flex", flexDirection: "column", gap: 16, textAlign: "center", alignItems: "center" }}>
        <img src="/brand/metodo-atomico-logo.png" alt="Método Atómico" width={190} height={50} style={{ height: 50, width: "auto" }} />
        {paid ? (
          <>
            <span style={{ fontSize: 56, color: "#2FD39B", lineHeight: 0 }}><Icon name="circle-check" /></span>
            <h1 style={{ margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 36, lineHeight: 1.05 }}>¡Listo! Ya es tuyo.</h1>
            <p style={{ margin: 0, color: "#D2C9EE" }}>Tu pago se confirmó. Entra ya mismo con tu correo, y también te mandamos el acceso a <strong style={{ color: "#F7F4FF" }}>{email || "tu correo"}</strong> (si no lo ves, revisa spam).</p>
            <a href={`/acceso?email=${encodeURIComponent(email ?? "")}`} style={{ background: "#119564", color: "#fff", textDecoration: "none", padding: "16px 26px", borderRadius: 14, fontWeight: 800, fontSize: 18 }}>Entrar a mi acceso →</a>
          </>
        ) : pending ? (
          <>
            <h1 style={{ margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 32, lineHeight: 1.05 }}>Tu pago está en proceso</h1>
            <p style={{ margin: 0, color: "#D2C9EE" }}>Puede tardar unos minutos. Apenas se confirme te llega el acceso al correo.</p>
          </>
        ) : (
          <>
            <h1 style={{ margin: 0, fontFamily: "'Bricolage Grotesque', sans-serif", fontSize: 32, lineHeight: 1.05 }}>No vemos tu pago todavía</h1>
            <p style={{ margin: 0, color: "#D2C9EE" }}>Si se rechazó, puedes intentarlo de nuevo con otra tarjeta o método.</p>
            <a href="/#precio" style={{ background: "#119564", color: "#fff", textDecoration: "none", padding: "16px 26px", borderRadius: 14, fontWeight: 800, fontSize: 18 }}>Volver a intentar</a>
          </>
        )}
      </div>
    </main>
  );
}
