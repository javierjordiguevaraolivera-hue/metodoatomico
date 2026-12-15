"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { WHOP_APPEARANCE } from "@/lib/whop-appearance";
import Icon from "./Icon";

// Panel de pago con Whop, común a la página principal, /us e /india.
// - Se precarga en segundo plano (cuando el navegador está libre o al primer toque en un botón de compra),
//   así al abrirlo el formulario ya está listo.
// - Mientras carga, se muestra nuestro loader con pasos y señales de confianza (no el esqueleto gris de Whop).
// - El precio, los términos y "Con la tecnología de Whop" los muestra Whop dentro del formulario: aquí no se repiten.
const SCRIPT = "https://cdn.whop.com/elements/amber/elements.js";

export type Handle = { create: (k: "checkout") => { mount: (target: string | HTMLElement) => void }; destroy: () => void };
declare global {
  interface Window { WhopElements?: (o?: Record<string, unknown>) => { checkout: { create: (o: Record<string, unknown>) => Handle } } }
}

// Con límite de tiempo: si la descarga se cuelga (4G débil, red que filtra), no se queda cargando para siempre.
const SCRIPT_TIMEOUT = 12000;
let scriptPromise: Promise<void> | null = null;
export function loadScript() {
  if (window.WhopElements) return Promise.resolve();
  if (!scriptPromise) {
    scriptPromise = new Promise((res, rej) => {
      const s = document.createElement("script");
      const fail = (why: string) => { clearTimeout(t); scriptPromise = null; s.remove(); rej(new Error(why)); };
      const t = setTimeout(() => fail("timeout"), SCRIPT_TIMEOUT);
      s.src = SCRIPT; s.async = true; s.setAttribute("data-whop-elements", "");
      s.onload = () => { clearTimeout(t); res(); }; s.onerror = () => fail("script");
      document.head.appendChild(s);
    });
  }
  return scriptPromise;
}

// Avisa al servidor (logs de Vercel) cuando el checkout falla o tarda, para medir cuántos compradores lo sufren.
function reportIssue(kind: string, plan: string, ms: number) {
  try {
    navigator.sendBeacon?.("/api/checkout-issue", JSON.stringify({ kind, plan, ms: Math.round(ms), online: navigator.onLine }));
  } catch {}
}

type Lang = "es" | "en" | "hi";
const TEXT: Record<Lang, { secure: string; close: string; steps: string[]; trust: string[]; failed: string; retry: string; soon: string; slow: string; hosted: string }> = {
  es: {
    secure: "Pago seguro · Pago único", close: "Cerrar",
    steps: ["Conectando con el procesador de pagos", "Cifrando tu conexión", "Preparando tu acceso"],
    trust: ["Conexión cifrada", "Garantía de 7 días", "Acceso inmediato"],
    failed: "No pudimos cargar el pago. Revisa tu conexión.", retry: "Reintentar",
    soon: "El pago se está configurando. Intenta de nuevo en unos minutos.",
    slow: "¿Está tardando? Paga directo en la página segura de Whop:", hosted: "Pagar en la página de Whop",
  },
  en: {
    secure: "Secure checkout · One-time payment", close: "Close",
    steps: ["Connecting to the payment processor", "Encrypting your connection", "Preparing your access"],
    trust: ["Encrypted connection", "7-day guarantee", "Instant access"],
    failed: "We couldn't load the checkout. Check your connection.", retry: "Try again",
    soon: "Checkout is being set up. Please try again in a few minutes.",
    slow: "Taking too long? Pay directly on Whop's secure page:", hosted: "Pay on Whop's page",
  },
  hi: {
    secure: "Secure checkout · एक बार payment", close: "बंद करें",
    steps: ["Payment processor से जुड़ रहे हैं", "आपका connection encrypt हो रहा है", "आपका access तैयार हो रहा है"],
    trust: ["Encrypted connection", "7 दिन की guarantee", "तुरंत access"],
    failed: "Checkout load नहीं हो पाया। अपना internet check करें।", retry: "फिर कोशिश करें",
    soon: "Checkout अभी set up हो रहा है। कुछ मिनट बाद फिर कोशिश करें।",
    slow: "ज़्यादा समय लग रहा है? Whop के secure page पर सीधे pay करें:", hosted: "Whop page पर pay करें",
  },
};

export default function WhopPanel({ plan, lang, returnPath, metadata, onOpen, onPaymentInfo, className }: {
  plan: string;
  lang: Lang;
  returnPath: string;               // "/gracias", "/us/thanks"…
  metadata: () => Record<string, string>;
  onOpen: () => void;               // píxeles: AddToCart (1 vez por visita) + InitiateCheckout
  onPaymentInfo?: () => void;       // píxeles: AddPaymentInfo, la primera vez que tocan el formulario de Whop
  className?: string;
}) {
  const tx = TEXT[lang] ?? TEXT.es;
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"idle" | "loading" | "ready" | "error">("idle");
  const [step, setStep] = useState(0);
  const [slow, setSlow] = useState(false);
  const stateRef = useRef(state);
  stateRef.current = state;
  const t0 = useRef(0);
  const box = useRef<HTMLDivElement>(null);
  const handle = useRef<Handle | null>(null);
  const started = useRef(false);
  const onOpenRef = useRef(onOpen);
  onOpenRef.current = onOpen;
  const metaRef = useRef(metadata);
  metaRef.current = metadata;
  const payInfoRef = useRef(onPaymentInfo);
  payInfoRef.current = onPaymentInfo;
  const openRef = useRef(false);
  openRef.current = open;

  // Monta el checkout (una sola vez por visita). Se puede llamar antes de abrir: queda listo escondido.
  const start = useCallback(() => {
    if (started.current || !plan) return;
    started.current = true;
    setState("loading");
    t0.current = performance.now();
    loadScript()
      .then(() => {
        if (!box.current || !window.WhopElements) throw new Error("whop");
        const thanks = `${location.origin}${returnPath}`;
        const h = window.WhopElements({ appearance: WHOP_APPEARANCE }).checkout.create({
          plan,
          metadata: { ...metaRef.current(), lang },
          returnUrl: thanks,
          locale: lang === "hi" ? "en" : lang,
          onComplete: (r: { result: string; paymentId?: string }) => {
            if (r.result === "payment" && r.paymentId) window.location.href = `${thanks}?payment=${encodeURIComponent(r.paymentId)}&status=succeeded`;
          },
          onLoadingChange: (v: boolean | { loading: boolean }) => {
            const loading = typeof v === "boolean" ? v : v?.loading;
            if (loading === false) setState("ready");
          },
        });
        h.create("checkout").mount(box.current);
        handle.current = h;
        // Por si Whop no avisa que terminó de cargar.
        setTimeout(() => setState((s) => (s === "loading" ? "ready" : s)), 6000);
      })
      .catch((e: Error) => { started.current = false; setState("error"); reportIssue(e?.message || "error", plan, performance.now() - t0.current); });
  }, [plan, returnPath, lang]);

  // Precarga lo antes posible: 1 s después de que carga la página, o antes si la persona hace scroll o toca la pantalla.
  // Así, cuando tocan "Comprar", el formulario ya está listo.
  useEffect(() => {
    const go = () => start();
    const t = setTimeout(go, 1000);
    const opts = { capture: true, passive: true, once: true } as const;
    window.addEventListener("pointerdown", go, opts);
    window.addEventListener("touchstart", go, opts);
    window.addEventListener("scroll", go, opts);
    return () => {
      clearTimeout(t);
      window.removeEventListener("pointerdown", go, opts);
      window.removeEventListener("touchstart", go, opts);
      window.removeEventListener("scroll", go, opts);
    };
  }, [start]);

  // Los botones de compra de la landing disparan "ma:checkout".
  useEffect(() => {
    const onBuy = () => {
      setOpen(true);
      // Si antes falló, al volver a abrir se intenta de nuevo (antes se quedaba igual).
      if (stateRef.current === "error") retryRef.current(); else start();
      onOpenRef.current();
    };
    window.addEventListener("ma:checkout", onBuy);
    return () => window.removeEventListener("ma:checkout", onBuy);
  }, [start]);

  // AddPaymentInfo: Whop no avisa cuando escriben (su formulario vive en un iframe y solo avisa al completar el pago).
  // Lo más cercano: la primera vez que el foco entra al formulario (tocan el correo o la tarjeta) con el panel abierto.
  useEffect(() => {
    let sent = false;
    const onBlur = () => setTimeout(() => {
      const el = document.activeElement;
      if (sent || !openRef.current || el?.tagName !== "IFRAME" || !box.current?.contains(el)) return;
      sent = true;
      payInfoRef.current?.();
    }, 0);
    window.addEventListener("blur", onBlur);
    return () => window.removeEventListener("blur", onBlur);
  }, []);

  // Si con el panel abierto no carga en 5 s, se ofrece pagar en la página de Whop (el webhook la reconoce por el plan).
  useEffect(() => {
    if (!open || state === "ready") { setSlow(false); return; }
    const id = setTimeout(() => { setSlow(true); reportIssue("slow", plan, performance.now() - t0.current); }, 5000);
    return () => clearTimeout(id);
  }, [open, state, plan]);

  // Pasos del loader mientras carga (solo con el panel abierto).
  useEffect(() => {
    if (!open || state !== "loading") return;
    setStep(0);
    const id = setInterval(() => setStep((s) => Math.min(s + 1, tx.steps.length - 1)), 900);
    return () => clearInterval(id);
  }, [open, state, tx.steps.length]);

  const close = useCallback(() => setOpen(false), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open, close]);

  const retry = () => { try { handle.current?.destroy(); } catch {} handle.current = null; if (box.current) box.current.innerHTML = ""; started.current = false; start(); };
  const retryRef = useRef(retry);
  retryRef.current = retry;
  const hostedUrl = `https://whop.com/checkout/${plan}/`;
  const ready = state === "ready";

  // El panel siempre está en la página (escondido mientras no se abre) para que el formulario de Whop se precargue.
  return (
    <div
      className={`ck-overlay wp-overlay${open ? " is-open" : ""}${className ? ` ${className}` : ""}`}
      role="dialog" aria-modal="true" aria-hidden={!open} aria-label={tx.secure}
      onClick={(e) => { if (e.target === e.currentTarget) close(); }}
    >
      <div className="ck-panel wc-panel">
        <div className="ck-head wp-head">
          <div className="ck-kicker"><Icon name="lock" /> {tx.secure}</div>
          <button type="button" className="ck-x" onClick={close} aria-label={tx.close}><Icon name="x" /></button>
        </div>
        <div className="wc-body">
          {!plan && <div className="wc-msg">{tx.soon}</div>}
          {plan && !ready && state !== "error" && (
            <div className="wp-loader" aria-live="polite">
              <div className="wp-bar"><span /></div>
              <ul className="wp-steps">
                {tx.steps.map((s, i) => (
                  <li key={s} className={i < step ? "is-done" : i === step ? "is-now" : ""}>
                    {i < step ? <Icon name="circle-check" /> : i === step ? <span className="ac-spin" aria-hidden="true" /> : <span className="wp-dot" />} {s}
                  </li>
                ))}
              </ul>
              <div className="wp-skel" aria-hidden="true"><i /><i /><i className="wp-skel-tall" /><i /><i className="wp-skel-btn" /></div>
              <ul className="wp-trust">
                {tx.trust.map((s) => <li key={s}><Icon name="circle-check" /> {s}</li>)}
              </ul>
            </div>
          )}
          {state === "error" && (
            <div className="wc-msg wp-error">{tx.failed} <button type="button" className="wp-retry" onClick={retry}>{tx.retry}</button></div>
          )}
          {plan && (slow || state === "error") && (
            <div className="wp-fallback">
              <p>{tx.slow}</p>
              <a className="wp-hosted" href={hostedUrl} onClick={() => reportIssue("hosted_click", plan, performance.now() - t0.current)}>{tx.hosted} →</a>
            </div>
          )}
          <div ref={box} className={`wc-frame wp-frame${ready ? " is-ready" : ""}`} />
        </div>
      </div>
    </div>
  );
}
