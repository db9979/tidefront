// Felder: Bedrohungen eigener Felder für Karte (Warnring mit Schild), Feldblatt, „Meine Felder“ und Lage
// (docs/REGELN-FELDER.md, Angriffe). Nur, was der Besitzer laut Regeln weiß:
// - Kartell: gemeldet, sobald der Lieferzyklus den Angriff würfelt (Push und Nachricht mit Zahl der Schnellboote,
//   game_event field_raid geplant). Stärke = Verband aus der Meldung; keine Route (der Verband hat keinen Hafen).
// - Spieler: erst, wenn das Radar des Heimathafens den Angriff erfasst hat (fields-radar.ts, einmal erkannt bleibt
//   erkannt) – mit Angreifer und Ankunft wie in der Warnmeldung, ohne Stärke. Ein erkannter Angriff erscheint wie bei
//   Häfen als Verband (REGELN-LAGEBILD 5.2); daher kennt der Besitzer das Feld, auf dem der Verband gerade fährt.
import { and, eq, inArray, ne, sql } from "drizzle-orm";
import { fleetPosition, type Counts } from "@tidefront/game-core";
import { hexAtXY, hexCenterXY } from "@tidefront/world";
import { tables, type DbOrTx } from "@tidefront/db";
import { readBase } from "./store.ts";
import { detectIncoming } from "./radar.ts";
import { fieldWarnMinutes } from "./fields-radar.ts";
import { FIELD_TYPE, fieldName, ownedBy, rules, type FieldRow } from "./fields-core.ts";
import { countsText } from "./names.ts";
import { row, type LageRow } from "./lage-types.ts";

export interface FieldThreat {
  /** Stabiler Schlüssel: kartell:<Ereignis-ID> bzw. spieler:<Missions-ID>. */
  key: string;
  fieldId: number;
  col: number;
  row: number;
  /** „Erzbucht (Stufe 1)“ wie in den Meldungen. */
  name: string;
  type: "kartell" | "spieler";
  arriveAtMs: number;
  /** „Freibeuter-Kartell“ bzw. Name des Angreifers (wie in der Warnmeldung). */
  attacker: string;
  /** Nur Kartell: der gemeldete Verband; Spielerangriffe ohne Stärke (die Warnmeldung nennt keine). */
  units: Counts | null;
  /** Nur erkannte Spielerangriffe: Feld, auf dem der Verband gerade fährt (Kurslinie zum Feld). */
  from: { col: number; row: number } | null;
}

/** Bedrohungen der Felder `mine` (alle dem Spieler `playerId`), nach Ankunft sortiert. Merkt neu erkannte Angriffe. */
export async function fieldThreats(db: DbOrTx, playerId: number, mine: FieldRow[], nowMs: number): Promise<FieldThreat[]> {
  if (mine.length === 0) return [];
  const byId = new Map(mine.map((f) => [f.id, f]));
  const out: FieldThreat[] = [];
  const raids = await db.select().from(tables.gameEvent).where(and(
    eq(tables.gameEvent.type, "field_raid"), eq(tables.gameEvent.status, "pending"),
    sql`(${tables.gameEvent.payload}->>'ownerId')::int = ${playerId}`,
  ));
  for (const e of raids) {
    const p = e.payload as { fieldId?: number; ownerId?: number; units?: Counts };
    const f = byId.get(Number(p.fieldId));
    // Feld inzwischen verloren und neu genommen: der alte Würfel gilt nicht mehr (fields-run.ts fieldRaid prüft ownerId).
    if (!f || f.ownerId !== playerId) continue;
    out.push({
      key: `kartell:${e.id}`, fieldId: f.id, col: f.col, row: f.row, name: fieldName(f), type: "kartell",
      arriveAtMs: (e.origDueAt ?? e.dueAt).getTime(), attacker: "Freibeuter-Kartell", units: { ...(p.units ?? {}) }, from: null,
    });
  }
  const t = tables.mission;
  const hostile = await db.select().from(t).where(and(
    eq(t.targetKind, "field"), inArray(t.targetId, mine.map((f) => f.id)), eq(t.status, "outbound"), eq(t.type, FIELD_TYPE), ne(t.playerId, playerId),
  ));
  if (hostile.length > 0) {
    const warnByBase = new Map<number, number>();
    const origins = new Map<number, { col: number; row: number } | null>();
    const names = new Map<number, string>();
    for (const f of mine) {
      const here = hostile.filter((m) => m.targetId === f.id);
      if (here.length === 0 || f.baseId === null) continue;
      if (!warnByBase.has(f.baseId)) {
        const b = await readBase(db, f.baseId);
        warnByBase.set(f.baseId, b ? await fieldWarnMinutes(db, b, nowMs) : 0);
      }
      const seen = await detectIncoming(db, here, nowMs, warnByBase.get(f.baseId) ?? 0);
      for (const m of seen) {
        if (m.playerId === null) continue;
        if (!names.has(m.playerId)) {
          const [pl] = await db.select({ name: tables.player.name }).from(tables.player).where(eq(tables.player.id, m.playerId));
          names.set(m.playerId, pl?.name ?? "?");
        }
        if (m.baseId !== null && !origins.has(m.baseId)) {
          const [ob] = await db.select({ col: tables.base.col, row: tables.base.row }).from(tables.base).where(eq(tables.base.id, m.baseId));
          origins.set(m.baseId, ob ?? null);
        }
        const o = m.baseId !== null ? origins.get(m.baseId) : null;
        const pos = o ? fleetPosition(m, hexCenterXY(o.col, o.row), hexCenterXY(f.col, f.row), nowMs) : null;
        const h = pos ? hexAtXY(pos.at.x, pos.at.y) : null;
        out.push({
          key: `spieler:${m.id}`, fieldId: f.id, col: f.col, row: f.row, name: fieldName(f), type: "spieler",
          arriveAtMs: m.arriveAt.getTime(), attacker: names.get(m.playerId) ?? "?", units: null,
          from: h && (h.col !== f.col || h.row !== f.row) ? { col: h.col, row: h.row } : null,
        });
      }
    }
  }
  return out.sort((a, b) => a.arriveAtMs - b.arriveAtMs || a.key.localeCompare(b.key));
}

/**
 * Lage (lage.ts): Bedrohungen eigener Felder wie Angriffe auf Häfen (Art „angriff“, dringend); Sprung auf das Feld.
 * Text wie das Kartenschild: „Kartell greift Erzbucht (Stufe 1) an“, zweite Zeile Stärke (nur Kartell) und Ankunft.
 */
export async function fieldThreatRows(db: DbOrTx, playerId: number, nowMs: number): Promise<LageRow[]> {
  if (!rules()) return [];
  const list = await fieldThreats(db, playerId, await ownedBy(db, playerId), nowMs);
  return list.filter((x) => x.arriveAtMs > nowMs - 5000).map((x) => row({
    key: `feldangriff:${x.key}`, kind: "angriff", atMs: x.arriveAtMs, icon: x.type === "kartell" ? "kartell" : "ueberfall", tone: "alarm", urgent: true,
    text: `${x.type === "kartell" ? "Kartell" : x.attacker} greift ${x.name} an`,
    sub: `${x.units ? `${countsText(x.units)} · ` : ""}Feld ${x.col}/${x.row} · Ankunft {t0}`, subAt: [x.arriveAtMs],
    jump: { to: "map", col: x.col, row: x.row, baseId: null },
  }));
}

/** Bedrohungen je Feld-ID (für Karte, Feldblatt und „Meine Felder“). */
export function threatsByField(list: FieldThreat[]): Map<number, FieldThreat[]> {
  const out = new Map<number, FieldThreat[]>();
  for (const t of list) out.set(t.fieldId, [...(out.get(t.fieldId) ?? []), t]);
  return out;
}
