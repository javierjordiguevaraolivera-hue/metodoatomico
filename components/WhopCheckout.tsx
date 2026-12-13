"use client";

import type { Market } from "@/lib/markets";
import { attributionMetadata, trackMarket } from "@/lib/track-market";
import WhopPanel from "./WhopPanel";

// Checkout de Whop para /us e /india (mismo panel que la página principal, con el plan y los píxeles del mercado).
export default function WhopCheckout({ market }: { market: Market }) {
  return (
    <WhopPanel
      plan={market.whopPlan}
      lang={market.lang}
      returnPath={`/${market.id}/thanks`}
      metadata={() => attributionMetadata(market)}
      onOpen={() => trackMarket(market, "InitiateCheckout")}
    />
  );
}
