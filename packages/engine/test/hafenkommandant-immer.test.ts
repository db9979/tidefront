// Integrationstests gegen ein echtes PostgreSQL (wird geleert): Der Hafenkommandant verteidigt IMMER – auch gegen einen
// Sammelangriff (alliance-ops-battle.ts fightBase) und gegen die Großflotte (world-events-run.ts worldEventAttack).
// Bericht mit admirals.defender, Erfahrung/Schicksal wie beim Einzelüberfall (Nutzerentscheid 29.11.2026).
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { and, eq, sql } from "drizzle-orm";
import { createDb, migrateDb, tables } from "@tidefront/db";
import type { BaseState } from "@tidefront/game-core";
import {
  admiralView,
  appointAdmiral,
  chooseBase,
  createAlliance,
  openRaid,
  processDue,
  register,
  reportGet,
  runningSeason,
  seed,
  spawnWorldEvent,
  type Engine,
} from "../src/index.ts";
import { legacyFreeCoast } from "./legacy-coast.ts";

const url = process.env.TEST_DATABASE_URL;
const { db, client } = createDb(url ?? "postgres://invalid", 10);
const engine: Engine = { db, notify: () => {}, log: () => {}, push: () => {} };
let keyN = 0;
const key = () => `hk${++keyN}-${Date.now()}`;

async function newPlayer(name: string, field: number) {
  const p = await register(db, { inviteCode: "TEST", name, password: "geheim123" });
  const f = legacyFreeCoast(field);
  const r = await chooseBase(engine, p.playerId, key(), { ...f, name: `Hafen ${name}`, nightShieldStartHour: null, tzOffsetMinutes: 0 });
  assert.equal(r.ok, true, JSON.stringify(r));
  return { playerId: p.playerId, baseId: (r as { baseId: number }).baseId, ...f };
}
type P = Awaited<ReturnType<typeof newPlayer>>;

async function patchBase(baseId: number, patch: (s: BaseState) => void) {
  const [b] = await db.select().from(tables.base).where(eq(tables.base.id, baseId));
  const s = b.state as BaseState;
  patch(s);
  await db.update(tables.base).set({ state: s }).where(eq(tables.base.id, baseId));
}

/** Taler gutschreiben, mit Gegenbuchung im Journal. */
async function grantCredits(playerId: number, amount: number) {
  const [p] = await db.select({ trader: tables.player.trader }).from(tables.player).where(eq(tables.player.id, playerId));
  const t = p.trader as { credits: number };
  await db.update(tables.player).set({ trader: { ...t, credits: t.credits + amount } }).where(eq(tables.player.id, playerId));
  await db.insert(tables.tradeLedger).values([
    { tradeId: `grant-${playerId}-${amount}`, tMs: Date.now(), account: `player:${playerId}`, asset: "credits", amount: amount.toFixed(2) },
    { tradeId: `grant-${playerId}-${amount}`, tMs: Date.now(), account: "test", asset: "credits", amount: (-amount).toFixed(2) },
  ]);
}

async function runUntil(ms: number) {
  while ((await processDue(engine, ms, 500)) > 0);
}

/** Hafen mit Hafenkommandant (Verteidigung) und starker Besatzung. */
async function withCommander(p: P) {
  await patchBase(p.baseId, (s) => {
    s.buildings.hafenkommandantur = 4; s.buildings.lagerkomplex = 10; s.buildings.kommandozentrale = 10;
    s.resources = { stahl: 90000, treibstoff: 90000, elektronik: 90000, proviant: 90000 };
    s.units = { zerstoerer: 30 };
    s.protection.createdAtMs = 0;
  });
  await grantCredits(p.playerId, 10000);
  const r = await appointAdmiral(engine, p.playerId, key(), { name: null, spec: "verteidigung" });
  assert.equal(r.ok, true, JSON.stringify(r));
  const a = (await admiralView(engine, p.playerId))!.list[0];
  assert.equal(a.stationed, true, "erster Admiral wird Hafenkommandant");
  return a;
}

type Side = { name: string; hidden?: boolean; lines?: { path: string; factor: number }[]; xpGain?: number; fate?: string };

let A: P, T: P, Z: P;

before(async () => {
  if (!url) throw new Error("TEST_DATABASE_URL fehlt");
  await db.execute(sql`drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;`);
  await migrateDb(db);
  await seed(db, "TEST:100");
  A = await newPlayer("Angriff", 0);
  T = await newPlayer("Ziel", 2);
  Z = await newPlayer("Flottenziel", 66); // Shetland/Schottland – wie im Großflotten-Test
  // Keine Kartell-Überfälle während der Tests.
  await db.delete(tables.gameEvent).where(eq(tables.gameEvent.type, "raid_launch"));
});

after(async () => {
  await client.end();
});

test("Sammelangriff: Hafenkommandant des Ziels verteidigt mit (Kampfwerte, Erfahrung, Bericht)", async () => {
  const adm = await withCommander(T);
  await patchBase(A.baseId, (s) => {
    s.units = { korvette: 4, landungsschiff: 2, schuetzen: 120 };
    s.resources = { ...s.resources, stahl: 30000, treibstoff: 60000, elektronik: 8000, proviant: 60000 };
    s.buildings.hafenkommandantur = 4;
    s.protection.createdAtMs = 0;
  });
  await createAlliance(engine, A.playerId, { name: "Angriffsbund", tag: "AB" });
  const o = await openRaid(engine, A.playerId, key(), { col: T.col, row: T.row, units: { korvette: 2, landungsschiff: 1, schuetzen: 60 }, joinMinutes: 20, arriveMinutes: 25 });
  assert.equal(o.ok, true, JSON.stringify(o));
  const raidId = (o as { raidId: number }).raidId;
  await runUntil(Date.now() + 6 * 3600000);
  const [done] = await db.select().from(tables.allianceRaid).where(eq(tables.allianceRaid.id, raidId));
  assert.equal(done.status, "beendet");
  const rt = await reportGet(engine, T.playerId, done.reportId!);
  const d = rt!.data as { battle: { winner: string; setup?: { defender?: { modifiers?: unknown } } }; admirals?: { defender?: Side; attacker?: Side } };
  assert.ok(d.admirals?.defender, "Bericht nennt den Hafenkommandanten");
  assert.equal(d.admirals!.defender!.name, adm.name);
  assert.ok(d.admirals!.defender!.lines!.some((l) => l.path === "hp.anlage"), "Verteidigungswerte wirken daheim");
  assert.equal(d.battle.winner, "defender");
  assert.ok(d.admirals!.defender!.xpGain! > 0);
  const after = (await admiralView(engine, T.playerId))!.list.find((a) => a.id === adm.id)!;
  assert.equal(after.battles, 1);
  assert.equal(after.wins, 1);
  assert.equal(after.xp, d.admirals!.defender!.xpGain);
  // Der Angreifer sieht vom Hafenkommandanten nur Name und Rang.
  const ra = await reportGet(engine, A.playerId, done.reportId!);
  const da = ra!.data as { admirals?: { defender?: Side } };
  assert.equal(da.admirals?.defender?.hidden, true);
  assert.equal(da.admirals?.defender?.lines, undefined);
});

test("Großflotte: Hafenkommandant des angegriffenen Hafens verteidigt mit", async () => {
  const adm = await withCommander(Z);
  const s = await runningSeason(db);
  const ev = await db.transaction((tx) => spawnWorldEvent(tx, Date.now(), "grossflotte", s!.id, 0, Z.baseId));
  assert.ok(ev && ev.kind === "grossflotte");
  const [row] = await db.select().from(tables.worldEvent).where(eq(tables.worldEvent.id, ev.id));
  assert.equal((row.data as { targets: { baseId: number }[] }).targets[0].baseId, Z.baseId);
  await runUntil(row.activeAt.getTime() + 1000);
  const [rep] = await db.select().from(tables.battleReport)
    .where(and(eq(tables.battleReport.kind, "weltereignis"), eq(tables.battleReport.defenderBaseId, Z.baseId)));
  assert.ok(rep, "Großflotte hat angegriffen");
  const view = await reportGet(engine, Z.playerId, rep.id);
  const d = view!.data as { battle: { winner: string }; admirals?: { defender?: Side } };
  assert.ok(d.admirals?.defender, "Bericht nennt den Hafenkommandanten");
  assert.equal(d.admirals!.defender!.name, adm.name);
  assert.ok(d.admirals!.defender!.lines!.some((l) => l.path === "hp.anlage"));
  const after = (await admiralView(engine, Z.playerId))!.list.find((a) => a.id === adm.id);
  if (d.admirals!.defender!.fate === "gefallen") assert.equal(after, undefined);
  else assert.equal(after!.battles, 1, "Kampf beim Admiral gezählt");
});
