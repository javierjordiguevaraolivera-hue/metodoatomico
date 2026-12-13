import { type Lang, type Market, DICTS } from "./markets";

// Recordatorio para quien compró hace 12 horas o más y todavía no entró a su acceso.
// Mismo diseño que el correo de bienvenida (lib/emails.ts y lib/emails-market.ts).
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));

const TEXT: Record<Lang, {
  subject: (b: string) => string; preheader: string; kicker: string; hello: (n?: string) => string;
  body: (b: string) => string; cta: string; with: string; tip: string; noReply: string;
}> = {
  es: {
    subject: (b) => `¿Ya entraste a ${b}? Tu acceso te está esperando`,
    preheader: "Todo está listo. Entrar te toma un minuto.",
    kicker: "Tu acceso te espera",
    hello: (n) => (n ? `Hola, ${n}: aún no entras` : "Hola: aún no entras"),
    body: (b) => `Compraste <strong style="color:#F7F4FF">${b}</strong> y vimos que todavía no entras a tu acceso. Todo está listo: la carpeta, las clases y los ejemplos. En unos minutos puedes tener tu primer video.`,
    cta: "Entrar a mi acceso →",
    with: "Entras con este correo:",
    tip: "Si no lo encuentras después, busca «acceso» en tu correo o revisa la carpeta de spam y promociones.",
    noReply: "Este correo se envía desde una dirección que no recibe respuestas.",
  },
  en: {
    subject: (b) => `Did you get into ${b}? Your access is waiting`,
    preheader: "Everything is ready. Signing in takes one minute.",
    kicker: "Your access is waiting",
    hello: (n) => (n ? `Hi, ${n}, you haven't signed in yet` : "Hi, you haven't signed in yet"),
    body: (b) => `You bought <strong style="color:#F7F4FF">${b}</strong>, but you haven't opened your access yet. Everything is ready: the folder, the lessons and the examples. You can have your first video in a few minutes.`,
    cta: "Go to my access →",
    with: "You sign in with this email:",
    tip: "If you can't find it later, search your inbox for «access» or check your spam and promotions folders.",
    noReply: "This email is sent from an address that doesn't receive replies.",
  },
  hi: {
    subject: (b) => `क्या आपने ${b} खोला? आपका access इंतज़ार कर रहा है`,
    preheader: "सब तैयार है। Sign in करने में एक मिनट लगता है।",
    kicker: "आपका access इंतज़ार कर रहा है",
    hello: (n) => (n ? `नमस्ते, ${n}, आपने अभी तक sign in नहीं किया` : "नमस्ते, आपने अभी तक sign in नहीं किया"),
    body: (b) => `आपने <strong style="color:#F7F4FF">${b}</strong> खरीदा, लेकिन अभी तक अपना access नहीं खोला। सब तैयार है: folder, lessons और examples। कुछ ही मिनटों में आपका पहला video बन सकता है।`,
    cta: "मेरे access पर जाएं →",
    with: "आप इस email से sign in करेंगे:",
    tip: "अगर बाद में न मिले, तो inbox में «access» खोजें या spam और promotions folder देखें।",
    noReply: "यह email ऐसे address से भेजा गया है जो replies नहीं लेता।",
  },
};

/** Idioma del correo de bienvenida que ya recibió (por su asunto), para escribirle igual. */
export function langFromWelcomeSubject(subject: unknown, market: Market | null): Lang {
  if (typeof subject === "string") {
    const brand = market?.brand ?? "Método Atómico";
    for (const l of ["es", "en", "hi"] as Lang[]) if (DICTS[l].email.subject(brand) === subject) return l;
    if (subject.startsWith("Tu acceso")) return "es";
  }
  return market?.lang ?? "es";
}

export function reminderEmail(p: { site: string; email: string; firstName?: string; market: Market | null; lang: Lang }) {
  const d = TEXT[p.lang];
  const home = !p.market;
  const brand = home ? "Método Atómico" : p.market!.brand;
  const accessUrl = home ? `${p.site}/acceso?email=${encodeURIComponent(p.email)}` : `${p.site}/${p.market!.id}/login?email=${encodeURIComponent(p.email)}`;
  const c = home
    ? { bg: "#0D0724", card: "#1D1240", border: "#35276A", text: "#D2C9EE", muted: "#9A8FC4", foot: "#8E82BF", logo: "metodo-atomico-logo.png" }
    : { bg: "#0E1013", card: "#16191D", border: "#262B31", text: "#B9BEC4", muted: "#8A9198", foot: "#7D848B", logo: "atomic-method-logo.png" };
  const hello = esc(d.hello(p.firstName));

  const html = `<!doctype html>
<html lang="${p.lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="dark light"><meta name="supported-color-schemes" content="dark light">
<title>${esc(d.subject(brand))}</title></head>
<body style="margin:0;padding:0;background:${c.bg}">
<div style="display:none;max-height:0;overflow:hidden;opacity:0">${esc(d.preheader)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background:${c.bg}">
<tr><td align="center" style="padding:28px 14px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="max-width:560px">
    <tr><td align="center" style="padding:0 0 22px">
      <img src="${p.site}/brand/${c.logo}" width="170" alt="${esc(brand)}" style="display:block;width:170px;height:auto;border:0">
    </td></tr>
    <tr><td style="background:${c.card};border:1px solid ${c.border};border-radius:20px;padding:34px 28px">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0">
        <tr><td style="font:700 12px Arial,Helvetica,sans-serif;letter-spacing:2px;text-transform:uppercase;color:#2FD39B;padding:0 0 10px">${esc(d.kicker)}</td></tr>
        <tr><td style="font:800 28px/1.2 Arial,Helvetica,sans-serif;color:#F7F4FF;padding:0 0 12px">${hello}</td></tr>
        <tr><td style="font:16px/1.55 Arial,Helvetica,sans-serif;color:${c.text};padding:0 0 24px">${d.body(esc(brand))}</td></tr>
        <tr><td align="center" style="padding:0 0 12px">
          <table role="presentation" cellpadding="0" cellspacing="0" border="0"><tr>
            <td align="center" bgcolor="#119564" style="border-radius:14px">
              <a href="${accessUrl}" style="display:inline-block;padding:16px 30px;font:800 17px Arial,Helvetica,sans-serif;color:#ffffff;text-decoration:none;border-radius:14px">${esc(d.cta)}</a>
            </td>
          </tr></table>
        </td></tr>
        <tr><td align="center" style="font:13px/1.5 Arial,Helvetica,sans-serif;color:${c.muted};padding:0 0 20px">${esc(d.with)} <strong style="color:#F7F4FF">${esc(p.email)}</strong></td></tr>
        <tr><td style="border-top:1px solid ${c.border};padding:18px 0 0;font:14px/1.5 Arial,Helvetica,sans-serif;color:${c.muted}">${esc(d.tip)}</td></tr>
      </table>
    </td></tr>
    <tr><td align="center" style="padding:22px 10px 0;font:13px/1.6 Arial,Helvetica,sans-serif;color:${c.foot}">
      ${esc(d.noReply)}<br>
      <a href="${home ? p.site : `${p.site}/${p.market!.id}`}" style="color:${c.foot}">${esc(brand)}</a>
    </td></tr>
  </table>
</td></tr></table>
</body></html>`;

  const text = [d.hello(p.firstName), "", d.body(brand).replace(/<[^>]+>/g, ""), "", `${d.cta.replace(" →", "")}: ${accessUrl}`, `${d.with} ${p.email}`, "", d.tip].join("\n");
  return { subject: d.subject(brand), html, text, senderName: brand };
}
