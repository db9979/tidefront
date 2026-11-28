// Prüfberichte Kampf/Wirtschaft (2026-11), Server-Teil gegen ein echtes PostgreSQL (TEST_DATABASE_URL, wird geleert):
// Sammelangriff über den Seeweg (K-2), Großflotte „zu spät“ (K-4), Weltereignis-Beute mit Laderaum-Modifikatoren (K-12),
// Nachtschild-Zeile trotz Aufhebung (W-3), Serienbonus in der Lagerwarnung der Tagesbefehle (W-9).
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { and, eq, like, sql } from "drizzle-orm";
import { createDb, migrateDb, tables } from "@tidefront/db";
import { nestSites, isCoast, hexCenter, COLS, ROWS } from "@tidefront/world";
import { buildRoute, slowestSpeedKmh, type BaseState, type Mission, type WorldEventKind } from "@tidefront/game-core";
import {
  balance, chooseBase, createAlliance, dailyView, lageView, launchMission, missionPreview, openRaid, processDue, register, runningSeason, seed,
  spawnWorldEvent, type Engine,
} from "../src/index.ts";
import { addDays, dayKey } from "../src/challenge-pool.ts";

const url = process.env.TEST_DATABASE_URL;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const { db, client } = createDb(url ?? "postgres://invalid", 10);
const engine: Engine = { db, notify: () => {}, log: () => {}, push: () => {} };
let keyN = 0;
const key = () => `as${++keyN}-${Date.now()}`;

function freeCoast(skip: number): { col: number; row: number } {
  const nests = new Set(nestSites().map((n) => `${n.col},${n.row}`));
  let k = 0;
  for (let row = 10; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    if (isCoast(col, row) && !nests.has(`${col},${row}`) && k++ === skip) return { col, row };
  }
  throw new Error("no coast");
}
async function patchBase(baseId: number, patch: (s: BaseState) => void) {
  const [b] = await db.select().from(tables.base).where(eq(tables.base.id, baseId));
  const s = b.state as BaseState;
  patch(s);
  await db.update(tables.base).set({ state: s }).where(eq(tables.base.id, baseId));
}
async function newPlayer(name: string, field: number, nightShieldStartHour: number | null = null) {
  const p = await register(db, { inviteCode: "TEST", name, password: "geheim123" });
  const f = freeCoast(field);
  const r = await chooseBase(engine, p.playerId, key(), { ...f, name: `Hafen ${name}`, nightShieldStartHour, tzOffsetMinutes: 0 });
  assert.equal(r.ok, true, JSON.stringify(r));
  const baseId = (r as { baseId: number }).baseId;
  await patchBase(baseId, (s) => {
    s.protection.createdAtMs = Date.now() - 30 * DAY;
    s.resources = { ...s.resources, stahl: 30000, treibstoff: 1_000_000, elektronik: 8000, proviant: 60000 };
    s.buildings.kommandozentrale = 15; s.buildings.hafenkommandantur = 10;
  });
  return { playerId: p.playerId, baseId, ...f };
}
async function spawn(kind: WorldEventKind, focusBaseId: number) {
  const s = await runningSeason(db);
  const r = await db.transaction((tx) => spawnWorldEvent(tx, Date.now(), kind, s!.id, 0, focusBaseId));
  assert.ok(r, "kein Ereignis");
  return r.id;
}

before(async () => {
  if (!url) throw new Error("TEST_DATABASE_URL fehlt");
  await db.execute(sql`drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;`);
  await migrateDb(db);
  await seed(db, "TEST:100");
  await db.delete(tables.gameEvent).where(eq(tables.gameEvent.type, "raid_launch")); // keine Kartell-Überfälle
});
after(async () => { await client.end(); });

test("K-2: Sammelangriff fährt beim Auslaufen die Route über Wasser, nicht die Luftlinie", async () => {
  const a = await newPlayer("RaidA", 0);
  const t = await newPlayer("RaidZiel", 2);
  await patchBase(a.baseId, (s) => { s.units = { korvette: 4, landungsschiff: 2, schuetzen: 120 }; });
  await db.delete(tables.gameEvent).where(eq(tables.gameEvent.type, "raid_launch"));
  await createAlliance(engine, a.playerId, { name: "Seeweg", tag: "SW" });
  const units = { korvette: 2, landungsschiff: 1, schuetzen: 60 };
  const o = await openRaid(engine, a.playerId, key(), { col: t.col, row: t.row, units, joinMinutes: 15, arriveMinutes: 20 });
  assert.equal(o.ok, true, JSON.stringify(o));
  const raidId = (o as { raidId: number }).raidId;
  const [m] = await db.select().from(tables.mission).where(sql`${tables.mission.plan}->>'allianceRaidId' = ${String(raidId)}`);
  const plan = m.plan as Mission;
  // Seeweg dreimal so lang wie die Luftlinie (Landzunge): die Fahrt muss sich danach richten.
  const routeKm = plan.distanceKm * 3;
  await db.update(tables.mission).set({ plan: { ...plan, route: { ...(plan.route ?? { hexes: [] }), km: routeKm } } }).where(eq(tables.mission.id, m.id));
  const [raid] = await db.select().from(tables.allianceRaid).where(eq(tables.allianceRaid.id, raidId));
  await processDue(engine, raid.joinDeadline.getTime() + 1);
  const [out] = await db.select().from(tables.mission).where(eq(tables.mission.id, m.id));
  const p = out.plan as Mission;
  assert.equal(out.status, "outbound");
  const minSeconds = (routeKm / slowestSpeedKmh(units, balance)!) * 3600 * 0.95; // Forschung/Admiral höchstens wenige Prozent schneller
  assert.ok(p.travelSeconds >= minSeconds, `Fahrzeit ${p.travelSeconds} s, Seeweg verlangt ≥ ${minSeconds} s`);
});

test("K-4: Großflotte – Vorschau und Start lehnen eine Ankunft nach ihrem Ende ab (too_late)", async () => {
  const a = await newPlayer("Flottenziel", 40);
  const j = await newPlayer("FlottenJaeger", 44);
  await patchBase(j.baseId, (s) => { s.units = { korvette: 4 }; });
  const id = await spawn("grossflotte", a.baseId);
  const now = Date.now();
  await db.update(tables.worldEvent).set({ status: "active", activeAt: new Date(now - HOUR), endsAt: new Date(now + 60_000) }).where(eq(tables.worldEvent.id, id));
  const pv = await missionPreview(engine, j.playerId, { type: "ueberfall", units: { korvette: 2 }, col: 0, row: 0, eventId: id });
  assert.equal(pv.ok, false, JSON.stringify(pv));
  assert.equal((pv as { code: string }).code, "too_late");
  const l = await launchMission(engine, j.playerId, key(), { type: "ueberfall", units: { korvette: 2 }, col: 0, row: 0, eventId: id });
  assert.deepEqual(l, { ok: false, code: "too_late" });
});

test("K-12: Weltereignis-Beute mit Laderaum-Forschung (Logistik) wie jeder andere Kampf", async () => {
  // Ein Hafen, in dessen Nähe ein Schatzschiff fahren kann (je nach Küste kommt sonst ein anderes Ereignis zustande).
  let a = await newPlayer("Logistiker", 60);
  let e = await db.select().from(tables.worldEvent).where(eq(tables.worldEvent.id, await spawn("schatzschiff", a.baseId))).then((r) => r[0]);
  for (let k = 1; k < 8 && (e.kind !== "schatzschiff" || !(e.data as { path?: unknown }).path); k++) {
    a = await newPlayer(`Logistiker${k}`, 60 + 7 * k);
    e = await db.select().from(tables.worldEvent).where(eq(tables.worldEvent.id, await spawn("schatzschiff", a.baseId))).then((r) => r[0]);
  }
  assert.equal(e.kind, "schatzschiff");
  const id = e.id;
  const now = Date.now();
  const data = e.data as { path: { col: number; row: number }[]; loot?: Record<string, number> };
  const route = buildRoute(data.path.map((h) => hexCenter(h.col, h.row)), now, now + 48 * HOUR);
  await db.update(tables.worldEvent).set({ data: { ...data, route, loot: { stahl: 200_000, treibstoff: 0, elektronik: 0, proviant: 0 } }, endsAt: new Date(now + 48 * HOUR) }).where(eq(tables.worldEvent.id, id));
  await db.update(tables.gameEvent).set({ dueAt: new Date(now + 48 * HOUR) })
    .where(and(eq(tables.gameEvent.type, "world_event_end"), sql`${tables.gameEvent.payload}->>'eventId' = ${String(id)}`));
  const fleet = { zerstoerer: 40, landungsschiff: 2 };
  await patchBase(a.baseId, (s) => {
    s.units = { ...fleet };
    s.buildings.forschungsamt = 5;
    s.research = { ...(s.research ?? { levels: {} }), levels: { ...(s.research?.levels ?? {}), logistik: 3 } } as BaseState["research"];
  });
  const ma = await launchMission(engine, a.playerId, key(), { type: "ueberfall", units: fleet, col: 0, row: 0, eventId: id });
  assert.equal(ma.ok, true, JSON.stringify(ma));
  const arr = (ma as { arriveAtMs: number }).arriveAtMs;
  while ((await processDue(engine, arr + 1000, 500)) > 0);
  const [won] = await db.select().from(tables.battleReport).where(and(like(tables.battleReport.kind, "weltereignis%"), eq(tables.battleReport.attackerPlayerId, a.playerId)));
  const loot = (won.report as { battle: { loot: Record<string, number>; attacker: { final: Record<string, number> } } }).battle;
  const plainCargo = Object.entries(loot.attacker.final).reduce((x, [u, n]) => x + (balance.units[u]?.cargo ?? 0) * n, 0);
  const total = Object.values(loot.loot).reduce((x, y) => x + y, 0);
  assert.ok(total > plainCargo, `Beute ${total} soll den Laderaum ohne Logistik (${plainCargo}) übersteigen`);
});

test("W-3: Lage meldet keinen Nachtschild, wenn ein eigener Angriff ihn aufgehoben hat", async () => {
  const p = await newPlayer("Nachtfalke", 80, (new Date().getUTCHours() + 3) % 24);
  const before = await lageView(engine, p.playerId);
  assert.ok(before.soon.some((r) => r.key === "nachtschild:start" || r.key === "nachtschild:ende"), JSON.stringify(before.soon.map((r) => r.key)));
  await patchBase(p.baseId, (s) => { s.protection.nightShieldSuspendedUntilMs = Date.now() + 3 * DAY; });
  const after = await lageView(engine, p.playerId);
  const keys = after.soon.map((r) => r.key);
  assert.ok(!keys.includes("nachtschild:start") && !keys.includes("nachtschild:ende"), JSON.stringify(keys));
  assert.ok(keys.includes("nachtschild:aufgehoben"));
});

test("W-9: Tagesbefehle – der Serienbonus des letzten Befehls gehört in die Lagerwarnung vor dem Abholen", async () => {
  const p = await newPlayer("Serie", 100);
  const v0 = await dailyView(engine, p.playerId);
  assert.equal(v0.challenges.length, 3);
  const today = dayKey(Date.now());
  const ids = v0.challenges.map((c) => c.id);
  await db.update(tables.dailyChallenge).set({ completedAt: new Date() }).where(sql`${tables.dailyChallenge.id} in (${sql.join(ids.map((i) => sql`${i}`), sql`, `)})`);
  await db.update(tables.dailyChallenge).set({ claimedAt: new Date() }).where(sql`${tables.dailyChallenge.id} in (${ids[0]}, ${ids[1]})`);
  await db.insert(tables.dailyStreak).values({ playerId: p.playerId, lastDay: addDays(today, -1), length: 2, best: 2 });
  const v = await dailyView(engine, p.playerId);
  const last = v.challenges.find((c) => c.id === ids[2])!;
  assert.ok(last.streakBonus && Object.values(last.streakBonus.reward).some((n) => n > 0), JSON.stringify(last));
  assert.ok(v.challenges.filter((c) => c.id !== ids[2]).every((c) => c.streakBonus === null));
});
