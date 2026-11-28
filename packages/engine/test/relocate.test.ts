// Integrationstests Karte 2 – Versetzen bestehender Welten (TEST_DATABASE_URL; die Datenbank wird geleert):
// Eine Welt im Stand bis 0.50 (Nester und ein Rohstofffeld auf den alten Plätzen, Häfen auf Feldern, die mit den neuen
// Küstenlinien Binnenland, See oder Handelshafen sind) wird im Trockenlauf geplant (nichts geändert), dann versetzt:
// gültige Felder, Abstände, Missionen/Konvois wandern mit, Nachricht der Hafenmeisterei, zweiter Lauf leer.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { eq, sql } from "drizzle-orm";
import { createDb, migrateDb, tables } from "@tidefront/db";
import {
  COLS, ROWS, hexCenter, hexIndex, isTradePortHex, legacyFieldSites, legacyNestSites, legacyTerrainMap, nestSites, terrainMap,
  tradePortHexes, type Hex,
} from "@tidefront/world";
import { chooseBase, register, seed, type Engine } from "../src/index.ts";
import { rules as fieldRules, sitesOf } from "../src/fields-core.ts";
import { applyRelocation, planRelocation, relocationReport } from "../src/relocate.ts";

const url = process.env.TEST_DATABASE_URL;
const { db, client } = createDb(url ?? "postgres://invalid", 10);
const engine: Engine = { db, notify: () => {}, log: () => {} };
const HOUR = 3600000;

before(async () => {
  if (!url) throw new Error("TEST_DATABASE_URL fehlt");
  await db.execute(sql`drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;`);
  await migrateDb(db);
  await seed(db, "TEST:100");
});

after(async () => {
  await client.end();
});

const key = (h: Hex) => `${h.col},${h.row}`;
const t = terrainMap();
const old = legacyTerrainMap();
let landBase = 0, seaBase = 0, portBase = 0, attacker = 0, attackerBase = 0;
let movedNestId = 0, fieldId = 0, missionId = 0, convoyId = 0;

/** Feld, das bis 0.50 Küste war und jetzt `now` ist, weit weg von allem anderen. */
function legacyCoastNow(now: "land" | "sea", taken: Set<string>): Hex {
  for (let row = 3; row < ROWS - 3; row++) for (let col = 3; col < COLS - 3; col++) {
    const i = hexIndex(col, row);
    if (old[i] === "coast" && t[i] === now && !taken.has(`${col},${row}`)) return { col, row };
  }
  throw new Error(`kein Feld alt Küste → ${now}`);
}

async function player(name: string, spot: Hex, keep = false): Promise<{ playerId: number; baseId: number }> {
  const p = await register(db, { inviteCode: "TEST", name, password: "geheim123" });
  // Hafenwahl auf einem freien gültigen Küstenfeld nahe `spot`, danach (wie im alten Stand) auf `spot` gesetzt.
  for (let d = 1; d < 30; d++) {
    for (let row = Math.max(0, spot.row - d); row <= Math.min(ROWS - 1, spot.row + d); row++) for (let col = Math.max(0, spot.col - d); col <= Math.min(COLS - 1, spot.col + d); col++) {
      if (t[hexIndex(col, row)] !== "coast" || isTradePortHex(col, row)) continue;
      const r = await chooseBase(engine, p.playerId, `rel-${name}-${col}-${row}`, { col, row, name: `Hafen ${name}`, nightShieldStartHour: null, tzOffsetMinutes: 0 });
      if (r.ok) {
        const [b] = await db.select().from(tables.base).where(eq(tables.base.playerId, p.playerId));
        if (!keep) await db.update(tables.base).set({ col: spot.col, row: spot.row }).where(eq(tables.base.id, b.id));
        return { playerId: p.playerId, baseId: b.id };
      }
    }
  }
  throw new Error("keine Hafenwahl möglich");
}

test("Alte Welt (Stand 0.50) aufbauen: Nester auf alten Plätzen, Häfen auf jetzt ungültigen Feldern, Feld und Mission", async () => {
  // Nester zurück auf die alten Plätze (Seed legt sie schon nach Karte 2 an).
  const legacy = legacyNestSites();
  const now = nestSites();
  const nests = await db.select().from(tables.nest);
  for (const [i, n] of now.entries()) {
    if (key(n) === key(legacy[i])) continue;
    const row = nests.find((x) => x.col === n.col && x.row === n.row)!;
    await db.update(tables.nest).set({ col: legacy[i].col, row: legacy[i].row }).where(eq(tables.nest.id, row.id));
    movedNestId ||= row.id;
  }
  assert.ok(movedNestId > 0, "mindestens ein Nestplatz ist gerückt");
  // Erneuter Seed (Migration beim Ausliefern) legt die gerückten Plätze NICHT zusätzlich an.
  const count = (await db.select().from(tables.nest)).length;
  await seed(db, "TEST:100");
  assert.equal((await db.select().from(tables.nest)).length, count, "keine doppelten Nester vor dem Versetzen");

  const taken = new Set((await db.select().from(tables.nest)).map(key));
  const land = legacyCoastNow("land", taken);
  taken.add(key(land));
  const sea = legacyCoastNow("sea", taken);
  taken.add(key(sea));
  const port = tradePortHexes().find((p) => old[hexIndex(p.col, p.row)] === "coast" && !taken.has(key(p)))!;
  landBase = (await player("Binnen", land)).baseId;
  seaBase = (await player("Offshore", sea)).baseId;
  portBase = (await player("Kai", port)).baseId;
  const a = await player("Angreifer", { col: Math.min(COLS - 4, land.col + 6), row: land.row }, true);
  attacker = a.playerId;
  attackerBase = a.baseId;
  // Angreifer: Überfall unterwegs zum Hafen auf Binnenland; Handelskonvoi dorthin.
  const [m] = await db.insert(tables.mission).values({
    playerId: attacker, baseId: attackerBase, type: "ueberfall", targetKind: "base", targetId: landBase, targetCol: land.col, targetRow: land.row,
    plan: {}, status: "outbound", arriveAt: new Date(Date.now() + HOUR),
  }).returning({ id: tables.mission.id });
  missionId = m.id;
  const [c] = await db.insert(tables.convoy).values({
    kind: "handel", recipientId: (await db.select().from(tables.base).where(eq(tables.base.id, landBase)))[0].playerId, recipientBaseId: landBase,
    fromCol: 10, fromRow: 10, toCol: land.col, toRow: land.row, cargo: {}, departAt: new Date(), arriveAt: new Date(Date.now() + HOUR),
  }).returning({ id: tables.convoy.id });
  convoyId = c.id;
  // Rohstofffeld auf einem alten, inzwischen gerückten Platz.
  const fr = fieldRules()!;
  const kinds = Object.fromEntries(Object.entries(fr.kinds).map(([k, v]) => [k, v.share]));
  const nowSites = new Map(sitesOf(fr).map((s) => [s.index, s]));
  const moved = legacyFieldSites(fr.siteSeed, kinds, fr.tierShares).find((s) => key(s) !== key(nowSites.get(s.index)!) && !taken.has(key(s)))!;
  const [f] = await db.insert(tables.resourceField).values({ siteIndex: moved.index, col: moved.col, row: moved.row, kind: moved.kind, tier: moved.tier }).returning({ id: tables.resourceField.id });
  fieldId = f.id;
});

test("Trockenlauf: Plan nennt Häfen, Nester, Feld und Folgen – ändert nichts", async () => {
  const before = JSON.stringify(await db.select().from(tables.base).orderBy(tables.base.id));
  const plan = await planRelocation(db);
  const bases = plan.moves.filter((m) => m.kind === "base").map((m) => m.id).sort();
  assert.deepEqual(bases, [landBase, seaBase, portBase].sort());
  assert.ok(plan.moves.some((m) => m.kind === "nest" && m.id === movedNestId));
  assert.ok(plan.moves.some((m) => m.kind === "field" && m.id === fieldId));
  assert.ok(plan.follows.some((f) => f.table === "mission" && f.id === missionId));
  assert.ok(plan.follows.some((f) => f.table === "convoy" && f.id === convoyId));
  assert.deepEqual(plan.unresolved, []);
  assert.match(relocationReport(plan, false), /Trockenlauf/);
  assert.equal(JSON.stringify(await db.select().from(tables.base).orderBy(tables.base.id)), before, "nichts geändert");
});

test("--apply: alles auf gültigen Feldern, Ziele mitgeführt, Nachrichten, zweiter Lauf leer", async () => {
  const now = Date.now();
  await db.transaction(async (tx) => applyRelocation(tx, await planRelocation(tx), now));
  const bases = await db.select().from(tables.base);
  for (const b of bases) {
    assert.equal(t[hexIndex(b.col, b.row)], "coast", `Hafen ${b.name} auf Küste`);
    assert.equal(isTradePortHex(b.col, b.row), false, `Hafen ${b.name} nicht auf Handelshafen`);
  }
  // Nester genau auf den Plätzen von nestSites(), kein Feld doppelt.
  const nests = await db.select().from(tables.nest);
  const sites = nestSites();
  const at = new Set(nests.map(key));
  for (const s of sites) assert.ok(at.has(key(s)) || bases.some((b) => key(b) === key(s)), `fester Platz ${key(s)} besetzt`);
  for (const n of nests) assert.ok(t[hexIndex(n.col, n.row)] !== "land" && !isTradePortHex(n.col, n.row), `Nest ${n.id} gültig`);
  const lb = bases.find((b) => b.id === landBase)!;
  const [m] = await db.select().from(tables.mission).where(eq(tables.mission.id, missionId));
  assert.deepEqual([m.targetCol, m.targetRow], [lb.col, lb.row], "Überfall fährt zum neuen Liegeplatz");
  const [c] = await db.select().from(tables.convoy).where(eq(tables.convoy.id, convoyId));
  assert.deepEqual([c.toCol, c.toRow], [lb.col, lb.row], "Konvoi fährt zum neuen Liegeplatz");
  const [f] = await db.select().from(tables.resourceField).where(eq(tables.resourceField.id, fieldId));
  const fr = fieldRules()!;
  assert.equal(key(f), key(sitesOf(fr).find((s) => s.index === f.siteIndex)!), "Feld auf seinem nachgeführten Platz");
  // Hafenmeisterei: Besitzer der versetzten Häfen und der Angreifer bekommen eine Nachricht.
  const msgs = await db.select().from(tables.message).where(eq(tables.message.subject, "Hafenmeisterei: Seekarte neu vermessen"));
  const owners = bases.filter((b) => [landBase, seaBase, portBase].includes(b.id)).map((b) => b.playerId);
  for (const p of [...owners, attacker]) assert.ok(msgs.some((x) => x.toPlayerId === p), `Nachricht an Spieler ${p}`);
  assert.ok(msgs.find((x) => x.toPlayerId === attacker)!.body.includes("Ziel verlegt"));
  const near = hexCenter(lb.col, lb.row);
  assert.ok(Number.isFinite(near.lat));
  // Idempotent
  const again = await planRelocation(db);
  assert.deepEqual(again.moves, []);
  // Seed danach legt nichts nach (alle Plätze belegt)
  const count = nests.length;
  await seed(db, "TEST:100");
  assert.equal((await db.select().from(tables.nest)).length, count);
});
