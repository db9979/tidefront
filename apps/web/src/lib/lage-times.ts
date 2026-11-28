// Lagezentrum: Zeitpunkte in Text und zweiter Zeile setzt die Oberfläche ein (Platzhalter {t0}, {t1} … aus `subAt`),
// in derselben Zeitzone wie die Uhrzeit rechts – vorher stand im Text fertige Spielzeit (Europe/Berlin), rechts die
// Gerätezeit (Prüfbericht W-7).

/** Ersetzt {tN} durch `fmt(times[N])`; ohne Zeitpunkt bleibt „?“. */
export function fillTimes(text: string, times: readonly number[] | undefined, fmt: (ms: number) => string): string {
  if (!text.includes("{t")) return text;
  return text.replace(/\{t(\d+)\}/g, (_m, i: string) => {
    const ms = times?.[Number(i)];
    return typeof ms === "number" ? fmt(ms) : "?";
  });
}
