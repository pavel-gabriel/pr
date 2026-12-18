/**
 * Datele de identificare ale operatorului (legea comerțului electronic).
 * Valorile vin din variabile de mediu (NEXT_PUBLIC_*, inlinate la build); cât
 * timp lipsesc, se afișează „(de completat)” ca să se vadă imediat în footer.
 * Același set de variabile ca în aplicația principală (FTF Consulting).
 */
const PLACEHOLDER = "(de completat)";

function envOrPlaceholder(value: string | undefined): string {
  const trimmed = value?.trim();
  return trimmed ? trimmed : PLACEHOLDER;
}

export const COMPANY = {
  name: "FTF Consulting",
  cui: envOrPlaceholder(process.env.NEXT_PUBLIC_COMPANY_CUI),
  regCom: envOrPlaceholder(process.env.NEXT_PUBLIC_COMPANY_REGCOM),
  address: envOrPlaceholder(process.env.NEXT_PUBLIC_COMPANY_ADDRESS),
  email: "contact@ftfconsulting.ro",
  phone: "+40785727041",
  phoneDisplay: "0785 727 041",
} as const;

/** Linkurile oficiale pentru protecția consumatorilor (ODR a fost închisă în iulie 2025). */
export const ANPC_URL = "https://anpc.ro";
export const SAL_URL = "https://anpc.ro/ce-este-sal/";

/** Data ultimei actualizări a documentelor legale. */
export const LEGAL_UPDATED = "18 decembrie 2026";
