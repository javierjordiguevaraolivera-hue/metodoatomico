// Datos del producto y de las cuentas. Lo secreto vive en variables de entorno (ver .env.example).

export const PRODUCT_NAME = "Método Atómico";
export const PRICE_USD = 25;
export const CURRENCY = "USD";

export const META_PIXEL_ID = process.env.NEXT_PUBLIC_META_PIXEL_ID || "28161017416906832";
// TikTok: píxel + Events API (TIKTOK_ACCESS_TOKEN)
export const TIKTOK_PIXEL_ID = process.env.NEXT_PUBLIC_TIKTOK_PIXEL_ID || "DBKUCKRC77U4VUSMEKA0";

// "production" usa las llaves y el checkout reales; cualquier otro valor usa el sandbox de dLocal Go.
export const DLOCALGO_LIVE = process.env.NEXT_PUBLIC_DLOCALGO_ENV === "production";
export const DLOCALGO_SDK_URL = DLOCALGO_LIVE
  ? "https://checkout.dlocalgo.com/js/dlocalgo-smartfields-bundled.js"
  : "https://checkout-sbx.dlocalgo.com/js/dlocalgo-smartfields-bundled.js";

// Whop: checkout de la página principal (Latam y resto del mundo) desde que dLocal Go cerró la cuenta.
// Si todavía no hay plan propio, usa el de /us (mismo precio, $25 USD).
const planOrEmpty = (v?: string) => (v && /^plan_[A-Za-z0-9]+$/.test(v.trim()) ? v.trim() : "");
// Solo se acepta un ID de plan ("plan_…"); un ID de producto ("prod_…") rompe el checkout.
export const WHOP_PLAN_HOME = planOrEmpty(process.env.NEXT_PUBLIC_WHOP_PLAN_LATAM) || planOrEmpty(process.env.NEXT_PUBLIC_WHOP_PLAN_US);
