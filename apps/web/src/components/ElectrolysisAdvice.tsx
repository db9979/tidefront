// Gebäudeblatt der Elektrolyse (v1.38, Welle 5, M-06): was die nächste Stufe nach der Stromvorhersage der nächsten
// Stunden bringt und ob sie sich lohnt. Rechnung in game-core (electrolysisAdvice), Daten aus der Stromkurve der Basis.
import { electrolysisAdvice, ELECTROLYSIS_GOOD_DAYS, type Balance as CoreBalance } from "@tidefront/game-core";
import type { Balance, BaseData } from "../lib/trpc.ts";
import { fmtNum } from "../lib/names.ts";

export function ElectrolysisAdvice({ base, level, balance }: { base: BaseData; level: number; balance: Balance }) {
  const a = electrolysisAdvice(base.grid.curve, level, balance as unknown as CoreBalance);
  if (!a) return null;
  const days = a.paybackDays;
  const cable = base.grid.curve.some((h) => h.surplus.cable > 0); // Seekabel: Überschuss geht erst in die Elektrolyse
  return (
    <p className={`text-sm mb-3 ${a.worth ? "text-moos" : "text-brass-300"}`} data-testid="electrolysis-advice">
      Nach der Stromvorhersage ({base.grid.curve.length} h) brächte Stufe {level + 1} etwa <strong className="mono">{fmtNum(a.extraFuelPerDay, 1)}</strong> Treibstoff je Tag mehr
      {a.storageFull && (days === null || !a.worth) ? " – das Treibstofflager ist voll: Mehr Elektrolyse nimmt nur auf, was verbraucht wird, der Rest verfällt."
        : days === null ? " – es bleibt kein Ökostrom übrig. Erst mehr Wind und Sonne bauen (Überschuss nach Bedarf und Speicher)."
        : a.worth ? ` – die Baukosten sind in etwa ${fmtNum(Math.ceil(days))} Tagen wieder eingespielt.`
        : ` – die Baukosten wären erst nach etwa ${fmtNum(Math.ceil(days))} Tagen wieder eingespielt (lohnend bis ${ELECTROLYSIS_GOOD_DAYS} Tage). Erst mehr Wind und Sonne bauen.`}
      {cable && " Die Elektrolyse hat Vorrang vor dem Seekabel: Jede Stufe kürzt den Strom, der ins Kabel geht."}
    </p>
  );
}
