// „Lager voll“ (Lage „Nächster lohnender Besuch“, Ressourcenblatt): Zeitpunkt, zu dem ein Rohstoff die Lagergrenze
// erreicht – mit der echten Fortschreibung (integrateGrid: Sonne, Wind, Speicher, Kraftwerk-Treibstoff ändern die Rate
// Stück für Stück), nicht mit der Rate dieses Augenblicks (Prüfbericht W-5: bis zu Tage daneben).
import type { Balance, BaseState } from "./types.ts";
import type { Modifiers } from "./modifiers.ts";
import { integrateGrid } from "./power.ts";
import { storageCapacity } from "./economy.ts";

/**
 * Je Rohstoff der früheste Zeitpunkt (ms) bis `untilMs`, an dem er die Lagergrenze erreicht; fehlt ein Rohstoff, wird er
 * im Fenster nicht voll (oder ist es schon). `base` muss bis `nowMs` fortgeschrieben sein.
 */
export function storageFullTimes(base: BaseState, nowMs: number, untilMs: number, balance: Balance, mods?: Modifiers): Record<string, number> {
  const cap = storageCapacity(base, balance, mods);
  const stock: Record<string, number> = {};
  for (const r of balance.resources) stock[r] = base.resources[r] ?? 0;
  const out: Record<string, number> = {};
  const open = new Set(balance.resources.filter((r) => stock[r] < cap));
  if (open.size === 0) return out;
  integrateGrid({ ...base, resUpdatedAt: nowMs }, untilMs, balance, mods, (snap, a, b) => {
    const hours = (b - a) / 3_600_000;
    for (const r of [...open]) {
      const rate = snap.perHour[r] ?? 0;
      if (rate > 0 && stock[r] + rate * hours >= cap) {
        out[r] = Math.round(a + ((cap - stock[r]) / rate) * 3_600_000);
        open.delete(r);
      } else stock[r] = Math.max(0, stock[r] + rate * hours);
    }
    return open.size === 0;
  });
  return out;
}

/** Frühester voller Rohstoff im Fenster; null, wenn keiner voll wird. */
export function firstStorageFull(base: BaseState, nowMs: number, untilMs: number, balance: Balance, mods?: Modifiers): { atMs: number; res: string } | null {
  let best: { atMs: number; res: string } | null = null;
  for (const [res, atMs] of Object.entries(storageFullTimes(base, nowMs, untilMs, balance, mods))) if (!best || atMs < best.atMs) best = { atMs, res };
  return best;
}

/**
 * Unterhalt einer Kolonie je Stunde und Rohstoff, wie productionRates ihn abzieht (je Tag, höchstens die eigene
 * Gebäudeproduktion); leer im Heimathafen. Für das Ressourcenblatt getrennt vom Kraftwerk-Treibstoff (W-13).
 */
export function colonyUpkeepPerHour(base: BaseState, buildingPerHour: Record<string, number>, balance: Balance): Record<string, number> {
  const up = base.colony ? balance.expansion?.colonyUpkeepPerDay : undefined;
  const out: Record<string, number> = {};
  if (up) for (const [r, v] of Object.entries(up)) out[r] = Math.min(Math.max(0, v) / 24, Math.max(0, buildingPerHour[r] ?? 0));
  return out;
}
