"use client";

import { CURRENCY, PRICE_USD, PRODUCT_NAME, WHOP_PLAN_HOME } from "@/lib/config";
import { track } from "@/lib/track-client";
import { attributionMetadata } from "@/lib/track-market";
import WhopPanel from "./WhopPanel";

// Checkout de la página principal con Whop (reemplaza a dLocal Go, que sigue en components/Checkout.tsx sin usarse).
// metadata.market = "home": así el webhook sabe que es una venta de la página principal (correo y píxeles de siempre).
const DATA = { value: PRICE_USD, currency: CURRENCY, content_name: PRODUCT_NAME, content_type: "product" };
let addedToCart = false; // AddToCart una sola vez por visita; InitiateCheckout cada vez que abren el pago.

export default function HomeWhopCheckout() {
  return (
    <WhopPanel
      plan={WHOP_PLAN_HOME}
      lang="es"
      returnPath="/gracias"
      metadata={() => attributionMetadata({ id: "home" })}
      onOpen={() => {
        if (!addedToCart) { addedToCart = true; track("AddToCart", { ...DATA, num_items: 1 }); }
        track("InitiateCheckout", { ...DATA, num_items: 1 });
      }}
      onPaymentInfo={() => track("AddPaymentInfo", DATA)}
    />
  );
}
