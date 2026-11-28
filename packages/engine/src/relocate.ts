// Karte 2 (nach 0.50): bestehende Welten auf die genaueren Küstenlinien bringen. Plant und versetzt Häfen, Nester und
// Rohstofffelder, die durch das neue Gelände auf ungültigen Feldern liegen, auf das nächste passende freie Feld; Ziele
// laufender Missionen, Konvois, Blockaden und Sammelangriffe wandern mit, betroffene Spieler erhalten eine
// Nachricht der Hafenmeisterei. Aufruf über packages/engine/scripts/relocate-bases.ts (Trockenlauf / --apply).
// Entscheidung „Karte 2“ in packages/game-core/ENTSCHEIDUNGEN-8.md.
import { and, eq, inArray, ne } from "drizzle-orm";
import { tables, type DbOrTx } from "@tidefront/db";
import { expansionOf, hexSteps } from "@tidefront/game-core";
import {
  COLS, ROWS, fieldSiteOk, hexDistanceKm, hexIndex, isTradePortHex, legacyFieldSites, legacyNestSites, legacyTerrainMap,
  nearestHex, nestSites, terrainMap, type Hex,
} from "@tidefront/world";
import { balance } from "./context.ts";
import { rules as fieldRules, sitesOf } from "./fields-core.ts";
import { systemMessage } from "./world-events.ts";

export type MoveKind = "base" | "nest" | "field";

export interface Move {
  kind: MoveKind;
  id: number;
  name: string;
  /** Besitzer (Hafen, besetztes Feld); null bei Nestern und freien Feldern. */
  playerId: number | null;
  from: Hex;
  to: Hex;
  reason: string;
}

export interface Follow {
  table: "mission" | "convoy" | "blockade" | "alliance_raid" | "radar_post";
  id: number;
  playerId: number | null;
  from: Hex;
  to: Hex;
}

export interface RelocationPlan {
  moves: Move[];
  follows: Follow[];
  /** Kein freies Ersatzfeld gefunden (bleibt liegen, im Bericht genannt). */
  unresolved: string[];
}

const key = (h: Hex) => `${h.col},${h.row}`;
const TERRAIN_TEXT: Record<string, string> = { sea: "offene See", land: "Binnenland", coast: "Küste" };

function nestOk(t: ReturnType<typeof terrainMap>, c: number, r: number): boolean {
  if (isTradePortHex(c, r)) return false;
  // Weltplätze liegen an der Küste, Start-Nester (start-nest.ts) auch auf Seefeldern an der Küste.
  return t[hexIndex(c, r)] === "coast" || fieldSiteOk(t, c, r);
}

/** Plan berechnen (liest nur). */
export async function planRelocation(db: DbOrTx): Promise<RelocationPlan> {
  const t = terrainMap();
  const old = legacyTerrainMap();
  const bases = await db.select({ id: tables.base.id, playerId: tables.base.playerId, name: tables.base.name, col: tables.base.col, row: tables.base.row }).from(tables.base).orderBy(tables.base.id);
  const nests = await db.select({ id: tables.nest.id, col: tables.nest.col, row: tables.nest.row, level: tables.nest.level }).from(tables.nest).orderBy(tables.nest.id);
  const fields = await db.select({ id: tables.resourceField.id, siteIndex: tables.resourceField.siteIndex, col: tables.resourceField.col, row: tables.resourceField.row, ownerId: tables.resourceField.ownerId, kind: tables.resourceField.kind, tier: tables.resourceField.tier }).from(tables.resourceField).orderBy(tables.resourceField.id);
  const posts = await db.select({ id: tables.radarPost.id, playerId: tables.radarPost.playerId, col: tables.radarPost.col, row: tables.radarPost.row, fieldId: tables.radarPost.fieldId }).from(tables.radarPost);
  const occupied = new Set<string>([...bases, ...nests, ...fields, ...posts].map(key));
  const moves: Move[] = [];
  const unresolved: string[] = [];
  const claim = (from: Hex, to: Hex) => { occupied.delete(key(from)); occupied.add(key(to)); };

  // Nester: Weltplätze rücken wie nestSites(); alle übrigen (Start-Nester) nur, wenn ihr Feld nicht mehr passt.
  const legacy = legacyNestSites();
  const now = nestSites();
  const target = new Map<string, Hex>();
  if (legacy.length === now.length) legacy.forEach((l, i) => { if (key(l) !== key(now[i])) target.set(key(l), now[i]); });
  for (const n of nests) {
    const want = target.get(key(n));
    const coastNow = old[hexIndex(n.col, n.row)] === "coast"; // Ersatz möglichst von gleicher Art (Küste bzw. See)
    const ok = (c: number, r: number) => nestOk(t, c, r) && (t[hexIndex(c, r)] === "coast") === coastNow && !occupied.has(`${c},${r}`);
    if (!want && nestOk(t, n.col, n.row)) continue;
    const to = want && !occupied.has(key(want)) ? want : nearestHex(n, ok);
    if (!to) { unresolved.push(`Nest ${n.id} (Stufe ${n.level}) auf ${n.col}/${n.row}: kein freies Feld`); continue; }
    moves.push({ kind: "nest", id: n.id, name: `Piratennest Stufe ${n.level}`, playerId: null, from: { col: n.col, row: n.row }, to, reason: want ? "fester Nestplatz nachgeführt" : `Feld jetzt ${TERRAIN_TEXT[t[hexIndex(n.col, n.row)]]}` });
    claim(n, to);
  }

  // Rohstofffelder: nach siteIndex wie fieldSites().
  const fr = fieldRules();
  if (fr) {
    const sites = new Map(sitesOf(fr).map((s) => [s.index, s]));
    const kinds = Object.fromEntries(Object.entries(fr.kinds).map(([k, v]) => [k, v.share]));
    const oldSites = new Map(legacyFieldSites(fr.siteSeed, kinds, fr.tierShares).map((s) => [s.index, s]));
    for (const f of fields) {
      const s = sites.get(f.siteIndex);
      const was = oldSites.get(f.siteIndex);
      const moved = s && was && key(s) !== key(was) && key(f) === key(was);
      if (!moved && fieldSiteOk(t, f.col, f.row)) continue;
      const to = s && moved && !occupied.has(key(s)) ? s : nearestHex(f, (c, r) => fieldSiteOk(t, c, r) && !occupied.has(`${c},${r}`));
      if (!to) { unresolved.push(`Rohstofffeld ${f.id} auf ${f.col}/${f.row}: kein freies Feld`); continue; }
      moves.push({ kind: "field", id: f.id, name: `Rohstofffeld ${f.kind} Stufe ${f.tier}`, playerId: f.ownerId, from: { col: f.col, row: f.row }, to, reason: moved ? "fester Feldplatz nachgeführt" : "Feld jetzt nicht mehr See an der Küste" });
      claim(f, to);
    }
  }

  // Häfen: nur Küste, kein Handelshafen; Abstand zu fremden und eigenen Häfen wie bei der Gründung (sonst ohne).
  const e = expansionOf(balance);
  for (const b of bases) {
    const bad = t[hexIndex(b.col, b.row)] !== "coast" ? `Feld jetzt ${TERRAIN_TEXT[t[hexIndex(b.col, b.row)]]}` : isTradePortHex(b.col, b.row) ? "Feld jetzt Handelshafen" : null;
    if (!bad) continue;
    const others = bases.filter((o) => o.id !== b.id);
    const free = (c: number, r: number) => t[hexIndex(c, r)] === "coast" && !isTradePortHex(c, r) && !occupied.has(`${c},${r}`);
    // Gründungsabstand, wenn ein solches Feld nah liegt (≤ 150 km); sonst das nächste freie Feld, das wenigstens nicht
    // direkt neben einem anderen Hafen liegt – ein Versetzen soll den Hafen nicht weit wegtragen.
    const spaced = (c: number, r: number) => !e || others.every((o) => hexSteps(o, { col: c, row: r }) >= (o.playerId === b.playerId ? e.minDistanceOwnHex : e.minDistanceHex));
    const apart = (c: number, r: number) => others.every((o) => hexSteps(o, { col: c, row: r }) >= 2);
    const to = nearestHex(b, (c, r) => free(c, r) && spaced(c, r), 150) ?? nearestHex(b, (c, r) => free(c, r) && apart(c, r)) ?? nearestHex(b, free);
    if (!to) { unresolved.push(`Hafen ${b.id} „${b.name}“ auf ${b.col}/${b.row}: kein freies Küstenfeld`); continue; }
    moves.push({ kind: "base", id: b.id, name: b.name, playerId: b.playerId, from: { col: b.col, row: b.row }, to, reason: bad });
    claim(b, to);
    b.col = to.col; b.row = to.row; // folgende Häfen prüfen den Abstand zur neuen Lage
  }

  return { moves, follows: await planFollows(db, moves, posts), unresolved };
}

/** Abhängige Einträge, deren Ziel (bzw. Lage) mit einem versetzten Hafen, Nest oder Feld mitwandert. */
async function planFollows(db: DbOrTx, moves: Move[], posts: { id: number; playerId: number; col: number; row: number; fieldId: number | null }[]): Promise<Follow[]> {
  const out: Follow[] = [];
  for (const m of moves) {
    const missions = await db.select({ id: tables.mission.id, playerId: tables.mission.playerId, col: tables.mission.targetCol, row: tables.mission.targetRow }).from(tables.mission)
      .where(and(eq(tables.mission.targetKind, m.kind), eq(tables.mission.targetId, m.id), ne(tables.mission.status, "done")));
    for (const x of missions) out.push({ table: "mission", id: x.id, playerId: x.playerId, from: { col: x.col, row: x.row }, to: m.to });
    const raids = await db.select({ id: tables.allianceRaid.id, playerId: tables.allianceRaid.creatorPlayerId, col: tables.allianceRaid.targetCol, row: tables.allianceRaid.targetRow }).from(tables.allianceRaid)
      .where(and(eq(tables.allianceRaid.targetKind, m.kind), eq(tables.allianceRaid.targetId, m.id), inArray(tables.allianceRaid.status, ["offen", "ausgelaufen"])));
    for (const x of raids) out.push({ table: "alliance_raid", id: x.id, playerId: x.playerId, from: { col: x.col, row: x.row }, to: m.to });
    if (m.kind === "base") {
      const convoys = await db.select({ id: tables.convoy.id, playerId: tables.convoy.recipientId, col: tables.convoy.toCol, row: tables.convoy.toRow }).from(tables.convoy)
        .where(and(eq(tables.convoy.recipientBaseId, m.id), eq(tables.convoy.status, "underway")));
      for (const x of convoys) out.push({ table: "convoy", id: x.id, playerId: x.playerId, from: { col: x.col, row: x.row }, to: m.to });
      const blocks = await db.select({ id: tables.blockade.id, playerId: tables.blockade.attackerId, col: tables.blockade.col, row: tables.blockade.row }).from(tables.blockade)
        .where(and(eq(tables.blockade.targetBaseId, m.id), eq(tables.blockade.status, "active")));
      for (const x of blocks) out.push({ table: "blockade", id: x.id, playerId: x.playerId, from: { col: x.col, row: x.row }, to: m.to });
    }
    if (m.kind === "field") {
      for (const p of posts) if (p.fieldId === m.id && key(p) === key(m.from)) out.push({ table: "radar_post", id: p.id, playerId: p.playerId, from: m.from, to: m.to });
    }
  }
  return out;
}

const km = (a: Hex, b: Hex) => Math.round(hexDistanceKm(a, b));

/** Plan ausführen (in einer Transaktion des Aufrufers) und Spieler benachrichtigen. */
export async function applyRelocation(tx: DbOrTx, plan: RelocationPlan, nowMs: number): Promise<void> {
  // Erst alle Quellfelder räumen (Eindeutigkeit col/row), dann neu setzen: Häfen, Nester, Felder je über ein freies Zwischenfeld.
  const parkCol = -1;
  for (const [i, m] of plan.moves.entries()) {
    const tbl = m.kind === "base" ? tables.base : m.kind === "nest" ? tables.nest : tables.resourceField;
    await tx.update(tbl).set({ col: parkCol, row: -1 - i }).where(eq(tbl.id, m.id));
  }
  for (const m of plan.moves) {
    const tbl = m.kind === "base" ? tables.base : m.kind === "nest" ? tables.nest : tables.resourceField;
    await tx.update(tbl).set({ col: m.to.col, row: m.to.row }).where(eq(tbl.id, m.id));
  }
  for (const f of plan.follows) {
    if (f.table === "mission") await tx.update(tables.mission).set({ targetCol: f.to.col, targetRow: f.to.row }).where(eq(tables.mission.id, f.id));
    else if (f.table === "alliance_raid") await tx.update(tables.allianceRaid).set({ targetCol: f.to.col, targetRow: f.to.row }).where(eq(tables.allianceRaid.id, f.id));
    else if (f.table === "convoy") await tx.update(tables.convoy).set({ toCol: f.to.col, toRow: f.to.row }).where(eq(tables.convoy.id, f.id));
    else if (f.table === "blockade") await tx.update(tables.blockade).set({ col: f.to.col, row: f.to.row }).where(eq(tables.blockade.id, f.id));
    else await tx.update(tables.radarPost).set({ col: f.to.col, row: f.to.row }).where(eq(tables.radarPost.id, f.id));
  }
  for (const [playerId, text] of relocationMessages(plan)) {
    await systemMessage(tx as Parameters<typeof systemMessage>[0], [playerId], "Hafenmeisterei: Seekarte neu vermessen", text, nowMs);
  }
}

/** Nachricht der Hafenmeisterei je betroffenem Spieler (eigene Häfen, eigene Felder, Missionen zu versetzten Zielen). */
export function relocationMessages(plan: RelocationPlan): Map<number, string> {
  const lines = new Map<number, string[]>();
  const add = (p: number | null, s: string) => { if (p === null) return; const l = lines.get(p) ?? []; if (!l.includes(s)) l.push(s); lines.set(p, l); };
  for (const m of plan.moves) {
    if (m.kind === "base") add(m.playerId, `Dein Hafen „${m.name}“ lag auf Feld ${m.from.col}/${m.from.row} (${m.reason}) und liegt jetzt auf dem nächsten freien Küstenfeld ${m.to.col}/${m.to.row} (etwa ${km(m.from, m.to)} km entfernt). Gebäude, Lager, Einheiten und Schutz bleiben unverändert.`);
    else add(m.playerId, `Dein ${m.name} liegt jetzt auf Feld ${m.to.col}/${m.to.row} statt ${m.from.col}/${m.from.row}; Besatzung und Erträge bleiben.`);
  }
  for (const f of plan.follows) {
    const m = plan.moves.find((x) => x.to.col === f.to.col && x.to.row === f.to.row);
    if (!m || f.playerId === m.playerId) continue;
    const what = m.kind === "base" ? `der Hafen „${m.name}“` : m.kind === "nest" ? `das ${m.name}` : `das ${m.name}`;
    add(f.playerId, `Ziel verlegt: ${what} liegt jetzt auf Feld ${m.to.col}/${m.to.row} statt ${m.from.col}/${m.from.row}. Deine laufenden Verbände, Konvois und Planungen dorthin fahren automatisch zum neuen Feld; Ankunftszeiten bleiben.`);
  }
  const out = new Map<number, string>();
  for (const [p, l] of lines) out.set(p, `Die Seekarte wurde genauer vermessen (Küstenlinien, Meerengen, Inseln). Dabei mussten einzelne Plätze auf das nächste passende Feld rücken:\n\n${l.map((s) => `• ${s}`).join("\n")}\n\nDu musst nichts tun. Bei Fragen: Fehler melden im Menü.`);
  return out;
}

/** Bericht (Markdown) für den Integrator. */
export function relocationReport(plan: RelocationPlan, applied: boolean): string {
  const row = (m: Move) => `| ${m.kind === "base" ? "Hafen" : m.kind === "nest" ? "Nest" : "Feld"} | ${m.id} | ${m.name} | ${m.playerId ?? "–"} | ${m.from.col}/${m.from.row} | ${m.to.col}/${m.to.row} | ${km(m.from, m.to)} | ${m.reason} |`;
  const out = [
    `# Versetzen nach Karte 2 – ${applied ? "AUSGEFÜHRT" : "Trockenlauf (nichts geändert)"}`, "",
    `Gitter ${COLS} × ${ROWS}. Versetzt: ${plan.moves.filter((m) => m.kind === "base").length} Häfen, ${plan.moves.filter((m) => m.kind === "nest").length} Nester, ${plan.moves.filter((m) => m.kind === "field").length} Rohstofffelder; mitgeführt: ${plan.follows.length} Einträge; Nachrichten an ${relocationMessages(plan).size} Spieler.`, "",
  ];
  if (plan.moves.length > 0) out.push("| Art | ID | Name | Spieler | von | nach | km | Grund |", "|---|---|---|---|---|---|---|---|", ...plan.moves.map(row), "");
  if (plan.follows.length > 0) out.push("Mitgeführt:", ...plan.follows.map((f) => `- ${f.table} ${f.id} (Spieler ${f.playerId ?? "–"}): ${f.from.col}/${f.from.row} → ${f.to.col}/${f.to.row}`), "");
  if (plan.unresolved.length > 0) out.push("Nicht lösbar (bleibt liegen):", ...plan.unresolved.map((u) => `- ${u}`), "");
  return out.join("\n");
}
