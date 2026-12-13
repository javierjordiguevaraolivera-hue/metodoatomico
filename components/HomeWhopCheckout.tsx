"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { CURRENCY, PRICE_USD, PRODUCT_NAME, WHOP_PLAN_HOME } from "@/lib/config";
import { track } from "@/lib/track-client";
import { attributionMetadata } from "@/lib/track-market";
import Icon from "./Icon";
import { type Handle, loadScript } from "./WhopCheckout";

// Checkout de la página principal con Whop (reemplaza a dLocal Go, que sigue en components/Checkout.tsx sin usarse).
// Se abre con los mismos botones de la landing (evento "ma:checkout"). El formulario de pago lo dibuja Whop.
// metadata.market = "home": así el webhook sabe que es una venta de la página principal (correo y píxeles de siempre).
export default function HomeWhopCheckout() {
  const [open, setOpen] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "error" | "soon">("loading");
  const box = useRef<HTMLDivElement>(null);
  const handle = useRef<Handle | null>(null);

  // Precarga el script al primer toque en cualquier botón de compra.
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if ((e.target as Element | null)?.closest?.('[data-checkout],[data-action="buyFromVideo"]')) loadScript().catch(() => {});
    };
    document.addEventListener("pointerdown", onDown, true);
    return () => document.removeEventListener("pointerdown", onDown, true);
  }, []);

  useEffect(() => {
    const onBuy = () => {
      setOpen(true);
      track("InitiateCheckout", { value: PRICE_USD, currency: CURRENCY, content_name: PRODUCT_NAME, content_type: "product", num_items: 1 });
    };
    window.addEventListener("ma:checkout", onBuy);
    return () => window.removeEventListener("ma:checkout", onBuy);
  }, []);

  useEffect(() => {
    if (!open) return;
    if (!WHOP_PLAN_HOME) { setState("soon"); return; }
    let cancelled = false;
    setState("loading");
    loadScript()
      .then(() => {
        if (cancelled || !box.current || !window.WhopElements) return;
        const thanks = `${location.origin}/gracias`;
        const h = window.WhopElements({ appearance: { theme: { appearance: "dark", accentColor: "green" } } }).checkout.create({
          plan: WHOP_PLAN_HOME,
          metadata: { ...attributionMetadata({ id: "home" }), lang: "es" },
          returnUrl: thanks,
          locale: "es",
          onComplete: (r: { result: string; paymentId?: string }) => {
            if (r.result === "payment" && r.paymentId) window.location.href = `${thanks}?payment=${encodeURIComponent(r.paymentId)}&status=succeeded`;
          },
          onLoadingChange: (loading: boolean) => { if (!loading && !cancelled) setState("ready"); },
        });
        h.create("checkout").mount(box.current);
        handle.current = h;
        setTimeout(() => { if (!cancelled) setState((s) => (s === "loading" ? "ready" : s)); }, 4000);
      })
      .catch(() => { if (!cancelled) setState("error"); });
    return () => {
      cancelled = true;
      try { handle.current?.destroy(); } catch {}
      handle.current = null;
    };
  }, [open]);

  const close = useCallback(() => setOpen(false), []);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", onKey); document.body.style.overflow = prev; };
  }, [open, close]);

  if (!open) return null;
  return (
    <div className="ck-overlay" role="dialog" aria-modal="true" aria-label="Pago seguro · Método Atómico" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="ck-panel wc-panel">
        <div className="ck-head">
          <div>
            <div className="ck-kicker"><Icon name="lock" /> Pago seguro</div>
            <div className="ck-title">{PRODUCT_NAME}</div>
          </div>
          <button type="button" className="ck-x" onClick={close} aria-label="Cerrar"><Icon name="x" /></button>
        </div>
        <div className="ck-sum">
          <div className="ck-amount">${PRICE_USD}<small>USD</small></div>
          <ul className="ck-tags">
            <li><Icon name="circle-check" /> Pago único</li>
            <li><Icon name="circle-check" /> Acceso de por vida</li>
            <li><Icon name="circle-check" /> Acceso inmediato al correo</li>
          </ul>
        </div>
        <div className="wc-body">
          {state === "loading" && <div className="wc-msg"><span className="ac-spin" aria-hidden="true" /> Cargando el pago seguro…</div>}
          {state === "soon" && <div className="wc-msg">El pago estará disponible en unos minutos. Vuelve a intentarlo pronto.</div>}
          {state === "error" && <div className="wc-msg">No pudimos cargar el pago. Revisa tu conexión y vuelve a intentarlo.</div>}
          <div ref={box} className="wc-frame" />
          <p className="ck-legal">Al comprar este producto digital acepto los <a href="/terminos-y-condiciones" target="_blank" rel="noopener">Términos y condiciones</a> y la <a href="/garantia-y-reembolsos" target="_blank" rel="noopener">Política de garantía y reembolsos</a>.</p>
          <p className="wc-fine"><Icon name="lock" /> Pago procesado de forma segura por Whop</p>
        </div>
      </div>
    </div>
  );
}
