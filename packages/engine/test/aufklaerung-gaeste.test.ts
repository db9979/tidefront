// Integrationstest gegen ein echtes PostgreSQL (wird geleert): Die Aufklärung eines Spielerhafens meldet die dort
// stationierten Verbündeten (Besitzer, Einheiten je nach Sicht) im Bericht und in der „letzten Aufklärung“, mit der
// Probekampf und Vorschlag rechnen (Nutzerentscheid 29.11.2026, game-core scout-guests.ts).
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { eq, sql } from "drizzle-orm";
import { createDb, migrateDb, tables } from "@tidefront/db";
import type { BaseState, ScoutGuest } from "@tidefront/game-core";
import {
  chooseBase, createAlliance, lastScout, launchMission, processDue, register, reportGet, reportMailParts, seed, type Engine,
} from "../src/index.ts";
import { legacyFreeCoast } from "./legacy-coast.ts";

const url = process.env.TEST_DATABASE_URL;
const { db, client } = createDb(url ?? "postgres://invalid", 10);
const engine: Engine = { db, notify: () => {}, log: () => {}, push: () => {} };
let keyN = 0;
const key = () => `ag${++keyN}-${Date.now()}`;

async function newPlayer(name: string, field: number) {
  const p = await register(db, { inviteCode: "TEST", name, password: "geheim123" });
  const f = legacyFreeCoast(field);
  const r = await chooseBase(engine, p.playerId, key(), { ...f, name: `Hafen ${name}`, nightShieldStartHour: null, tzOffsetMinutes: 0 });
  assert.equal(r.ok, true, JSON.stringify(r));
  const baseId = (r as { baseId: number }).baseId;
  const [b] = await db.select().from(tables.base).where(eq(tables.base.id, baseId));
  const s = b.state as BaseState;
  s.units = { korvette: 4, schuetzen: 40, landungsschiff: 1 };
  s.resources = { ...s.resources, stahl: 30000, treibstoff: 60000, elektronik: 8000, proviant: 60000 };
  s.buildings.hafenkommandantur = 4;
  s.protection.createdAtMs = 0;
  await db.update(tables.base).set({ state: s }).where(eq(tables.base.id, baseId));
  return { playerId: p.playerId, baseId, ...f };
}

async function runUntil(ms: number) {
  while ((await processDue(engine, ms, 500)) > 0);
}

let A: Awaited<ReturnType<typeof newPlayer>>, T: typeof A, G: typeof A;

before(async () => {
  if (!url) throw new Error("TEST_DATABASE_URL fehlt");
  await db.execute(sql`drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;`);
  await migrateDb(db);
  await seed(db, "TEST:100");
  A = await newPlayer("Spaeher", 0);
  T = await newPlayer("Gastgeber", 2);
  G = await newPlayer("Gast", 20);
  await db.delete(tables.gameEvent).where(eq(tables.gameEvent.type, "raid_launch"));
  const sued = (await createAlliance(engine, T.playerId, { name: "Südbund", tag: "SB" })).allianceId;
  await db.insert(tables.allianceMember).values({ playerId: G.playerId, allianceId: sued, role: "mitglied" });
});

after(async () => {
  await client.end();
});

test("Aufklärung meldet stationierte Verbündete; die letzte Aufklärung liefert sie dem Probekampf", async () => {
  const st = await launchMission(engine, G.playerId, key(), { type: "stationierung", units: { korvette: 2, landungsschiff: 1, schuetzen: 30 }, col: T.col, row: T.row });
  assert.equal(st.ok, true, JSON.stringify(st));
  const [sm] = await db.select().from(tables.mission).where(eq(tables.mission.id, (st as { missionId: number }).missionId));
  await runUntil(sm.arriveAt.getTime() + 1);
  const r = await launchMission(engine, A.playerId, key(), { type: "aufklaerung", units: { korvette: 1 }, col: T.col, row: T.row });
  assert.equal(r.ok, true, JSON.stringify(r));
  const [m0] = await db.select().from(tables.mission).where(eq(tables.mission.id, (r as { missionId: number }).missionId));
  await runUntil(m0.arriveAt.getTime() + 1);
  const [m] = await db.select().from(tables.mission).where(eq(tables.mission.id, m0.id));
  const rep = await reportGet(engine, A.playerId, m.reportId!);
  const scout = (rep!.data as { scout: { guests?: ScoutGuest[]; uncertain?: { heavy: boolean } } }).scout;
  assert.ok(scout.guests, "Bericht nennt die Gäste");
  assert.equal(scout.guests!.length, 1);
  assert.equal(scout.guests![0].owner, "Gast");
  // Sicht je nach Nebel am Ziel: klar genau, Nebel gerundet, dichter Nebel nur Größenklasse.
  if (!scout.uncertain) assert.deepEqual(scout.guests![0].units, { korvette: 2, landungsschiff: 1, schuetzen: 30 });
  else if (scout.uncertain.heavy) assert.equal(scout.guests![0].size, "mittel");
  else assert.deepEqual(scout.guests![0].units, { korvette: 2, landungsschiff: 1, schuetzen: 30 });
  const last = await lastScout(db, A.playerId, T.col, T.row);
  assert.deepEqual(last!.guests, scout.guests, "letzte Aufklärung liefert die Gäste");
  // Mail: Abschnitt „Stationierte Verbündete“.
  const mail = reportMailParts({ id: rep!.id, kind: rep!.kind, title: rep!.title, atMs: rep!.atMs, role: "attacker", winner: rep!.winner, data: rep!.data });
  assert.ok(mail.blocks.some((b) => b.type === "section" && b.title === "Stationierte Verbündete"));
});
