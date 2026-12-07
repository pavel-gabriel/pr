import Link from "next/link";

/** Navigare între pagini (`?pagina=N`); nu randează nimic dacă e o singură pagină. */
export function Pagination({
  basePath,
  page,
  totalPages,
}: {
  basePath: string;
  page: number;
  totalPages: number;
}) {
  if (totalPages <= 1) return null;
  const href = (p: number) => (p <= 1 ? basePath : `${basePath}?pagina=${p}`);
  const linkClass =
    "rounded-lg border border-neutral-200 bg-white px-4 py-2 text-sm hover:border-orange-600 hover:text-orange-700";
  return (
    <nav aria-label="Paginare" className="mt-8 flex items-center justify-between gap-3">
      {page > 1 ? (
        <Link href={href(page - 1)} rel="prev" className={linkClass}>
          ← Pagina anterioară
        </Link>
      ) : (
        <span />
      )}
      <span className="text-sm text-neutral-500">
        Pagina {page} din {totalPages}
      </span>
      {page < totalPages ? (
        <Link href={href(page + 1)} rel="next" className={linkClass}>
          Pagina următoare →
        </Link>
      ) : (
        <span />
      )}
    </nav>
  );
}

/** Numărul paginii din query string: întreg între 1 și 1000, altfel 1. */
export function parsePage(value: string | undefined): number {
  const n = parseInt(value ?? "", 10);
  return Number.isFinite(n) && n >= 1 && n <= 1000 ? n : 1;
}
