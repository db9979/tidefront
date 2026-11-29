// Aufklärung und Spionage eines Spielerhafens melden die dort stationierten Verbündeten (Nutzerentscheid 29.11.2026):
// Besitzer und Einheiten je nach Sicht (game-core scout-guests.ts). Nur lesen, keine Sperre auf den Gast-Missionen.
import { and, asc, eq } from "drizzle-orm";
import { activeUnits, scoutBase, scoutGuests, type Counts, type ScoutGuest, type ScoutReport } from "@tidefront/game-core";
import { tables, type DbOrTx, type Tx } from "@tidefront/db";
import { balance } from "./context.ts";
import { STATION_TYPE } from "./alliance-ops-station.ts";
import { scoutWithDisinfo } from "./espionage.ts"; // Nachrichtendienst (Desinformation)
import { fogAt } from "./weather.ts"; // Nebel am Ziel (v1.6)
import { modsOf } from "./modifiers.ts";
import type { BaseRow } from "./store.ts";

/** Gäste am Hafen `baseId` für das Lagebild; `fog` = Nebel am Ziel (0 = klar, Spionage). */
export async function scoutGuestsAt(db: DbOrTx, baseId: number, fog = 0): Promise<ScoutGuest[]> {
  const rows = await db
    .select({ units: tables.mission.returning, owner: tables.player.name })
    .from(tables.mission)
    .innerJoin(tables.player, eq(tables.player.id, tables.mission.playerId))
    .where(and(eq(tables.mission.type, STATION_TYPE), eq(tables.mission.targetId, baseId), eq(tables.mission.status, "stationed")))
    .orderBy(asc(tables.mission.id));
  return scoutGuests(rows.map((r) => ({ owner: r.owner, units: activeUnits((r.units as Counts | null) ?? {}) })), balance, fog);
}

/**
 * Lagebild der Mission „Aufklärung“ gegen einen Spielerhafen: Nebel am Ziel (v1.6), hinterlegte Desinformation des Ziels
 * (einmalig) und die stationierten Verbündeten je nach Sicht.
 */
export async function baseScout(tx: Tx, target: BaseRow, viewer: number, due: number): Promise<ScoutReport> {
  const fog = fogAt(target.col, target.row, due);
  const { scout } = await scoutWithDisinfo(tx, target, viewer, scoutBase(target.state, due, balance, await modsOf(tx, target, due), fog), due);
  return { ...scout, guests: await scoutGuestsAt(tx, target.id, fog) };
}
