// Ruf – Lücken zur Vorlage 3.3 (ENTSCHEIDUNGEN-8.md) gegen ein echtes PostgreSQL (TEST_DATABASE_URL; die Datenbank wird
// geleert): Weltereignis +4 (Deckel je Woche), Minen gegen Kapitäne ohne Krieg (−3 je Tag), Sammelangriff auf ein
// Schwachziel wie ein Überfall, Handel unter Menschen ohne Absprache-Verbindung, Spielerverträge unter verbundenen
// Spielern zählen nicht; Zwischenspeicher der Ruf-Abfragen (verworfen beim Buchen).
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { eq, sql } from "drizzle-orm";
import { createDb, migrateDb, tables } from "@tidefront/db";
import { COLS, ROWS, isCoast, isTradePortHex, nestSites } from "@tidefront/world";
import type { BaseState } from "@tidefront/game-core";
import { chooseBase, clearRufCache, forgetRuf, register, rufOf, RUF_CACHE_MS, seed, type Engine } from "../src/index.ts";

const url = process.env.TEST_DATABASE_URL;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const { db, client } = createDb(url ?? "postgres://invalid", 20);
const engine: Engine = { db, notify: () => {}, log: () => {} };
let keyN = 0;
const key = () => `ruf2-${++keyN}-${Date.now()}`;
let fieldN = 0;

function freeCoast(skip: number): { col: number; row: number } {
  const nests = new Set(nestSites().map((n) => `${n.col},${n.row}`));
  let k = 0;
  for (let row = 12; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    if (isCoast(col, row) && !isTradePortHex(col, row) && !nests.has(`${col},${row}`) && k++ === skip) return { col, row };
  }
  throw new Error("no coast");
}

/** Mensch mit Hafen, seit 30 Tagen angemeldet (kein Anfängerschutz des Rufs). */
async function human(name: string) {
  const p = await register(db, { inviteCode: "TEST", name, password: "geheim123" });
  const f = freeCoast(5 * fieldN++);
  const r = await chooseBase(engine, p.playerId, key(), { ...f, name: `Hafen ${name}`, nightShieldStartHour: null, tzOffsetMinutes: 0 });
  assert.equal(r.ok, true, JSON.stringify(r));
  const baseId = (r as { baseId: number }).baseId;
  const [b] = await db.select().from(tables.base).where(eq(tables.base.id, baseId));
  const s = b.state as BaseState;
  s.protection.createdAtMs = Date.now() - 30 * DAY;
  await db.update(tables.base).set({ state: s }).where(eq(tables.base.id, baseId));
  await db.update(tables.player).set({ lastSeenAt: new Date(), createdAt: new Date(Date.now() - 30 * DAY) }).where(eq(tables.player.id, p.playerId));
  return { playerId: p.playerId, baseId };
}

async function report(v: { kind: string; attacker: number | null; defender: number | null; atMs: number; report: unknown }) {
  await db.insert(tables.battleReport).values({
    kind: v.kind, title: v.kind, attackerPlayerId: v.attacker, defenderPlayerId: v.defender, winner: null, balanceVersion: "test",
    report: v.report as object, createdAt: new Date(v.atMs),
  });
}

async function worldEvent(atMs: number, damage: { playerId: number; hp: number }[], winner: number | null = null) {
  const [ev] = await db.insert(tables.worldEvent).values({
    kind: "grossflotte", status: "ended", outcome: winner ? "defeated" : "escaped", seasonId, col: 1, row: 1, units: {}, initialUnits: {},
    data: { initialHp: 1000 }, startsAt: new Date(atMs - DAY), activeAt: new Date(atMs - DAY), endsAt: new Date(atMs), endedAt: new Date(atMs), winnerPlayerId: winner,
  }).returning({ id: tables.worldEvent.id });
  if (damage.length > 0) await db.insert(tables.worldEventDamage).values(damage.map((d) => ({ eventId: ev.id, playerId: d.playerId, hp: d.hp, loot: {}, attacks: 1 })));
}

/** Spielerhandel A gibt Ware, B zahlt Taler (Gebühr trägt der Empfänger der Taler, also A). */
async function playerTrade(seller: number, buyer: number, atMs: number, fee: number) {
  const [o] = await db.insert(tables.playerOffer).values({
    sellerId: seller, give: "stahl", giveQty: 100, want: "credits", wantQty: 20_000, visibility: "public", status: "accepted", buyerId: buyer,
    closedAt: new Date(atMs), createdAt: new Date(atMs - HOUR),
  }).returning({ id: tables.playerOffer.id });
  const tradeId = `po-${o.id}:accept`;
  await db.insert(tables.tradeLedger).values([
    { tradeId, tMs: atMs, account: `escrow:po-${o.id}`, asset: "stahl", amount: "-100" },
    { tradeId, tMs: atMs, account: `delivery:x-${o.id}`, asset: "stahl", amount: "100" },
    { tradeId, tMs: atMs, account: `player:${buyer}`, asset: "credits", amount: "-20000" },
    { tradeId, tMs: atMs, account: "fees", asset: "credits", amount: String(fee) },
    { tradeId, tMs: atMs, account: `player:${seller}`, asset: "credits", amount: String(20_000 - fee) },
  ]);
}

/** Spielervertrag, abgewickelt mit Gebühr (Cent) im Konto fees. */
async function playerContract(seller: number, buyer: number, atMs: number, feeTaler: number, counts: boolean) {
  const [c] = await db.insert(tables.marketContract).values({
    kind: "spieler", status: "erfuellt", sellerId: seller, buyerId: buyer, proposerId: seller, resource: "stahl", qty: 100, buyerUnit: 1, sellerUnit: 1,
    course: 1, delivery: "abstrakt", dueAt: new Date(atMs), settleAt: new Date(atMs), closedAt: new Date(atMs), counts, createdAt: new Date(atMs - HOUR),
  }).returning({ id: tables.marketContract.id });
  const tradeId = `mc-${c.id}:settle`;
  await db.insert(tables.tradeLedger).values([
    { tradeId, tMs: atMs, account: `player:${buyer}`, asset: "credits", amount: "-10000" },
    { tradeId, tMs: atMs, account: `player:${seller}`, asset: "credits", amount: String(10_000 - feeTaler) },
    { tradeId, tMs: atMs, account: "fees", asset: "credits", amount: String(feeTaler) },
  ]);
}

let seasonId = 0;
let A: Awaited<ReturnType<typeof human>>;
let B: Awaited<ReturnType<typeof human>>;
let C: Awaited<ReturnType<typeof human>>;
let D: Awaited<ReturnType<typeof human>>;
let E: Awaited<ReturnType<typeof human>>;
let F: Awaited<ReturnType<typeof human>>;

before(async () => {
  if (!url) throw new Error("TEST_DATABASE_URL fehlt");
  await db.execute(sql`drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;`);
  await migrateDb(db);
  await seed(db, "TEST:100");
  const start = Date.now() - 12 * DAY; // Woche 2 der Saison läuft seit 5 Tagen
  const [s] = await db.update(tables.season).set({ startsAt: new Date(start), endsAt: new Date(start + 42 * DAY) }).where(eq(tables.season.status, "running")).returning();
  seasonId = s.id;
  A = await human("RufZA");
  B = await human("RufZB");
  C = await human("RufZC");
  D = await human("RufZD");
  E = await human("RufZE");
  F = await human("RufZF");
});

after(async () => {
  await client.end();
});

const reasons = async (id: number, at: number) => {
  clearRufCache();
  return (await rufOf(db, id, at))!.history.map((h) => h.reason).filter((r) => r !== "zerfall");
};

test("Ruf: Weltereignis +4 bei Sieg oder ≥ 5 % Schaden, höchstens +8 je Woche", async () => {
  const now = Date.now();
  await worldEvent(now - 3 * HOUR, [{ playerId: A.playerId, hp: 100 }, { playerId: B.playerId, hp: 20 }, { playerId: C.playerId, hp: 10 }], C.playerId);
  await worldEvent(now - 2 * HOUR, [{ playerId: A.playerId, hp: 60 }]);
  await worldEvent(now - HOUR, [{ playerId: A.playerId, hp: 500 }]);
  assert.deepEqual(await reasons(A.playerId, now), ["weltereignis", "weltereignis"], "Deckel +8 je Woche");
  assert.deepEqual(await reasons(B.playerId, now), [], "2 % Schaden ohne Sieg zählt nicht");
  assert.deepEqual(await reasons(C.playerId, now), ["weltereignis"], "Sieger zählt auch mit wenig Schaden");
  const a = (await rufOf(db, A.playerId, now))!;
  assert.ok(a.value > 7.6 && a.value <= 8, `A: ${a.value}`);
});

test("Ruf: Minen gegen Kapitäne ohne Krieg −3 (einmal je Tag), Sammelangriff auf ein Schwachziel −8", async () => {
  const now = Date.now();
  // D legt Minen: B fährt mit einem Verband hindurch (zweimal am selben Tag), ein Konvoi von A ebenfalls.
  await report({ kind: "minen", attacker: B.playerId, defender: D.playerId, atMs: now - 4 * HOUR, report: { mines: { action: "durchfahrt", hits: [{ ownerId: D.playerId, owner: "RufZD" }] } } });
  await report({ kind: "minen", attacker: B.playerId, defender: D.playerId, atMs: now - 3 * HOUR, report: { mines: { action: "durchfahrt", hits: [{ ownerId: D.playerId, owner: "RufZD" }] } } });
  await report({ kind: "minen", attacker: null, defender: A.playerId, atMs: now - 2 * HOUR, report: { mines: { action: "konvoi", hits: [{ ownerId: E.playerId, owner: "RufZE" }] } } });
  // Eigenes Minenlegen und alte Berichte ohne ownerId zählen nicht.
  await report({ kind: "minen", attacker: D.playerId, defender: null, atMs: now - 2 * HOUR, report: { mines: { action: "legen" } } });
  await report({ kind: "minen", attacker: B.playerId, defender: F.playerId, atMs: now - 2 * HOUR, report: { mines: { action: "durchfahrt", hits: [{ owner: "RufZF" }] } } });
  const d = await reasons(D.playerId, now);
  assert.deepEqual(d, ["minen"], "einmal je Tag");
  clearRufCache();
  assert.equal((await rufOf(db, D.playerId, now))!.history.find((h) => h.reason === "minen")!.delta, -3);
  assert.deepEqual(await reasons(E.playerId, now), ["minen"], "Konvoi im Minenfeld");
  assert.deepEqual(await reasons(F.playerId, now), []);

  // Sammelangriff von A und F auf B: für F war B ein Schwachziel (weakBy), für A nicht.
  await report({ kind: "sammelangriff", attacker: A.playerId, defender: B.playerId, atMs: now - HOUR, report: { weakBy: [F.playerId], allianceRaid: { participants: [] } } });
  assert.deepEqual(await reasons(F.playerId, now), ["schwachziel"]);
  assert.ok(!(await reasons(A.playerId, now)).includes("schwachziel"));
});

test("Ruf: Handel unter Menschen zählt ohne Absprache-Verbindung; verbundene Spielerverträge zählen gar nicht", async () => {
  const now = Date.now();
  // Erster Spielerhandel C → D: keine Verbindung davor, C erhält die Taler und zahlt 2 000 Gebühr (+2).
  await playerTrade(C.playerId, D.playerId, now - 30 * 60_000, 2000);
  // Zweiter Handel derselben beiden: jetzt verbunden (Handel in den letzten Tagen) – zählt nicht.
  await playerTrade(C.playerId, D.playerId, now - 20 * 60_000, 2000);
  const c = await reasons(C.playerId, now);
  assert.equal(c.filter((r) => r === "handel").length, 1, JSON.stringify(c));
  assert.ok(!(await reasons(D.playerId, now)).includes("handel"), "der Zahlende zahlt keine Gebühr");

  // Spielervertrag E ↔ F: zählt (2 000 Taler Gebühr, je zur Hälfte); ein verbundener Vertrag mit Strafe zählt gar nicht.
  await playerContract(E.playerId, F.playerId, now - 10 * 60_000, 2000, true);
  await playerContract(A.playerId, B.playerId, now - 10 * 60_000, 3000, false);
  await db.update(tables.marketContract).set({ sellerPenaltyCents: 50_000 }).where(eq(tables.marketContract.counts, false));
  assert.ok((await reasons(E.playerId, now)).includes("handel"));
  assert.ok((await reasons(F.playerId, now)).includes("handel"));
  const a = await reasons(A.playerId, now);
  assert.ok(!a.includes("handel") && !a.includes("strafe"), JSON.stringify(a));
  assert.ok(!(await reasons(B.playerId, now)).includes("handel"));
});

test("Ruf-Abfrage zwischengespeichert: gleicher Stand bis zur Buchung oder RUF_CACHE_MS, dann neu", async () => {
  const now = Date.now();
  clearRufCache();
  const first = (await rufOf(db, B.playerId, now))!;
  await worldEvent(now - 30 * 60_000, [{ playerId: B.playerId, hp: 900 }], B.playerId);
  const cached = (await rufOf(db, B.playerId, now + 1000))!;
  assert.equal(cached.history.length, first.history.length, "aus dem Zwischenspeicher");
  assert.equal(cached, first);
  const later = (await rufOf(db, B.playerId, now + RUF_CACHE_MS + 1000))!;
  assert.ok(later.history.some((h) => h.reason === "weltereignis"), "abgefragter Zeitpunkt weiter weg: neu gerechnet");
  await worldEvent(now - 20 * 60_000, [{ playerId: B.playerId, hp: 900 }], B.playerId);
  assert.equal((await rufOf(db, B.playerId, now + RUF_CACHE_MS + 2000))!.history.filter((h) => h.reason === "weltereignis").length, 1);
  forgetRuf([B.playerId]);
  assert.equal((await rufOf(db, B.playerId, now + RUF_CACHE_MS + 2000))!.history.filter((h) => h.reason === "weltereignis").length, 2, "Buchung verwirft");
});
