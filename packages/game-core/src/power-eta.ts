// Dauer-Prognose mit Strom (Ausbildung Rang 3, Forschung Rang 4): genau die Fertigstellung, die der Server beim Start
// festschreiben würde (startTraining/startResearch rechnen poweredFinishMs mit dem eigenen Bedarf des Auftrags). Die
// Nenndauer der Ansicht kennt den Strommangel nicht – bei knappem Netz läuft ein Auftrag bis ×4 länger (minSpeed).
import type { Balance, BaseState } from "./types.ts";
import type { Modifiers } from "./modifiers.ts";
import { startTraining, trainingSecondsPerUnit } from "./units.ts";
import { researchSeconds, researchState, startResearch } from "./research.ts";
import { buildingLevel } from "./economy.ts";

export interface PoweredEta {
  /** Dauer bis zur Fertigstellung wie beim Start (Sekunden). */
  seconds: number;
  /** Nenndauer ohne Strom. */
  nominal: number;
}

/** Ausbildung von `count` × `id` jetzt in Auftrag gegeben (ggf. eingereiht); null, wenn der Start scheitern würde (Ressourcen, Platz …). */
export function trainingEta(base: BaseState, id: string, count: number, nowMs: number, balance: Balance, mods?: Modifiers): PoweredEta | null {
  const r = startTraining(base, id, count, nowMs, balance, mods);
  if (!r.ok) return null;
  const def = balance.units[id];
  const seconds = (r.order.finishesAt - r.order.startedAt) / 1000; // eingereiht: Dauer ab eigenem Start
  const nominal = def ? trainingSecondsPerUnit(id, buildingLevel(base, def.builtIn ?? ""), balance, mods) * count : seconds;
  return { seconds, nominal };
}

/** Forschung `techId` jetzt gestartet (mit Durchbruch „halbe Dauer“); null, wenn der Start scheitern würde. */
export function researchEta(base: BaseState, techId: string, nowMs: number, balance: Balance, mods?: Modifiers): PoweredEta | null {
  const r = startResearch(base, techId, nowMs, balance, mods, 1);
  if (!r.ok) return null;
  const rs = researchState(base);
  const half = rs.halfNext === true ? (balance.research!.breakthrough?.speedFactor ?? 1) : 1;
  const level = rs.levels[techId] ?? 0;
  const nominal = researchSeconds(techId, level, buildingLevel(base, balance.research!.building), balance, mods) * half;
  return { seconds: (r.order.finishesAt - nowMs) / 1000, nominal };
}
