// Arma el PDF de evidencia de un comprador para responder una disputa o un pedido de reembolso.
// Uso:  node scripts/evidencia.mjs correo@cliente.com [--es] [--out carpeta]
// Lee .env.local (Supabase y Brevo) y usa Chrome o Edge sin ventana para generar el PDF.
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

const args = process.argv.slice(2);
const email = (args.find((a) => a.includes("@")) || "").trim().toLowerCase();
const ES = args.includes("--es");
const outDir = args.includes("--out") ? args[args.indexOf("--out") + 1] : path.join(os.homedir(), "Downloads");
if (!email) { console.error("Uso: node scripts/evidencia.mjs correo@cliente.com [--es] [--out carpeta]"); process.exit(1); }

const env = Object.fromEntries(
  fs.readFileSync(path.join(process.cwd(), ".env.local"), "utf8").split(/\r?\n/)
    .filter((l) => /^[A-Z0-9_]+=/.test(l)).map((l) => { const i = l.indexOf("="); return [l.slice(0, i), l.slice(i + 1).replace(/^"|"$/g, "")]; }),
);
const SB = env.SUPABASE_URL || env.NEXT_PUBLIC_SUPABASE_URL;
const KEY = env.SUPABASE_SERVICE_ROLE_KEY;
const sb = async (q) => {
  const r = await fetch(`${SB}/rest/v1/${q}`, { headers: { apikey: KEY, Authorization: `Bearer ${KEY}` } });
  if (!r.ok) { if (r.status === 404) return []; throw new Error(`Supabase ${r.status}: ${await r.text()}`); }
  return r.json();
};
const e = encodeURIComponent(email);
const [customer] = await sb(`customers?email=eq.${e}&select=*`);
const orders = await sb(`orders?email=eq.${e}&select=*&order=paid_at.asc`);
const logins = await sb(`access_logins?email=eq.${e}&select=*&order=created_at.asc`);
const progress = await sb(`lesson_progress?email=eq.${e}&select=*&order=completed_at.asc`);
const ev = await sb(`evidence_log?email=eq.${e}&select=*&order=created_at.asc`).catch(() => []);
let mail = [];
if (env.BREVO_API_KEY) {
  const r = await fetch(`https://api.brevo.com/v3/smtp/statistics/events?email=${e}&limit=100&days=90&sort=asc`, { headers: { "api-key": env.BREVO_API_KEY, accept: "application/json" } });
  if (r.ok) mail = (await r.json()).events || [];
}
if (!orders.length) { console.error("No hay compras con ese correo."); process.exit(1); }

const T = ES ? {
  title: "Evidencia de compra y entrega del producto", seller: "Vendedor", product: "Producto y transacción", buyer: "Comprador",
  delivery: "Prueba de entrega y uso", timeline: "Cronología (UTC)", when: "Fecha y hora (UTC)", event: "Evento", origin: "IP · país · dispositivo",
  conclusion: "Conclusión", summary: "Resumen",
} : {
  title: "Evidence of purchase and product delivery", seller: "Merchant", product: "Product and transaction", buyer: "Customer",
  delivery: "Proof of delivery and usage", timeline: "Timeline (UTC)", when: "Date and time (UTC)", event: "Event", origin: "IP · country · device",
  conclusion: "Conclusion", summary: "Summary",
};
const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const utc = (d) => new Date(d).toISOString().replace("T", " ").slice(0, 19);
const device = (ua = "") => /iPhone/.test(ua) ? "iPhone" : /iPad/.test(ua) ? "iPad" : /Android/.test(ua) ? "Android" : /Windows/.test(ua) ? "Windows PC" : /Macintosh/.test(ua) ? "Mac" : ua ? "Browser" : "";
const where = (ip, c, ua) => [ip, c, device(ua)].filter(Boolean).join(" · ");

const L = ES ? {
  purchase: "Pago aprobado", checkout_return: "El navegador del comprador vuelve a la página de confirmación tras pagar (términos aceptados en el checkout)",
  welcome_email: "Correo de acceso enviado", login: "Ingreso al área de compradores", download: "Descarga de archivo", lesson_view: "Abre la clase",
  lesson_done: "Marca la clase como completada", lesson_undone: "Desmarca la clase", whop_event: "Aviso de Whop",
  delivered: "Correo de acceso entregado en el buzón", opened: "Abre el correo de acceso", clicks: "Clic en el enlace de acceso", requests: "Correo enviado",
} : {
  purchase: "Payment approved", checkout_return: "Customer's browser returns to the confirmation page after paying (terms accepted at checkout)",
  welcome_email: "Access email sent", login: "Login to the members area", download: "File downloaded", lesson_view: "Opens lesson",
  lesson_done: "Marks lesson as completed", lesson_undone: "Unmarks lesson", whop_event: "Whop notice",
  delivered: "Access email delivered to inbox", opened: "Opens access email", clicks: "Clicks the access link", requests: "Email sent",
};

const rows = [];
for (const o of orders) rows.push({ t: o.paid_at || o.created_at, ev: `${L.purchase}: ${o.payment_id} · ${o.amount ?? ""} ${o.currency ?? ""}`, w: o.country || "" });
for (const x of ev) {
  if (x.kind === "purchase") continue;
  const extra = x.detail?.lesson ? ` ${x.detail.lesson}` : x.detail?.file ? `: ${x.detail.file}` : x.detail?.type ? `: ${x.detail.type}` : "";
  if (x.kind === "login") continue; // ya están en access_logins
  rows.push({ t: x.created_at, ev: (L[x.kind] || x.kind) + extra, w: where(x.ip, x.country, x.user_agent) });
}
for (const l of logins) rows.push({ t: l.created_at, ev: L.login, w: where(l.ip, l.country, l.user_agent) });
for (const p of progress) if (!ev.some((x) => x.kind === "lesson_done" && x.detail?.lesson === p.lesson)) rows.push({ t: p.completed_at, ev: `${L.lesson_done} ${p.lesson}`, w: "" });
for (const m of mail) if (L[m.event]) rows.push({ t: m.date, ev: L[m.event], w: m.event === "clicks" ? m.ip || "" : m.event === "opened" ? "Gmail/Apple proxy" : "Brevo" });
rows.sort((a, b) => new Date(a.t) - new Date(b.t));

const purchase = ev.find((x) => x.kind === "purchase");
const ips = [...new Set([...logins.map((l) => l.ip), ...ev.map((x) => x.ip)].filter(Boolean))];
const devices = [...new Set([...logins, ...ev].map((x) => device(x.user_agent)).filter(Boolean))];
const o = orders[0];
const name = [customer?.first_name, customer?.last_name].filter(Boolean).join(" ") || purchase?.detail?.billing_name || "";
const count = (k) => ev.filter((x) => x.kind === k).length;
const opens = mail.filter((m) => m.event === "opened").length, clicks = mail.filter((m) => m.event === "clicks").length;
const delivered = mail.find((m) => m.event === "delivered");
const lessons = new Set([...progress.map((p) => p.lesson), ...ev.filter((x) => x.kind === "lesson_view").map((x) => x.detail?.lesson)]);

const summary = ES
  ? `El ${utc(o.paid_at || o.created_at)} UTC ${esc(name || email)} compró el producto digital «Método Atómico» (pago único). ${delivered ? `El correo de acceso se entregó en su buzón el ${utc(delivered.date)} UTC. ` : ""}Después lo abrió ${opens} veces e hizo ${clicks} clics en el enlace, ingresó ${logins.length} veces al área de compradores${devices.length ? ` desde ${devices.join(", ")}` : ""}, descargó ${count("download")} archivo(s) y trabajó en ${lessons.size} clase(s). El producto fue entregado y usado.`
  : `On ${utc(o.paid_at || o.created_at)} UTC, ${esc(name || email)} purchased the digital product "Método Atómico" (one-time payment). ${delivered ? `The access email was delivered to their inbox on ${utc(delivered.date)} UTC. ` : ""}The customer then opened it ${opens} times and clicked the access link ${clicks} times, logged into the members area ${logins.length} times${devices.length ? ` from ${devices.join(", ")}` : ""}, downloaded ${count("download")} file(s) and worked on ${lessons.size} lesson(s). The product was delivered and used.`;

const kv = (k, v) => `<tr><td class="k">${esc(k)}</td><td>${v}</td></tr>`;
const html = `<!doctype html><html><head><meta charset="utf-8"><style>
@page{size:A4;margin:16mm 14mm}body{font-family:Arial,sans-serif;color:#1a1a1a;font-size:10pt;line-height:1.45}
h1{font-size:15pt;margin:0 0 4px}h2{font-size:11.5pt;margin:16px 0 6px;border-bottom:1.5px solid #333;padding-bottom:3px}
table{width:100%;border-collapse:collapse}td,th{border:1px solid #bbb;padding:4px 6px;text-align:left;vertical-align:top}th{background:#eee}
td.k{width:32%;background:#fafafa;font-weight:bold}.box{border:1.5px solid #333;background:#f6f6f6;padding:8px 10px;margin:8px 0}.mono{font-family:Consolas,monospace;font-size:8.5pt;word-break:break-all}
</style></head><body>
<h1>${T.title}</h1><p>${esc(email)} · ${new Date().toISOString().slice(0, 10)}</p>
<div class="box"><b>${T.summary}.</b> ${summary}</div>
<h2>1. ${T.seller}</h2><table>
${kv(ES ? "Empresa" : "Company", "OMNI AGENCIA S.A.C. · RUC 20612101648 (Peru)")}
${kv(ES ? "Representante" : "Representative", "Antony Machuca Dominguez")}
${kv(ES ? "Sitio" : "Website", "https://www.metodoatomico.lat")}
${kv(ES ? "Contacto" : "Contact", "contacto@metodoatomico.lat · WhatsApp +51 987 129 795")}
</table>
<h2>2. ${T.product}</h2><table>
${kv(ES ? "Producto" : "Product", ES ? "«Método Atómico»: producto digital de pago único (carpeta descargable, guías en PDF y área de compradores con clases). Acceso de por vida. Entrega inmediata por correo." : "\"Método Atómico\": one-time digital product (downloadable folder, PDF guides and a members area with lessons). Lifetime access. Delivered instantly by email.")}
${orders.map((x) => kv(ES ? "Pago" : "Payment", `<span class="mono">${esc(x.payment_id)}</span> · ${esc(x.amount)} ${esc(x.currency)} · ${esc(x.status)} · ${utc(x.paid_at || x.created_at)} UTC`)).join("")}
${purchase ? kv(ES ? "IP y navegador del pago" : "Payment IP and browser", `<span class="mono">${esc(purchase.ip || "-")} · ${esc(purchase.user_agent || "-")}</span>`) : ""}
${purchase ? kv(ES ? "Términos aceptados" : "Terms accepted", `${esc(purchase.detail?.consent_text)}<br>${esc(purchase.detail?.terms_url)} · ${esc(purchase.detail?.refund_policy_url)} (version ${esc(purchase.detail?.site_version)})`) : ""}
</table>
<h2>3. ${T.buyer}</h2><table>
${kv(ES ? "Nombre" : "Name", esc(name || "-"))}
${kv("Email", esc(email))}
${kv(ES ? "País" : "Country", esc(customer?.country || o.country || "-"))}
${kv(ES ? "IPs usadas" : "IP addresses used", `<span class="mono">${esc(ips.join(", ") || "-")}</span>`)}
${kv(ES ? "Dispositivos" : "Devices", esc(devices.join(", ") || "-"))}
${kv(ES ? "Dirección de entrega" : "Shipping address", ES ? "No aplica: producto digital entregado al correo del comprador" : "Not applicable: digital product delivered to the customer's email")}
</table>
<h2>4. ${T.delivery}</h2><table><tr><th style="width:22%">${T.when}</th><th>${T.event}</th><th style="width:30%">${T.origin}</th></tr>
${rows.map((r) => `<tr><td>${utc(r.t)}</td><td>${esc(r.ev)}</td><td class="mono">${esc(r.w)}</td></tr>`).join("")}
</table>
<h2>5. ${T.conclusion}</h2><p>${ES
  ? "El producto digital se entregó de inmediato al correo de la compra y el comprador lo usó, como muestran los registros anteriores. Al comprar aceptó los Términos y condiciones y la Política de garantía y reembolsos publicados en el sitio. Solicitamos resolver a favor del comercio."
  : "The digital product was delivered immediately to the purchase email and was used by the customer, as the records above show. At checkout the customer accepted the Terms and Conditions and the Guarantee and Refund Policy published on the website. We request that the dispute be resolved in favor of the merchant."}</p>
</body></html>`;

const tmp = path.join(os.tmpdir(), `evidencia-${Date.now()}.html`);
fs.writeFileSync(tmp, html);
const out = path.join(outDir, `Evidencia-${email.replace(/[^a-z0-9]+/g, "-")}.pdf`);
const browser = ["C:/Program Files/Google/Chrome/Application/chrome.exe", "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find((p) => fs.existsSync(p));
if (!browser) { console.log("Sin Chrome/Edge: HTML en", tmp); process.exit(0); }
execFileSync(browser, ["--headless=new", "--disable-gpu", "--no-pdf-header-footer", `--print-to-pdf=${out}`, `file:///${tmp.replace(/\\/g, "/")}`], { stdio: "ignore" });
console.log("PDF:", out, `(${(fs.statSync(out).size / 1024).toFixed(0)} KB)`);
