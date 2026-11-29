// Felder: Rohstofffelder auf See (docs/REGELN-FELDER.md) – Auswahl der aktiven Felder aus der festen Kandidatenliste,
// gemeinsame Abfragen (Rang, Zonen, Allianz) und das Lesemodell für Karte und „Meine Felder“.
// Felder hängen am Spieler UND an dem Hafen, der sie genommen hat (baseId): Ziel der Ertragskonvois. Die Höchstzahl
// ist spielerweit (höchste Hafenkommandantur aller Häfen).
import { and, desc, eq, inArray, isNotNull, sql } from "drizzle-orm";
import {
  clampEscort, fieldBaseYield, fieldDefenders, fieldsOf, fieldYield, fieldZones, maxFieldsFor, yieldFactor,
  type Counts, type FieldsBalance, type ResourceMap,
} from "@tidefront/game-core";
import { fieldSites, hexCenter, hexDistanceKm, type FieldSite } from "@tidefront/world";
import { tables, type DbOrTx } from "@tidefront/db";
import { balance, type Engine } from "./context.ts";
import { basesOfPlayer, readBase, type BaseRow } from "./store.ts";
import { modifiersFor, modsOf } from "./modifiers.ts";
import { maxHarborLevelOf } from "./player-wide.ts";
import { relationsOf } from "./alliance-core.ts";
import { fieldIncoming } from "./fields-radar.ts";
import { fieldThreats, threatsByField } from "./fields-threats.ts"; // Bedrohungen eigener Felder (Karte, Feldblatt)
import { fieldSight } from "./intel-query.ts"; // Lagebild
import type { IntelTag, SightingInput } from "./intel-store.ts";

export const FIELD_TYPE = "besetzen";
export const HOUR_MS = 3600000;

export interface FieldRow {
  id: number;
  siteIndex: number;
  col: number;
  row: number;
  kind: string;
  tier: number;
  ownerId: number | null;
  baseId: number | null;
  missionId: number | null;
  guard: unknown;
  guardAt: Date | null;
  capturedAt: Date | null;
  lastTickAt: Date | null;
  /** Geleitabteilung aus der Besatzung (fields-escort.ts). */
  escort: unknown;
  createdAt: Date;
}

/** Anzeigenamen der Feldarten. */
export const FIELD_KIND_TEXT: Record<string, string> = {
  oelfeld: "Ölfeld", erzbucht: "Erzbucht", fischgrund: "Fischgrund", elektronikwrack: "Elektronik-Wrack",
};
export const fieldName = (f: { kind: string; tier: number }) => `${FIELD_KIND_TEXT[f.kind] ?? f.kind} (Stufe ${f.tier})`;

const COMPASS = ["nördlich", "nordöstlich", "östlich", "südöstlich", "südlich", "südwestlich", "westlich", "nordwestlich"];

/** Himmelsrichtung von a nach b (acht Richtungen, ebene Näherung auf der Seekarte). */
export function compassFrom(a: { col: number; row: number }, b: { col: number; row: number }): string {
  const p = hexCenter(a.col, a.row), q = hexCenter(b.col, b.row);
  const dx = (q.lon - p.lon) * Math.cos(((p.lat + q.lat) / 2) * (Math.PI / 180));
  const dy = q.lat - p.lat;
  const deg = (Math.atan2(dx, dy) * 180) / Math.PI; // 0 = Nord, im Uhrzeigersinn
  return COMPASS[Math.round(((deg + 360) % 360) / 45) % 8];
}

/** Lage eines Felds für Meldungen: „Feld 34/12, 180 km nordöstlich von Nordhafen“ (Bezug: Hafen der Besatzung). */
export async function fieldWhere(db: DbOrTx, f: { col: number; row: number; baseId: number | null }): Promise<string> {
  const at = `Feld ${f.col}/${f.row}`;
  if (f.baseId === null) return at;
  const [b] = await db.select({ name: tables.base.name, col: tables.base.col, row: tables.base.row }).from(tables.base).where(eq(tables.base.id, f.baseId));
  if (!b) return at;
  const km = Math.round(hexDistanceKm(b, f) / 10) * 10;
  return km < 10 ? `${at}, direkt bei ${b.name}` : `${at}, ${km} km ${compassFrom(b, f)} von ${b.name}`;
}

/** Push-Link: Karte mit diesem Feld (App: ?feld=Spalte-Zeile). */
export const fieldMapUrl = (f: { col: number; row: number }) => `/?tab=karte&feld=${f.col}-${f.row}`;

export function rules(): FieldsBalance | null {
  return fieldsOf(balance);
}

export function sitesOf(f: FieldsBalance): FieldSite[] {
  return fieldSites(f.siteSeed, Object.fromEntries(Object.entries(f.kinds).map(([k, v]) => [k, v.share])), f.tierShares);
}

export async function fieldById(db: DbOrTx, id: number, lock = false): Promise<FieldRow | null> {
  const q = db.select().from(tables.resourceField).where(eq(tables.resourceField.id, id));
  const [r] = lock ? await q.for("update") : await q;
  return (r as FieldRow) ?? null;
}

/** Eigene Felder in Einnahme-Reihenfolge (Rang für den abnehmenden Ertrag). */
export async function ownedBy(db: DbOrTx, playerId: number): Promise<FieldRow[]> {
  const rows = await db.select().from(tables.resourceField).where(eq(tables.resourceField.ownerId, playerId));
  return (rows as FieldRow[]).sort((a, b) => (a.capturedAt?.getTime() ?? 0) - (b.capturedAt?.getTime() ?? 0) || a.id - b.id);
}

/** Höchstzahl eigener Felder nach Stufe einer Hafenkommandantur. */
export function maxFieldsOf(state: { buildings: Record<string, number> }): number {
  return maxFieldsFor(state.buildings.hafenkommandantur ?? 0, balance);
}

/** Mehrere Häfen: Höchstzahl nach der höchsten Hafenkommandantur aller Häfen (`known`: bereits geladener Stand). */
export async function maxFieldsOfPlayer(db: DbOrTx, playerId: number, known?: BaseRow | null): Promise<number> {
  const bases = await basesOfPlayer(db, playerId);
  return bases.length === 0 ? 0 : maxFieldsFor(maxHarborLevelOf(bases, known ?? undefined), balance);
}

/** Modifikatoren einer Besatzung: die ihres Hafens (field.baseId), sonst die des Besitzers. */
export async function garrisonMods(db: DbOrTx, f: { ownerId: number | null; baseId: number | null }, nowMs: number) {
  if (f.ownerId === null) return {};
  const b = f.baseId !== null ? await readBase(db, f.baseId) : null;
  return b && b.playerId === f.ownerId ? modsOf(db, b, nowMs) : modifiersFor(db, f.ownerId, { nowMs });
}

/** Allianz je Spieler (nur Mitglieder). */
export async function allianceMap(db: DbOrTx): Promise<Map<number, number>> {
  const rows = await db.select({ playerId: tables.allianceMember.playerId, allianceId: tables.allianceMember.allianceId }).from(tables.allianceMember);
  return new Map(rows.map((r) => [r.playerId, r.allianceId]));
}

/** Zonen aller besetzten Felder (Feld-ID → Zone, Größe, Bonus). */
export async function zonesOf(db: DbOrTx, fields: FieldRow[]) {
  const am = await allianceMap(db);
  return fieldZones(
    fields.filter((f) => f.ownerId !== null).map((f) => ({ id: f.id, allianceId: am.get(f.ownerId!) ?? null, at: hexCenter(f.col, f.row) })),
    balance,
  );
}

/** Wache vorhanden (neutrales Feld vom Kartell gehalten)? */
export function guarded(f: FieldRow): boolean {
  return Object.values((f.guard as Counts) ?? {}).some((n) => n > 0);
}

// ---------------------------------------------------------------- Auswahl der aktiven Felder

/**
 * Hält die Zahl der aktiven Felder bei `count`: neutrale Felder zu nah an einem Hafen verschwinden, ebenso neutrale
 * Felder ohne Hafen in der Nähe (älter als ein Tag), wenn es bessere Plätze gibt. Neue Felder bevorzugt dort, wo
 * Häfen mehrerer Spieler in Reichweite liegen (zwischen den Häfen), nie näher als minKmFromBase an einem Hafen.
 */
export async function spawnFields(db: DbOrTx, nowMs: number): Promise<number> {
  const f = rules();
  if (!f) return 0;
  const sites = sitesOf(f);
  const bases = await db.select({ col: tables.base.col, row: tables.base.row, playerId: tables.base.playerId }).from(tables.base);
  const existing = (await db.select().from(tables.resourceField)) as FieldRow[];
  const aimed = new Set((await db
    .select({ id: tables.mission.targetId })
    .from(tables.mission)
    .where(and(eq(tables.mission.targetKind, "field"), eq(tables.mission.status, "outbound")))).map((r) => r.id));
  const nearest = (h: { col: number; row: number }) => bases.reduce((m, b) => Math.min(m, hexDistanceKm(b, h)), Infinity);
  const score = (h: { col: number; row: number }) =>
    Math.min(3, new Set(bases.filter((b) => hexDistanceKm(b, h) <= f.preferKm).map((b) => b.playerId)).size);
  const used = new Set(existing.map((e) => e.siteIndex));
  const free = sites
    .filter((s) => !used.has(s.index) && nearest(s) >= f.minKmFromBase)
    .map((s) => ({ s, score: score(s) }))
    .sort((a, b) => b.score - a.score || a.s.index - b.s.index);
  const betterExists = free.some((c) => c.score > 0);
  const drop = existing.filter((e) => e.ownerId === null && !aimed.has(e.id) && (
    nearest(e) < f.minKmFromBase || (betterExists && score(e) === 0 && nowMs - e.createdAt.getTime() > 24 * HOUR_MS)));
  if (drop.length > 0) await db.delete(tables.resourceField).where(inArray(tables.resourceField.id, drop.map((d) => d.id)));
  const need = f.count - (existing.length - drop.length);
  const add = free.slice(0, Math.max(0, need));
  if (add.length > 0) {
    await db.insert(tables.resourceField).values(add.map(({ s }) => ({
      siteIndex: s.index, col: s.col, row: s.row, kind: s.kind, tier: s.tier,
      guard: { ...(f.guard[s.tier - 1] ?? {}) }, createdAt: new Date(nowMs),
    }))).onConflictDoNothing();
  }
  return add.length;
}

// ---------------------------------------------------------------- Lesemodell

/** Letztes Lagebild je Feld aus eigenen Aufklärungsberichten. */
async function intelOf(db: DbOrTx, playerId: number) {
  const rows = await db
    .select({ report: tables.battleReport.report, createdAt: tables.battleReport.createdAt })
    .from(tables.battleReport)
    .where(and(eq(tables.battleReport.attackerPlayerId, playerId), eq(tables.battleReport.kind, "aufklaerung"), sql`${tables.battleReport.report} ? 'field'`))
    .orderBy(desc(tables.battleReport.createdAt))
    .limit(300);
  const out = new Map<number, { atMs: number; units: Counts; owner: string | null }>();
  for (const r of rows) {
    const fld = (r.report as { field?: { id: number; units?: Counts; owner?: string | null } }).field;
    if (fld && !out.has(fld.id)) out.set(fld.id, { atMs: r.createdAt.getTime(), units: fld.units ?? {}, owner: fld.owner ?? null });
  }
  return out;
}

/** Besatzungen (aktueller Bestand) je Missions-ID. */
export async function garrisons(db: DbOrTx, missionIds: number[]): Promise<Map<number, Counts>> {
  if (missionIds.length === 0) return new Map();
  const rows = await db.select({ id: tables.mission.id, returning: tables.mission.returning }).from(tables.mission).where(inArray(tables.mission.id, missionIds));
  return new Map(rows.map((r) => [r.id, (r.returning as Counts | null) ?? {}]));
}

/** Nächster Lieferzyklus (geplantes field_tick). */
export async function nextTickMs(db: DbOrTx): Promise<number | null> {
  const [e] = await db
    .select({ dueAt: tables.gameEvent.dueAt })
    .from(tables.gameEvent)
    .where(and(eq(tables.gameEvent.type, "field_tick"), eq(tables.gameEvent.status, "pending")))
    .orderBy(tables.gameEvent.dueAt)
    .limit(1);
  return e?.dueAt.getTime() ?? null;
}

/** Karte und „Meine Felder“: alle Felder mit Besitzerfarbe, bekannte Besatzung, Zonen; eigene mit Ertrag. */
export async function fieldsView(engine: Engine, playerId: number, _baseId?: number) { // spielerweit: alle eigenen Felder
  const nowMs = Date.now();
  const f = rules();
  if (!f) return null;
  const db = engine.db;
  const rows = ((await db.select().from(tables.resourceField)) as FieldRow[]).sort((a, b) => a.id - b.id);
  const relations = await relationsOf(db, playerId, nowMs);
  const names = new Map((await db.select({ id: tables.player.id, name: tables.player.name }).from(tables.player)).map((p) => [p.id, p.name]));
  const zones = await zonesOf(db, rows);
  const intel = await intelOf(db, playerId);
  const garrison = await garrisons(db, rows.filter((r) => r.missionId !== null).map((r) => r.missionId!));
  const ownBases = await basesOfPlayer(db, playerId);
  const baseNames = new Map(ownBases.map((b) => [b.id, b.name]));
  const mine = await ownedBy(db, playerId);
  const rank = new Map(mine.map((m, i) => [m.id, i]));
  const next = await nextTickMs(db);
  const incoming = await fieldIncoming(db, playerId, mine, nowMs);
  const threats = threatsByField(await fieldThreats(db, playerId, mine, nowMs));
  const relationFor = (ownerId: number | null, isGuarded: boolean) => ownerId === null ? (isGuarded ? "kartell" : "frei")
    : ownerId === playerId ? "own" : relations.get(ownerId) ?? "neutral";
  // Lagebild: fremde Felder nur mit Sicht (live) oder aus gespeichertem Wissen; sonst nur Position, Art und Stufe.
  const fs = await fieldSight(db, playerId, nowMs);
  const liveRows: SightingInput[] = [];
  const fields = rows.map((r) => {
    const current = relationFor(r.ownerId, guarded(r));
    const open = current === "own" || current === "allianz";
    const known = intel.get(r.id);
    const z = zones.get(r.id);
    const base = { id: r.id, col: r.col, row: r.row, kind: r.kind, tier: r.tier, yieldPerHour: fieldBaseYield(r.kind, r.tier, balance) };
    const guardAtMs = r.ownerId === null && !guarded(r) && r.guardAt ? r.guardAt.getTime() : null;
    let seen: IntelTag | null = null;
    let relation: ReturnType<typeof relationFor> | "unbekannt" = current;
    let ownerId = r.ownerId;
    if (fs.fog && !open) {
      const lv = fs.live(r.col, r.row, r.ownerId);
      const k = lv ? undefined : fs.known(r.id);
      if (lv) {
        seen = lv;
        liveRows.push({ kind: "field", objectId: r.id, level: lv.level, source: lv.source, data: { ownerId: r.ownerId, guarded: guarded(r), guardAtMs } });
      } else if (k) {
        const d = k.data as { ownerId: number | null; guarded: boolean };
        seen = { age: k.age, atMs: k.seenAtMs, source: k.source, level: k.level };
        ownerId = d.ownerId;
        relation = relationFor(d.ownerId, d.guarded);
      } else {
        return { ...base, relation: "unbekannt" as const, owner: null, garrison: null, guard: null, guardAtMs: null, intel: null, zone: null, seen: null, threats: [] };
      }
    }
    return {
      ...base, relation,
      owner: ownerId !== null ? names.get(ownerId) ?? "?" : null,
      garrison: open && r.missionId !== null ? garrison.get(r.missionId) ?? {} : null,
      guard: r.ownerId === null && ownerId === null ? (open || known ? (r.guard as Counts) : null) : null,
      guardAtMs: seen?.age === "live" || !fs.fog ? guardAtMs : null,
      intel: known && !open ? { atMs: known.atMs, units: known.units, owner: known.owner } : null,
      zone: z && (!seen || seen.age === "live") ? { id: z.zone, size: z.size, bonus: z.bonus } : null,
      /** Lagebild: Stand der Angabe (live, bekannt, veraltet) mit Quelle; null bei eigenen/verbündeten Feldern. */
      seen,
      /** Bedrohungen des eigenen Felds (fields-threats.ts): Kartell gemeldet, Spielerangriff vom Radar erkannt. */
      threats: current === "own" ? threats.get(r.id) ?? [] : [],
    };
  });
  await fs.persist(liveRows);
  // Admiral, der eine eigene Besatzung führt (fields-admiral.ts; abziehbar ohne Rückruf).
  const mineMissions = mine.map((m) => m.missionId).filter((x): x is number => x !== null);
  const leaders = new Map((mineMissions.length > 0 ? await db.select({ id: tables.admiral.id, name: tables.admiral.name, missionId: tables.admiral.missionId })
    .from(tables.admiral).where(and(eq(tables.admiral.playerId, playerId), inArray(tables.admiral.missionId, mineMissions))) : []).map((a) => [a.missionId, { id: a.id, name: a.name }]));
  const minePart = mine.map((m) => {
    const z = zones.get(m.id);
    const i = rank.get(m.id)!;
    const all = m.missionId !== null ? garrison.get(m.missionId) ?? {} : {};
    const escort = clampEscort(all, (m.escort as Counts) ?? {});
    return {
      id: m.id, col: m.col, row: m.row, kind: m.kind, tier: m.tier, missionId: m.missionId,
      garrison: all,
      /** Geleitabteilung (fährt mit den Ertragskonvois) und wer das Feld verteidigt (Besatzung ohne Geleit). */
      escort,
      defenders: fieldDefenders(all, escort),
      /** Vom Radar erfasste Angriffe (Ankunft) und eigene Verstärkungen unterwegs. */
      incoming: incoming.attacks.get(m.id) ?? [],
      reinforcements: incoming.reinforcements.get(m.id) ?? [],
      threats: threats.get(m.id) ?? [],
      factor: yieldFactor(i, balance), zoneBonus: !!z?.bonus,
      yieldPerHour: fieldYield(m.kind, m.tier, 1, i, !!z?.bonus, balance) as ResourceMap,
      upkeepPerHour: f.upkeepProviantPerHour[m.tier - 1] ?? 0,
      /** Hafen, der das Feld genommen hat und den Ertrag erhält. */
      baseId: m.baseId,
      home: m.baseId !== null ? baseNames.get(m.baseId) ?? null : null,
      capturedAtMs: m.capturedAt?.getTime() ?? null,
      admiral: m.missionId !== null ? leaders.get(m.missionId) ?? null : null,
    };
  });
  const am = await allianceMap(db);
  const myAlliance = am.get(playerId);
  const [score] = myAlliance !== undefined ? await db.select().from(tables.fieldScore).where(eq(tables.fieldScore.allianceId, myAlliance)) : [];
  return {
    serverNow: nowMs,
    maxFields: ownBases.length > 0 ? maxFieldsFor(maxHarborLevelOf(ownBases), balance) : 0,
    nextDeliveryAtMs: next,
    fields,
    mine: minePart,
    alliancePoints: score ? Math.round(score.points) : null,
  };
}

/** Besetzte Felder mit Besitzer (für Allianzwertung und Tests). */
export async function ownedFields(db: DbOrTx): Promise<FieldRow[]> {
  return (await db.select().from(tables.resourceField).where(isNotNull(tables.resourceField.ownerId))) as FieldRow[];
}
