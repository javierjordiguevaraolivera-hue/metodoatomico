// Estilo del checkout de Whop con los colores de la marca (morado de la página, botón verde).
// Nombres de las partes: https://docs.whop.com/elements/latest/checkout/checkout.md (sección Styling).
// Se ocultan solo cosas repetidas o que no aplican: el logo/vendedor de arriba y "Compro en nombre de una empresa".
// El precio de Whop se deja: es el monto exacto que se cobra (en moneda local y con impuesto si corresponde).
const field = { backgroundColor: "#120A2A", borderColor: "#35276A" };

export const WHOP_APPEARANCE = {
  theme: { appearance: "dark", accentColor: "green", grayColor: "mauve" },
  variables: { "--radius": "14px" },
  classes: {
    "whop-Checkout": { background: "transparent" },
    "whop-CheckoutLayout": { background: "transparent" },
    "whop-CheckoutCollection": { background: "transparent", padding: "0" },
    "whop-CheckoutSummaryHead": { display: "none" },
    "whop-CheckoutSeller": { display: "none" },
    "whop-CheckoutSellerLogo": { display: "none" },
    "whop-CheckoutDetailsToggle": { display: "none" },
    "whop-CheckoutCompanyPurchase": { display: "none" },
    // "Pago único." ya va en nuestro encabezado (WhopPanel).
    "whop-CheckoutPriceContext": { display: "none" },
    "whop-PaymentMethods": { backgroundColor: "#160E33", borderColor: "#35276A" },
    "whop-EmailInput": field,
    "whop-PaymentFieldInput": field,
    "whop-AddressFieldInput": field,
    "whop-AddressFieldSelect": field,
    "whop-AddressSearchInput": field,
    "whop-CheckoutPayButton": { backgroundColor: "#119564", color: "#FFFFFF", fontWeight: "800", fontSize: "18px", minHeight: "54px" },
  },
};
