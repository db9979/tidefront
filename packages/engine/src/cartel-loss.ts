// Kartell-Überfall (v1.35, Nutzerentscheid 2): bleibender Verlust eines Überfalls (Plünderung + endgültig verlorene
// Einheiten und Anlagen, zum Richtpreis) in Stunden Produktion des Hafens. Steht im Bericht (report.lossHours) und in
// der Berichtsansicht/E-Mail, damit die Kosten der Flotte daheim sichtbar sind.
import { productionRates, type BaseState, type BattleReport, type Modifiers } from "@tidefront/game-core";
import { balance } from "./context.ts";
import { resValue, unitValue } from "./scoring.ts";

/** Bleibender Verlust (Richtwert): Plünderung plus Verluste des Verteidigers abzüglich Rückkehrer aus Lazarett/Reparatur. */
export function cartelLossValue(report: BattleReport): number {
  let loss = resValue(report.loot);
  for (const [id, n] of Object.entries(report.defender.losses ?? {})) loss += Math.max(0, n - (report.defender.returned?.[id] ?? 0)) * unitValue(id);
  return loss;
}

/**
 * Mittlere Bruttoproduktion des Hafens (Grundproduktion + Gebäude, Richtwert je Stunde) über die 24 h ab `atMs`, stündlich gemessen: unabhängig
 * von Tageszeit (Sonne, Wind) und Unterhalt (Prüfbericht W-10: vorher Netto-Rate genau zur Überfallstunde).
 */
export function meanProductionValue(state: BaseState, mods: Modifiers | undefined, atMs: number): number {
  let sum = 0;
  const trickle = resValue(balance.baseTricklePerHour); // Grundproduktion des Hafens zählt mit (auch ohne Gebäude)
  for (let h = 0; h < 24; h++) sum += trickle + resValue(productionRates(state, balance, mods, atMs + h * 3_600_000).buildingPerHour);
  return sum / 24;
}

/** Verlust in Stunden Produktion (mittlere Gebäudeproduktion über 24 h, eine Nachkommastelle); ohne Produktion null. */
export function cartelLossHours(state: BaseState, report: BattleReport, mods: Modifiers | undefined, atMs: number): number | null {
  const perHour = meanProductionValue(state, mods, atMs);
  if (!(perHour > 0)) return null;
  return Math.round((cartelLossValue(report) / perHour) * 10) / 10;
}
