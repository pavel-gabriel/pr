/** Învelișul comun al paginilor de text (legal / informare). */
export function LegalPage({
  title,
  updated,
  children,
}: {
  title: string;
  updated?: string;
  children: React.ReactNode;
}) {
  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <article className="text-sm leading-6 text-neutral-700 [&_a]:font-medium [&_a]:text-orange-800 [&_a]:underline [&_h2]:mb-2 [&_h2]:mt-8 [&_h2]:text-base [&_h2]:font-bold [&_h2]:text-neutral-900 [&_p]:mt-2 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:space-y-1 [&_ul]:pl-5 [&_ol]:mt-2 [&_ol]:list-decimal [&_ol]:space-y-1 [&_ol]:pl-5">
        <h1 className="text-2xl font-bold text-neutral-900">{title}</h1>
        {updated && <p className="mt-1 text-neutral-500">Ultima actualizare: {updated}</p>}
        {children}
      </article>
    </main>
  );
}
