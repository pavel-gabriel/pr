/**
 * Eticheta obligatorie pentru plasările plătite (Directiva 2005/29/CE, Anexa I
 * pct. 11a). Se afișează pe ORICE listare cu `is_featured`, în toate locurile
 * unde apare. Fundal închis + alb = contrast peste 5:1; nu depinde de hover.
 */
export function PromotedBadge({
  size = "md",
  className = "",
}: {
  size?: "sm" | "md";
  className?: string;
}) {
  const sizing =
    size === "sm" ? "px-2 py-0.5 text-xs" : "px-3 py-1 text-sm";
  return (
    <span
      className={`inline-flex items-center gap-1 whitespace-nowrap rounded-full bg-orange-800 font-bold text-white ring-2 ring-white ${sizing} ${className}`}
    >
      <span aria-hidden="true">★</span>
      Promovat
      <span className="font-medium"> · reclamă</span>
    </span>
  );
}
