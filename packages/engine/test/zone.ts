// Hilfen zur steuerbaren Uhr der Server-Tests (setup.ts, ENTSCHEIDUNGEN-9).
import { gameTimeZone } from "@tidefront/game-core";

/** Spielzeitzone für die Dauer eines Tests ausdrücklich setzen (z. B. Tests der Produktionszeitzone Europe/Berlin). */
export function useGameZone(t: { after: (fn: () => void) => void }, tz: string): void {
  const prev = process.env.TZ;
  process.env.TZ = tz;
  t.after(() => { process.env.TZ = prev; });
}

/** Zeitpunkt `hour`:00 Ortszeit der Spielzeitzone, `days` Tage nach heute (Ortszeit). */
export function localTimeMs(hour: number, days = 0, nowMs = Date.now()): number {
  const tz = gameTimeZone();
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" }).formatToParts(nowMs);
  const get = (k: string) => Number(parts.find((p) => p.type === k)!.value);
  // Versatz der Zone jetzt: Ortszeit als UTC gelesen minus echte Zeit (Etc/GMT-Zonen haben keine Sommerzeit).
  const offset = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second")) - Math.floor(nowMs / 1000) * 1000;
  return Date.UTC(get("year"), get("month") - 1, get("day") + days, hour, 0, 0, 0) - offset;
}
