"use client";

import type { Market } from "@/lib/markets";
import { attributionMetadata, trackMarket } from "@/lib/track-market";
import WhopPanel from "./WhopPanel";

// Checkout de Whop para /us e /india (mismo panel que la página principal, con el plan y los píxeles del mercado).
let addedToCart = false; // AddToCart una sola vez por visita; InitiateCheckout cada vez que abren el pago.

export default function WhopCheckout({ market }: { market: Market }) {
  return (
    <WhopPanel
      plan={market.whopPlan}
      lang={market.lang}
      returnPath={`/${market.id}/thanks`}
      metadata={() => attributionMetadata(market)}
      onOpen={() => {
        if (!addedToCart) { addedToCart = true; trackMarket(market, "AddToCart"); }
        trackMarket(market, "InitiateCheckout");
      }}
      onPaymentInfo={() => trackMarket(market, "AddPaymentInfo")}
    />
  );
}
