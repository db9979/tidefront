// Lage und Berichte (ENTSCHEIDUNGEN-8.md, „Alles andere“) gegen ein echtes PostgreSQL (TEST_DATABASE_URL; die Datenbank
// wird geleert): „Spieler ohne Allianz – einladen“ (nur Führung/Offiziere mit freien Plätzen, keine ganz Neuen), freie
// Missions-/Ausbildungsplätze nur wenn sinnvoll und nie dringend, Gezeit-Zeile (Morgenbericht, Rückkehrkarte),
// Schicksal des gegnerischen Admirals nur für den Sieger, Vertragsangebot verbundener Spieler „zählt nicht“.
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { eq, sql } from "drizzle-orm";
import { createDb, migrateDb, tables } from "@tidefront/db";
import type { BaseState } from "@tidefront/game-core";
import {
  addBot, chooseBase, contractsView, createAlliance, ensurePolitikPlan, invalidatePolitikCache, inviteCandidates, invitePlayer,
  lageSince, lageView, pickTide, politikSummarySection, register, requestJoin, seed, tideLine, type Engine,
} from "../src/index.ts";
import { hideOpponentSetup } from "../src/report-sim-view.ts";
import { ALLIANCE_MAX_SETTING } from "../src/alliance-core.ts";
import { setSetting } from "../src/settings.ts";
import { admiralLines } from "../src/mail-report-battle.ts";
import { freeCoastField } from "./multi-base.ts";

const url = process.env.TEST_DATABASE_URL;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const { db, client } = createDb(url ?? "postgres://invalid", 20);
const engine: Engine = { db, notify: () => {}, log: () => {} };
let keyN = 0;
const key = () => `rs2-${++keyN}-${Date.now()}`;

async function human(name: string, opts: { ageDays?: number; seenDaysAgo?: number } = {}) {
  const p = await register(db, { inviteCode: "TEST", name, password: "geheim123" });
  const f = await freeCoastField(db);
  const r = await chooseBase(engine, p.playerId, key(), { ...f, name: `Hafen ${name}`, nightShieldStartHour: null, tzOffsetMinutes: 0 });
  assert.equal(r.ok, true, JSON.stringify(r));
  const now = Date.now();
  await db.update(tables.player).set({
    createdAt: new Date(now - (opts.ageDays ?? 30) * DAY), lastSeenAt: new Date(now - (opts.seenDaysAgo ?? 0) * DAY),
  }).where(eq(tables.player.id, p.playerId));
  return { playerId: p.playerId, baseId: (r as { baseId: number }).baseId };
}

async function patchBase(baseId: number, patch: (s: BaseState) => void) {
  const [b] = await db.select().from(tables.base).where(eq(tables.base.id, baseId));
  const s = b.state as BaseState;
  patch(s);
  await db.update(tables.base).set({ state: s }).where(eq(tables.base.id, baseId));
}

let seasonId = 0;

before(async () => {
  if (!url) throw new Error("TEST_DATABASE_URL fehlt");
  await db.execute(sql`drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;`);
  await migrateDb(db);
  await seed(db, "TEST:100");
  const start = Date.now() - 12 * DAY;
  const [s] = await db.update(tables.season).set({ startsAt: new Date(start), endsAt: new Date(start + 42 * DAY) }).where(eq(tables.season.status, "running")).returning();
  seasonId = s.id;
});

after(async () => {
  await client.end();
});

test("Lage: „Spieler ohne Allianz – einladen“ nur für Führung/Offiziere mit freien Plätzen; ohne ganz Neue, Inaktive, Gebundene", async () => {
  const lead = await human("Leitung");
  const member = await human("Matrose");
  const free = await human("Freibeuterin");
  const fresh = await human("Frischling", { ageDays: 0.2 });
  const idle = await human("Schlaefer", { seenDaysAgo: 10 });
  const other = await human("Fremdbund");
  await addBot(engine, "haendler");
  const a = await createAlliance(engine, lead.playerId, { name: "Graue Flotte", tag: "GF" });
  assert.equal(a.ok, true, JSON.stringify(a));
  assert.equal((await createAlliance(engine, other.playerId, { name: "Andere", tag: "AN" })).ok, true);
  assert.equal((await invitePlayer(engine, lead.playerId, member.playerId)).ok, true);
  // Matrose nimmt an (Anfrage zur Einladung = Beitritt).
  assert.equal((await requestJoin(engine, member.playerId, (a as { allianceId: number }).allianceId)).ok, true);

  const c = await inviteCandidates(db, lead.playerId);
  assert.equal(c.show, true);
  assert.ok(c.free >= 1);
  assert.deepEqual(c.players.map((p) => p.name), ["Freibeuterin"], JSON.stringify(c.players));
  assert.equal((await inviteCandidates(db, member.playerId)).show, false, "einfaches Mitglied: keine Liste");
  assert.equal((await inviteCandidates(db, free.playerId)).show, false, "ohne Allianz: keine Liste");

  // Eingeladen: verschwindet aus der Liste.
  assert.equal((await invitePlayer(engine, lead.playerId, free.playerId)).ok, true);
  assert.equal((await inviteCandidates(db, lead.playerId)).show, false);
  // Ganz Neuer wird nach einem Tag vorgeschlagen; volle Allianz: keine Liste.
  await db.update(tables.player).set({ createdAt: new Date(Date.now() - 2 * DAY) }).where(eq(tables.player.id, fresh.playerId));
  assert.deepEqual((await inviteCandidates(db, lead.playerId)).players.map((p) => p.name), ["Frischling"]);
  await setSetting(db, ALLIANCE_MAX_SETTING, "2");
  const full = await inviteCandidates(db, lead.playerId);
  assert.equal(full.show, false);
  assert.equal(full.free, 0);
  await db.delete(tables.serverSetting).where(eq(tables.serverSetting.key, ALLIANCE_MAX_SETTING));
  void idle;
});

test("Lage: freie Missions- und Ausbildungsplätze nur, wenn sinnvoll, und nie dringend", async () => {
  const p = await human("Leerlauf");
  await patchBase(p.baseId, (s) => { s.units = {}; s.trainingQueue = []; });
  let v = await lageView(engine, p.playerId);
  const has = (t: string) => v.waiting.some((r) => r.text.includes(t));
  assert.equal(has("Missionsplatz"), false, "ohne Kampfeinheiten kein Missionsplatz-Hinweis");
  await patchBase(p.baseId, (s) => { s.units = { korvette: 2 }; s.buildings.werft = Math.max(1, s.buildings.werft ?? 0); s.resources = { stahl: 50_000, treibstoff: 50_000, proviant: 50_000, elektronik: 50_000 }; });
  v = await lageView(engine, p.playerId);
  const row = v.waiting.find((r) => r.text.includes("Missionsplatz") || r.text.includes("Missionsplätze"));
  assert.ok(row, JSON.stringify(v.waiting.map((r) => r.text)));
  assert.equal(row!.urgent, false, "nicht dringend");
  assert.ok(row!.text.includes("Ausbildung frei"), row!.text);
  assert.ok(!v.urgent.keys.includes(row!.key), "zählt nicht am Navigationszeichen");
  const brief = await lageView(engine, p.playerId, { brief: true });
  assert.ok(!brief.urgent.keys.some((k) => k.startsWith("hafen:")));
});

test("Gezeit-Zeile: laufend vor kommend, Gezeit vor Beschluss; im Morgenbericht und auf der Rückkehrkarte", async () => {
  const now = Date.now();
  const w = (o: Partial<Parameters<typeof pickTide>[0][number]>) => ({ id: 1, slot: "gezeit" as const, idx: 0, startMs: now, endMs: now + DAY, planKind: null, good: null, effect: "sturmzeit" as const, source: "plan" as const, ...o });
  assert.equal(pickTide([w({ startMs: now + 40 * HOUR, endMs: now + 112 * HOUR })], now), null, "zu weit voraus");
  const soon = pickTide([w({ startMs: now + 10 * HOUR, endMs: now + 82 * HOUR })], now)!;
  assert.equal(soon.running, false);
  assert.match(soon.text, /^Gezeit: Sturmzeit ab /);
  const both = pickTide([w({ slot: "woche", source: "seerat", effect: "geleitschutz", startMs: now - HOUR }), w({ startMs: now - 2 * HOUR, endMs: now + HOUR, effect: "handelskrise" })], now)!;
  assert.match(both.text, /^Gezeit: Handelskrise läuft bis /);
  assert.equal(pickTide([w({ effect: "ruhig", startMs: now - HOUR })], now), null, "Ruhige See zählt nicht");

  // Echter Plan: Fenster ruhigstellen, eine laufende Sturmzeit eintragen.
  await ensurePolitikPlan(db, now);
  await db.update(tables.politikFenster).set({ effect: "ruhig" }).where(eq(tables.politikFenster.seasonId, seasonId));
  await db.insert(tables.politikFenster).values({
    seasonId, slot: "gezeit", idx: 9, planKind: "sturmzeit", good: null, effect: "sturmzeit", source: "plan", startsAt: new Date(now - HOUR), endsAt: new Date(now + 71 * HOUR),
  });
  invalidatePolitikCache();
  const t = (await tideLine(db, now))!;
  assert.equal(t.running, true);
  assert.match(t.text, /Sturmzeit läuft bis/);
  const p = await human("Rueckkehr");
  const sec = await politikSummarySection(db, p.playerId, now - DAY, now);
  assert.equal(sec?.title, "Weltpolitik");
  assert.match(sec!.lines[0], /Sturmzeit läuft bis .*Schwere See/);
  // Rückkehrkarte: Zeile da; die Sturmzeit begann nach der letzten Quittung – Anlass für die Karte.
  await db.update(tables.player).set({ lageAckAt: new Date(now - 2 * HOUR) }).where(eq(tables.player.id, p.playerId));
  const since = await lageSince(engine, p.playerId, now);
  assert.match(since.tide?.text ?? "", /Sturmzeit/);
  assert.equal(since.show, true);
});

test("Kampfbericht: Schicksal des gegnerischen Admirals nur für den Sieger (Ansicht, Mail, Simulator)", () => {
  const adm = {
    attacker: { name: "Rot", rankName: "Kapitän", specs: [{ id: "x", name: "Sturm" }], lines: [], xpGain: 0, xp: 10, promoted: null, lossShare: 0.8, roll: 3, fate: "gefangen", until: 1_900_000_000_000 },
    defender: { name: "Blau", rankName: "Kommodore", specs: [], lines: [], xpGain: 50, xp: 60, promoted: null, lossShare: 0.1, roll: null, fate: "unversehrt", until: null },
  };
  const data = { battle: { winner: "defender", setup: {} }, admirals: adm };
  const forWinner = hideOpponentSetup(data, "defender", true).admirals as Record<string, Record<string, unknown>>;
  assert.deepEqual(forWinner.attacker, { name: "Rot", rankName: "Kapitän", hidden: true, fate: "gefangen", until: 1_900_000_000_000 });
  assert.equal(forWinner.defender.xp, 60, "eigener Admiral vollständig");
  const forLoser = hideOpponentSetup(data, "attacker", true).admirals as Record<string, Record<string, unknown>>;
  assert.deepEqual(forLoser.defender, { name: "Blau", rankName: "Kommodore", hidden: true }, "Verlierer: nur Rang und Name");
  assert.equal(forLoser.attacker.fate, "gefangen", "eigenes Schicksal bleibt");
  assert.match(admiralLines("Angreifer", forWinner.attacker as never)[0], /Kapitän Rot · in Gefangenschaft geraten bis/);
  assert.equal(admiralLines("Verteidiger", forLoser.defender as never)[0], "Verteidiger: Kommodore Blau");
  // Kein Spieler-Gegner: alles bleibt.
  assert.equal((hideOpponentSetup(data, "attacker", false).admirals as typeof adm).defender.xp, 60);
});

test("Lieferverträge: Angebot eines verbundenen Spielers erlaubt, aber als „zählt nicht“ gekennzeichnet", async () => {
  const x = await human("Bundgeber");
  const y = await human("Bundnehmer");
  const z = await human("Fremder");
  const a = await createAlliance(engine, x.playerId, { name: "Bund der Drei", tag: "BD" });
  assert.equal(a.ok, true);
  assert.equal((await invitePlayer(engine, x.playerId, y.playerId)).ok, true);
  assert.equal((await requestJoin(engine, y.playerId, (a as { allianceId: number }).allianceId)).ok, true);
  const now = Date.now();
  const k = 1;
  await db.insert(tables.marketContract).values({
    kind: "spieler", status: "angeboten", sellerId: x.playerId, sellerBaseId: x.baseId, buyerId: null, proposerId: x.playerId, resource: "stahl", qty: 200,
    buyerUnit: k, sellerUnit: k, course: k, delivery: "konvoi", dueAt: new Date(now + 2 * DAY), settleAt: new Date(now + 2 * DAY), offerUntil: new Date(now + DAY),
    createdAt: new Date(now),
  });
  const vy = await contractsView(engine, y.playerId);
  const vz = await contractsView(engine, z.playerId);
  assert.ok(vy.enabled && vz.enabled);
  if (!vy.enabled || !vz.enabled) return;
  assert.equal(vy.proposals.length, 1);
  assert.equal(vy.proposals[0].counts, false, "Allianzmitglied: zählt nicht");
  assert.equal(vz.proposals[0].counts, true, "Fremder: zählt");
});
