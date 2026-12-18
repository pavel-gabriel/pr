import type { Metadata } from "next";
import Link from "next/link";
import { SITE_NAME } from "@/lib/types";
import { ANPC_URL, COMPANY, SAL_URL } from "@/lib/company";
import { AssistantWidget } from "@/components/assistant-widget";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: `${SITE_NAME} — afacerile bune din orașul tău`,
    template: `%s | ${SITE_NAME}`,
  },
  description:
    "Descoperă restaurante, cafenele și servicii locale — cu poze, video și rating. Promovează-ți gratuit afacerea în orașul tău.",
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ro">
      <body className="min-h-screen bg-neutral-50 antialiased">
        <header className="border-b border-neutral-200 bg-white">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
            <Link href="/" className="text-lg font-bold tracking-tight">
              {SITE_NAME.split(" ")[0]}{" "}
              <span className="text-orange-600">
                {SITE_NAME.split(" ").slice(1).join(" ")}
              </span>
            </Link>
            <nav className="flex items-center gap-4 text-sm">
              <Link href="/cont" className="hover:text-orange-600">
                Contul meu
              </Link>
              <Link
                href="/cont/adauga"
                className="rounded-lg bg-orange-600 px-4 py-2 font-medium text-white hover:bg-orange-700"
              >
                Adaugă-ți afacerea
              </Link>
            </nav>
          </div>
        </header>
        {children}
        <AssistantWidget />
        <footer className="mt-16 border-t border-neutral-200 bg-white py-8 text-sm text-neutral-600">
          <div className="mx-auto grid max-w-6xl gap-8 px-4 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <p className="font-semibold text-neutral-900">{COMPANY.name}</p>
              <p className="mt-1">Operatorul {SITE_NAME}</p>
              <dl className="mt-2 space-y-0.5">
                <div>CUI: {COMPANY.cui}</div>
                <div>Nr. ordine în registrul comerțului: {COMPANY.regCom}</div>
                <div>Sediul social: {COMPANY.address}</div>
                <div>
                  Email:{" "}
                  <a href={`mailto:${COMPANY.email}`} className="underline hover:text-orange-700">
                    {COMPANY.email}
                  </a>
                </div>
                <div>
                  Telefon:{" "}
                  <a href={`tel:${COMPANY.phone}`} className="underline hover:text-orange-700">
                    {COMPANY.phoneDisplay}
                  </a>
                </div>
              </dl>
            </div>
            <nav aria-label="Informații legale">
              <p className="font-semibold text-neutral-900">Informații</p>
              <ul className="mt-1 space-y-1">
                <li><Link href="/termeni" className="underline hover:text-orange-700">Termeni și condiții</Link></li>
                <li><Link href="/confidentialitate" className="underline hover:text-orange-700">Politica de confidențialitate</Link></li>
                <li><Link href="/clasament" className="underline hover:text-orange-700">Cum ordonăm rezultatele (reclame)</Link></li>
                <li><Link href="/semnaleaza" className="underline hover:text-orange-700">Semnalează o listare</Link></li>
                <li><Link href="/contact" className="underline hover:text-orange-700">Contact</Link></li>
              </ul>
            </nav>
            <nav aria-label="Protecția consumatorilor">
              <p className="font-semibold text-neutral-900">Protecția consumatorilor</p>
              <ul className="mt-1 space-y-1">
                <li>
                  <a href={ANPC_URL} rel="noopener noreferrer" className="underline hover:text-orange-700">
                    ANPC — Autoritatea Națională pentru Protecția Consumatorilor
                  </a>
                </li>
                <li>
                  <a href={SAL_URL} rel="noopener noreferrer" className="underline hover:text-orange-700">
                    SAL — soluționarea alternativă a litigiilor
                  </a>
                </li>
              </ul>
            </nav>
          </div>
          <p className="mx-auto mt-8 max-w-6xl px-4 text-neutral-500">
            © {new Date().getFullYear()} {SITE_NAME}
          </p>
        </footer>
      </body>
    </html>
  );
}
