// Integrationstest Bedrohungen eigener Felder (engine fields-threats.ts): geplanter Kartellangriff mit Stärke und
// Ankunft, Spielerangriff erst nach Radar-Erkennung (mit Angreifer, ohne Stärke), fremde Felder ohne Bedrohung,
// Lage-Zeile wie bei Hafenangriffen (TEST_DATABASE_URL; die Datenbank wird geleert).
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { eq, sql } from "drizzle-orm";
import { createDb, migrateDb, tables } from "@tidefront/db";
import { nestSites, isCoast, hexDistanceKm, COLS, ROWS } from "@tidefront/world";
import type { BaseState } from "@tidefront/game-core";
import { chooseBase, ensureFieldPlanner, fieldsView, lageView, launchMission, processDue, register, seed, type Engine } from "../src/index.ts";
import { fieldThreats } from "../src/fields-threats.ts";
import { ownedBy } from "../src/fields-core.ts";

const url = process.env.TEST_DATABASE_URL;
const DAY = 24 * 3600000;
const { db, client } = createDb(url ?? "postgres://invalid", 20);
const engine: Engine = { db, notify: () => {}, log: () => {} };
let keyN = 0;
const key = () => `th${++keyN}-${Date.now()}`;
const used = new Set<string>();

function coastNear(near: { col: number; row: number } | null, minKm = 300, maxKm = 700): { col: number; row: number } {
  const nests = new Set(nestSites().map((n) => `${n.col},${n.row}`));
  for (let row = 20; row < ROWS; row++) for (let col = 10; col < COLS; col++) {
    const k = `${col},${row}`;
    if (!isCoast(col, row) || nests.has(k) || used.has(k)) continue;
    if (near) {
      const d = hexDistanceKm(near, { col, row });
      if (d < minKm || d > maxKm) continue;
    }
    used.add(k);
    return { col, row };
  }
  throw new Error("no coast");
}

async function newPlayer(name: string, at: { col: number; row: number }, radar: number) {
  const p = await register(db, { inviteCode: "TEST", name, password: "geheim123" });
  const r = await chooseBase(engine, p.playerId, key(), { ...at, name: `Hafen ${name}`, nightShieldStartHour: null, tzOffsetMinutes: 0 });
  assert.equal(r.ok, true, JSON.stringify(r));
  const baseId = (r as { baseId: number }).baseId;
  const [b] = await db.select().from(tables.base).where(eq(tables.base.id, baseId));
  const s = b.state as BaseState;
  s.protection.createdAtMs = Date.now() - 30 * DAY;
  s.resources = { stahl: 500_000, treibstoff: 500_000, elektronik: 500_000, proviant: 500_000 };
  Object.assign(s.buildings, { kommandozentrale: 15, hafenkommandantur: 10, lagerkomplex: 15, kraftwerk: 15, radarstation: radar });
  s.units = { ...s.units, zerstoerer: 30, korvette: 30 };
  await db.update(tables.base).set({ state: s }).where(eq(tables.base.id, baseId));
  return { playerId: p.playerId, baseId, ...at };
}

async function runUntil(ms: number) {
  while ((await processDue(engine, ms, 500)) > 0);
}

before(async () => {
  if (!url) throw new Error("TEST_DATABASE_URL fehlt");
  await db.execute(sql`drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;`);
  await migrateDb(db);
  await seed(db, "TEST:100");
});

after(async () => {
  await client.end();
});

test("Bedrohungen eigener Felder: Kartell geplant, Spielerangriff erst erkannt, fremdes Feld ohne", async () => {
  // Ohne Radar im Heimathafen: der Spielerangriff bleibt zunächst unerkannt (Vorwarnzeit 0).
  const a = await newPlayer("Feldherrin", coastNear(null), 0);
  const b = await newPlayer("Rivale", coastNear(a), 5);
  assert.ok(await ensureFieldPlanner(db, Date.now()));
  await db.delete(tables.gameEvent).where(sql`${tables.gameEvent.type} = 'raid_launch' or ${tables.gameEvent.type} like 'world_event%'`);
  const all = (await db.select().from(tables.resourceField)).filter((x) => x.ownerId === null);
  const f = all.sort((x, y) => hexDistanceKm(x, a) - hexDistanceKm(y, a))[0];
  await db.update(tables.resourceField).set({ guard: {}, guardAt: new Date(Date.now() + 30 * DAY) }).where(eq(tables.resourceField.id, f.id));
  const go = await launchMission(engine, a.playerId, key(), { type: "besetzen", units: { zerstoerer: 4 }, col: f.col, row: f.row, fieldId: f.id, stayAll: true });
  assert.equal(go.ok, true, JSON.stringify(go));
  await runUntil((go as { arriveAtMs: number }).arriveAtMs + 1000);
  const [owned] = await db.select().from(tables.resourceField).where(eq(tables.resourceField.id, f.id));
  assert.equal(owned.ownerId, a.playerId);

  // Ruhe: keine Bedrohung.
  let view = (await fieldsView(engine, a.playerId))!;
  assert.deepEqual(view.fields.find((x) => x.id === f.id)!.threats, []);

  // Kartell gewürfelt (field_raid geplant, wie fields-run.ts fieldTick): mit Stärke und Ankunft, ohne Kurs.
  const raidAt = Date.now() + 3600000;
  await db.insert(tables.gameEvent).values({ type: "field_raid", dueAt: new Date(raidAt), payload: { fieldId: f.id, ownerId: a.playerId, units: { schnellboot: 9 } }, baseId: null });
  view = (await fieldsView(engine, a.playerId))!;
  const onMap = view.fields.find((x) => x.id === f.id)!.threats;
  assert.equal(onMap.length, 1);
  assert.equal(onMap[0].type, "kartell");
  assert.deepEqual(onMap[0].units, { schnellboot: 9 });
  assert.equal(onMap[0].arriveAtMs, raidAt);
  assert.equal(onMap[0].from, null, "Kartell ohne erfundene Route");
  assert.equal(view.mine.find((m) => m.id === f.id)!.threats.length, 1, "auch unter Meine Felder");

  // Fremdes Feld: der Rivale sieht die Bedrohung nicht (weder auf der Karte noch in seiner Liste).
  const other = (await fieldsView(engine, b.playerId))!;
  assert.deepEqual(other.fields.find((x) => x.id === f.id)!.threats, []);
  assert.deepEqual(await fieldThreats(db, b.playerId, await ownedBy(db, b.playerId), Date.now()), []);

  // Spielerangriff unterwegs, aber vom Radar (noch) nicht erfasst: fehlt.
  const atk = await launchMission(engine, b.playerId, key(), { type: "besetzen", units: { zerstoerer: 12 }, col: f.col, row: f.row, fieldId: f.id, stayAll: true });
  assert.equal(atk.ok, true, JSON.stringify(atk));
  const atkId = (atk as { missionId: number }).missionId;
  const arrive = (atk as { arriveAtMs: number }).arriveAtMs;
  let list = await fieldThreats(db, a.playerId, await ownedBy(db, a.playerId), Date.now());
  assert.deepEqual(list.map((x) => x.type), ["kartell"], "unerkannter Angriff bleibt verborgen");

  // Erkannt (Radar, einmal erkannt bleibt erkannt): erscheint mit Angreifer und Ankunft, ohne Stärke, mit Kurs.
  await db.update(tables.mission).set({ plan: sql`jsonb_set(${tables.mission.plan}, '{detectedAtMs}', to_jsonb(${Date.now() - 1000}::bigint))` }).where(eq(tables.mission.id, atkId));
  list = await fieldThreats(db, a.playerId, await ownedBy(db, a.playerId), Date.now());
  const seen = list.find((x) => x.type === "spieler");
  assert.ok(seen, JSON.stringify(list));
  assert.equal(seen.attacker, "Rivale");
  assert.equal(seen.arriveAtMs, arrive);
  assert.equal(seen.units, null, "Stärke verrät die Warnmeldung nicht");
  assert.equal(seen.key, `spieler:${atkId}`);
  assert.ok(seen.from && (seen.from.col !== f.col || seen.from.row !== f.row), `Position des erkannten Verbands: ${JSON.stringify(seen.from)}`);
  assert.deepEqual(list.map((x) => x.arriveAtMs), [...list.map((x) => x.arriveAtMs)].sort((x, y) => x - y), "nach Ankunft sortiert");

  // Lage: beide als Angriff (dringend), Sprung auf das Feld.
  const lage = await lageView(engine, a.playerId);
  const rows = lage.soon.filter((r) => r.key.startsWith("feldangriff:"));
  assert.equal(rows.length, 2, JSON.stringify(lage.soon));
  assert.ok(rows.every((r) => r.kind === "angriff" && r.urgent && r.jump?.to === "map"));
  assert.ok(rows.some((r) => r.text.startsWith("Kartell greift ") && r.sub?.startsWith("9 Schnellboote")));
  assert.ok(rows.some((r) => r.text.startsWith("Rivale greift ")));
  assert.ok(lage.urgent.attacks >= 2);
  const brief = await lageView(engine, b.playerId);
  assert.equal(brief.soon.filter((r) => r.key.startsWith("feldangriff:")).length, 0, "Angreifer bekommt keine Feldwarnung");
});
