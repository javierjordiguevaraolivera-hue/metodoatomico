import type { Metadata } from "next";
import LegalPage from "@/components/LegalPage";

export const metadata: Metadata = { title: "Información legal y contacto · Método Atómico" };

export default function Page() {
  return <LegalPage slug="informacion-legal" title="Información legal y contacto" />;
}
