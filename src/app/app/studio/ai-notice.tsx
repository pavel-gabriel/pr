/**
 * Mențiune discretă pentru conținutul generat cu AI. Doar afișare — nu
 * atinge logica de generare. Nu invocă niciun temei legal anume.
 */
export function AiNotice({ withSuggestion = false }: { withSuggestion?: boolean }) {
  return (
    <p className="mt-2 text-xs text-neutral-500">
      <span aria-hidden="true">🤖 </span>
      Generat automat cu inteligență artificială — verifică rezultatul înainte
      de publicare.
      {withSuggestion &&
        " Când legea sau platforma o cere, menționează că materialul este generat cu AI."}
    </p>
  );
}
