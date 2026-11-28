// Vorschlag „kleinster siegreicher Verband“: nur Einheiten, die das Ziel erreichen (Prüfbericht K-5). Der Server lehnt
// einen Verband ab, wenn ein Flugzeugtyp die Luftlinie zum Ziel nicht schafft (game-core mission.ts out_of_range).

/** Filter je Einheit: Flugzeuge nur mit Reichweite ≥ Entfernung; ohne bekannte Entfernung alle. */
export function reachFilter(units: Record<string, { branch?: string; rangeKm?: number } | undefined>, distanceKm: number | undefined): (id: string) => boolean {
  return (id) => {
    const d = units[id];
    if (!d || d.branch !== "luft" || distanceKm === undefined) return true;
    return distanceKm <= (d.rangeKm ?? 0);
  };
}
