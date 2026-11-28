// Dauer-Prognose mit Strom für die Oberfläche (Ausbildung, Forschung): dieselbe Rechnung wie beim Start
// (game-core power-eta.ts → startTraining/startResearch mit poweredFinishMs). Vorher zeigte die Ansicht nur die
// Nenndauer; bei Strommangel schrieb der Server bis ×4 länger fest.
import { researchEta, settle, trainingEta, type PoweredEta } from "@tidefront/game-core";
import { balance, type Engine } from "./context.ts";
import { homeBaseOf, ownBase } from "./store.ts";
import { modsOf } from "./modifiers.ts";

/** Ausbildung `count` × `id` im Hafen `baseId` (Vorgabe Heimathafen); null = Start nicht möglich. */
export async function trainingEtaView(engine: Engine, playerId: number, input: { id: string; count: number; baseId?: number }): Promise<PoweredEta | null> {
  const nowMs = Date.now();
  const b = await ownBase(engine.db, playerId, input.baseId);
  const mods = await modsOf(engine.db, b, nowMs);
  return trainingEta(settle(b.state, nowMs, balance, mods), input.id, input.count, nowMs, balance, mods);
}

/** Forschung (spielerweit im Heimathafen): Dauer je startbarer Technik; fehlende Technik = Start nicht möglich. */
export async function researchEtaView(engine: Engine, playerId: number): Promise<Record<string, PoweredEta>> {
  const nowMs = Date.now();
  const b = await homeBaseOf(engine.db, playerId);
  if (!b || !balance.research) return {};
  const mods = await modsOf(engine.db, b, nowMs);
  const s = settle(b.state, nowMs, balance, mods);
  const out: Record<string, PoweredEta> = {};
  for (const techId of Object.keys(balance.research.techs)) {
    const eta = researchEta(s, techId, nowMs, balance, mods);
    if (eta) out[techId] = eta;
  }
  return out;
}
