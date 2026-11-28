// Ressourcenblatt: Verbrauchszeilen getrennt nach Ursache (Prüfbericht W-13) – vorher stand der ganze Rest
// „Saldo − Grundproduktion − Gebäude“ bei Treibstoff als „Kraftwerk verbrennt“, auch in Kolonien ohne Kraftwerk.

export interface UseRow { label: string; perHour: number }

/**
 * Verbrauch je Stunde (negativ) einer Ressource: Unterhalt der Truppen (Proviant), Kraftwerk-Treibstoff, Kolonie-
 * Unterhalt und ein etwaiger Rest. `other` = Saldo − Grundproduktion − Gebäude (≤ 0, wie bisher).
 */
export function consumptionRows(res: string, other: number, parts: { fuelPerHour: number; colonyUpkeep: number }): UseRow[] {
  const rows: UseRow[] = [];
  let rest = other;
  const take = (label: string, amount: number) => {
    if (!(amount > 0.05)) return;
    rows.push({ label, perHour: -amount });
    rest += amount;
  };
  if (res === "treibstoff") take("Kraftwerk verbrennt", parts.fuelPerHour);
  take("Unterhalt der Kolonie", parts.colonyUpkeep);
  if (Math.abs(rest) > 0.05) rows.push({ label: res === "proviant" ? "Truppen essen (Unterhalt)" : "Verbrauch", perHour: rest });
  return rows;
}
