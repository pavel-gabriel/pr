import Link from "next/link";

/** Nota scurtă din paginile de rezultate: ce înseamnă „Promovat” și cum e ordonată lista. */
export function RankingNotice({ className = "" }: { className?: string }) {
  return (
    <p
      className={`rounded-lg border border-neutral-200 bg-white px-4 py-3 text-sm text-neutral-700 ${className}`}
    >
      <strong className="text-neutral-900">Cum sunt ordonate rezultatele:</strong>{" "}
      listările marcate <span className="font-semibold text-orange-800">„Promovat”</span>{" "}
      sunt reclame plătite și apar primele; restul sunt ordonate de la cele mai
      noi. Notele afișate sunt declarate de firme și nu influențează ordinea.{" "}
      <Link href="/clasament" className="font-medium text-orange-800 underline">
        Vezi detaliile
      </Link>
      .
    </p>
  );
}
