import Link from "next/link";
import { COMPANY } from "@/lib/site";

const NAV = [
  { href: "/servicii", label: "Servicii" },
  { href: "/preturi", label: "Prețuri" },
  { href: "/despre", label: "Despre" },
  { href: "/contact", label: "Contact" },
];

/**
 * JSON.stringify nu escapează `<`, `>`, `&` sau separatorii de linie U+2028/
 * U+2029, deci un text care conține `</script>` ar ieși din element. Datele
 * de aici sunt constante, dar escapăm oricum — e gratis și previne o breșă
 * dacă vreodată ajunge aici conținut din baza de date.
 */
function safeJsonLd(data: object): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

export function JsonLd({ data }: { data: object }) {
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: safeJsonLd(data) }}
    />
  );
}

export function SiteHeader() {
  return (
    <header className="border-b border-neutral-200 bg-white">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-4 py-4">
        <Link href="/" className="text-lg font-bold tracking-tight">
          FTF<span className="text-emerald-600"> Consulting</span>
        </Link>
        <nav aria-label="Navigare principală" className="flex flex-wrap items-center gap-x-5 gap-y-1 text-sm">
          {NAV.map((n) => (
            <Link key={n.href} href={n.href} className="hover:text-emerald-600">
              {n.label}
            </Link>
          ))}
          <Link href="/login" className="hover:text-emerald-600">
            Autentificare
          </Link>
          <Link
            href="/register"
            className="rounded-lg bg-emerald-600 px-3 py-1.5 font-medium text-white hover:bg-emerald-700"
          >
            Începe gratuit
          </Link>
        </nav>
      </div>
    </header>
  );
}

export function SiteFooter() {
  return (
    <footer className="border-t border-neutral-200 bg-white">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 text-sm text-neutral-600 sm:grid-cols-3">
        <div>
          <p className="font-bold text-neutral-900">FTF Consulting</p>
          <p className="mt-2">Promovare online pentru afaceri locale.</p>
          <p className="mt-2 break-words">
            <a href={`mailto:${COMPANY.email}`} className="hover:text-emerald-600">
              {COMPANY.email}
            </a>
          </p>
          <p>
            <a href={`tel:${COMPANY.phone}`} className="hover:text-emerald-600">
              {COMPANY.phoneDisplay}
            </a>
          </p>
          <p className="mt-2">
            <a
              href={COMPANY.facebook}
              target="_blank"
              rel="noopener noreferrer"
              className="hover:text-emerald-600"
            >
              Facebook
            </a>
          </p>
        </div>
        <nav aria-label="Link-uri utile">
          <p className="font-bold text-neutral-900">Link-uri utile</p>
          <ul className="mt-2 space-y-1">
            <li><Link href="/servicii" className="hover:text-emerald-600">Servicii</Link></li>
            <li><Link href="/preturi" className="hover:text-emerald-600">Prețuri</Link></li>
            <li><Link href="/seo" className="hover:text-emerald-600">Audit SEO gratuit</Link></li>
            <li><Link href="/despre" className="hover:text-emerald-600">Despre</Link></li>
            <li><Link href="/contact" className="hover:text-emerald-600">Contact</Link></li>
            <li><Link href="/termeni" className="hover:text-emerald-600">Termeni și condiții</Link></li>
            <li><Link href="/confidentialitate" className="hover:text-emerald-600">Confidențialitate</Link></li>
          </ul>
        </nav>
        <nav aria-label="Informații utile">
          <p className="font-bold text-neutral-900">Informații utile</p>
          <ul className="mt-2 space-y-1">
            <li>
              <a href="https://anpc.ro" target="_blank" rel="noopener noreferrer" className="hover:text-emerald-600">
                ANPC
              </a>
            </li>
            <li>
              <a href="https://anpc.ro/ce-este-sal/" target="_blank" rel="noopener noreferrer" className="hover:text-emerald-600">
                SAL
              </a>
            </li>
          </ul>
        </nav>
      </div>
      <div className="mx-auto max-w-6xl px-4 pb-8 text-xs leading-5 text-neutral-500">
        <p className="font-medium text-neutral-700">Date de identificare</p>
        <p className="mt-1 break-words">
          {COMPANY.name} · CUI: {COMPANY.cui} · Nr. ordine în registrul
          comerțului: {COMPANY.regCom} · Sediul social: {COMPANY.address}
        </p>
      </div>
      <p className="border-t border-neutral-100 py-4 text-center text-xs text-neutral-500">
        © {new Date().getFullYear()} FTF Consulting. Toate drepturile rezervate.
      </p>
    </footer>
  );
}

export function PageShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900">
      <SiteHeader />
      <main>{children}</main>
      <SiteFooter />
    </div>
  );
}

export function Hero({
  eyebrow,
  title,
  lead,
  children,
}: {
  eyebrow?: string;
  title: string;
  lead: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="mx-auto max-w-4xl px-4 py-14 text-center sm:py-20">
      {eyebrow && (
        <p className="mb-4 inline-block rounded-full bg-emerald-50 px-4 py-1 text-sm font-medium text-emerald-700">
          {eyebrow}
        </p>
      )}
      <h1 className="text-3xl font-bold tracking-tight sm:text-5xl">{title}</h1>
      <p className="mx-auto mt-4 max-w-2xl text-neutral-600">{lead}</p>
      {children && <div className="mt-8 flex flex-wrap justify-center gap-3">{children}</div>}
    </section>
  );
}

export function ButtonLink({
  href,
  children,
  variant = "primary",
}: {
  href: string;
  children: React.ReactNode;
  variant?: "primary" | "secondary";
}) {
  const cls =
    variant === "primary"
      ? "bg-emerald-600 text-white hover:bg-emerald-700"
      : "border border-neutral-300 bg-white hover:border-emerald-600 hover:text-emerald-600";
  return (
    <Link href={href} className={`rounded-lg px-5 py-2.5 font-medium ${cls}`}>
      {children}
    </Link>
  );
}

export function Section({
  title,
  intro,
  children,
}: {
  title: string;
  intro?: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mx-auto max-w-6xl px-4 py-10">
      <h2 className="text-2xl font-bold">{title}</h2>
      {intro && <p className="mt-2 max-w-2xl text-neutral-600">{intro}</p>}
      <div className="mt-6">{children}</div>
    </section>
  );
}

export function Card({
  title,
  children,
  href,
  cta,
}: {
  title: string;
  children: React.ReactNode;
  href?: string;
  cta?: string;
}) {
  return (
    <div className="flex flex-col rounded-2xl border border-neutral-200 bg-white p-6 shadow-sm">
      <h3 className="font-bold">{title}</h3>
      <div className="mt-2 flex-1 text-sm leading-6 text-neutral-600">{children}</div>
      {href && (
        <Link href={href} className="mt-4 text-sm font-medium text-emerald-700 hover:underline">
          {cta ?? "Află mai multe"} →
        </Link>
      )}
    </div>
  );
}

export function CardGrid({ children, cols = 3 }: { children: React.ReactNode; cols?: 2 | 3 }) {
  return (
    <div className={`grid gap-5 sm:grid-cols-2 ${cols === 3 ? "lg:grid-cols-3" : ""}`}>{children}</div>
  );
}

export function CtaBand({
  title,
  text,
  children,
}: {
  title: string;
  text: string;
  children: React.ReactNode;
}) {
  return (
    <section className="mx-auto max-w-6xl px-4 py-10">
      <div className="rounded-2xl bg-emerald-600 px-6 py-10 text-center text-white">
        <h2 className="text-2xl font-bold">{title}</h2>
        <p className="mx-auto mt-2 max-w-xl text-emerald-50">{text}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">{children}</div>
      </div>
    </section>
  );
}

export function LightButton({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <Link href={href} className="rounded-lg bg-white px-5 py-2.5 font-medium text-emerald-700 hover:bg-emerald-50">
      {children}
    </Link>
  );
}
