// Lieferverträge mit fester Konvoifahrzeit (contracts.convoyHours = 4, ENTSCHEIDUNGEN-8.md): Abfahrt = Fälligkeit − 4 h,
// die Ware bleibt bis dahin beim Verkäufer, Ankunft zur Fälligkeit – auch mit einem weit entfernten KI-Spieler
// (früher: Fahrzeit nach Seeweg, Abbuchung nach einer Minute und Ankunft Tage zu spät). Echtes PostgreSQL (TEST_DATABASE_URL).
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { and, eq, sql } from "drizzle-orm";
import { createDb, migrateDb, tables } from "@tidefront/db";
import { isCoast, nestSites, COLS, ROWS, isTradePortHex } from "@tidefront/world";
import { settle, storageCapacity, type BaseState } from "@tidefront/game-core";
import {
  acceptPlayerContract, addBot, balance, chooseBase, contractBandView, kiContractQuote, processDue, proposePlayerContract, register, seed,
  signKiContract, type Engine,
} from "../src/index.ts";
import { travelMs } from "../src/player-trade.ts";

const url = process.env.TEST_DATABASE_URL;
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const { db, client } = createDb(url ?? "postgres://invalid", 10);
const engine: Engine = { db, notify: () => {}, log: () => {} };
let keyN = 0;
const key = () => `k4h${++keyN}-${Date.now()}`;

/** Küstenfeld vom Kartenanfang bzw. -ende her (für eine lange Strecke). */
function coast(fromEnd: boolean, skip: number): { col: number; row: number } {
  const nests = new Set(nestSites().map((n) => `${n.col},${n.row}`));
  let k = 0;
  for (let i = 0; i < ROWS * COLS; i++) {
    const j = fromEnd ? ROWS * COLS - 1 - i : i;
    const row = Math.floor(j / COLS), col = j % COLS;
    if (isCoast(col, row) && !isTradePortHex(col, row) && !nests.has(`${col},${row}`) && k++ === skip) return { col, row };
  }
  throw new Error("no coast");
}

async function patchBase(baseId: number, patch: (s: BaseState) => void) {
  const [b] = await db.select().from(tables.base).where(eq(tables.base.id, baseId));
  const s = b.state as BaseState;
  patch(s);
  await db.update(tables.base).set({ state: s }).where(eq(tables.base.id, baseId));
}

async function baseOf(id: number) {
  const [b] = await db.select().from(tables.base).where(eq(tables.base.id, id));
  return b;
}

async function setCredits(playerId: number, credits: number) {
  await db.execute(sql`update player set trader = jsonb_set(trader, '{credits}', ${String(credits)}::jsonb) where id = ${playerId}`);
}

async function human(name: string, at: { col: number; row: number }, res: Record<string, number>) {
  const p = await register(db, { inviteCode: "TEST", name, password: "geheim123" });
  const r = await chooseBase(engine, p.playerId, key(), { ...at, name: `Hafen ${name}`, nightShieldStartHour: null, tzOffsetMinutes: 0 });
  assert.equal(r.ok, true, JSON.stringify(r));
  const baseId = (r as { baseId: number }).baseId;
  await patchBase(baseId, (s) => {
    s.protection.createdAtMs = Date.now() - 30 * DAY;
    s.buildings.hafenkommandantur = 5; s.buildings.kommandozentrale = 5; s.buildings.lagerkomplex = 10;
    for (const [k, v] of Object.entries(res)) s.resources[k] = v;
  });
  await setCredits(p.playerId, 20_000);
  return { playerId: p.playerId, baseId };
}

async function ki(profile: string, fill: Record<string, number>) {
  const r = await addBot(engine, profile);
  assert.equal(r.ok, true, JSON.stringify(r));
  const id = (r as { playerId: number }).playerId;
  const [b] = await db.select().from(tables.base).where(eq(tables.base.playerId, id));
  await patchBase(b.id, (s) => {
    s.buildings.lagerkomplex = 10; s.buildings.hafenkommandantur = 3;
    const cap = storageCapacity(settle(s, Date.now(), balance), balance);
    for (const [k, v] of Object.entries(fill)) s.resources[k] = Math.floor(cap * v);
  });
  await setCredits(id, 500_000);
  return { playerId: id, baseId: b.id };
}

async function runUntil(ms: number) {
  await db.delete(tables.gameEvent).where(sql`${tables.gameEvent.status} = 'pending' and ${tables.gameEvent.type} not in ('contract_due', 'delivery_arrive')`);
  while ((await processDue(engine, ms, 500)) > 0);
}

async function contract(id: number) {
  const [c] = await db.select().from(tables.marketContract).where(eq(tables.marketContract.id, id));
  return c;
}

/** Ware des Spielers laut Journal der Abwicklung (Abbuchung beim Verkäufer bzw. Ankunft beim Käufer). */
async function ledger(playerId: number, id: number, r: string): Promise<number> {
  const x = await db.execute<{ s: string }>(sql`select coalesce(sum(amount), 0)::text as s from trade_ledger
    where trade_id in (${`mc-${id}:settle`}, ${`mc-${id}:arrival`}) and account = ${`player:${playerId}`} and asset = ${r}`);
  return Number(x[0].s);
}

/** Kartellwürfel des Konvois aus, damit die Ladung heil ankommt. */
async function noCartel(deliveryId: string) {
  const [cv] = await db.select().from(tables.convoy).where(eq(tables.convoy.deliveryId, deliveryId));
  assert.ok(cv, "Konvoi angelegt");
  await db.update(tables.convoy).set({ cartelAt: null }).where(eq(tables.convoy.id, cv.id));
  await db.delete(tables.gameEvent).where(and(eq(tables.gameEvent.type, "convoy_raid"), sql`${tables.gameEvent.payload}->>'convoyId' = ${String(cv.id)}`));
  return cv;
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

test("Balance: Vertragskonvois fahren fest 4 Stunden", () => {
  assert.equal(balance.market.contracts!.convoyHours, 4);
});

test("KI-Vertrag mit fernem Händler, 1 Tag: Abbuchung erst Fälligkeit − 4 h, Ankunft zur Fälligkeit (Verkauf und Kauf)", async () => {
  const albers = await ki("haendler", { stahl: 0.6, treibstoff: 0.6, elektronik: 0.6, proviant: 0.2 });
  const kiBase = await baseOf(albers.baseId);
  // Den eigenen Hafen am anderen Kartenende gründen.
  const far = kiBase.row < ROWS / 2 ? coast(true, 0) : coast(false, 0);
  const a = await human("Fern4h", far, { proviant: 5000, stahl: 1000 });
  const own = await baseOf(a.baseId);
  assert.ok(travelMs(kiBase, own) > 12 * HOUR, `Seeweg weit länger als 4 h (${Math.round(travelMs(kiBase, own) / HOUR)} h)`);

  // Verkauf an Albers: der Proviant bleibt bis zur Abfahrt im eigenen Hafen.
  const sq = await kiContractQuote(engine, a.playerId, { kiId: albers.playerId, side: "sell", resource: "proviant", qty: 1000, days: 1 });
  assert.ok(sq.ok);
  assert.equal(sq.travelMs, 4 * HOUR);
  assert.equal(sq.arrivesAtMs - sq.departsAtMs, 4 * HOUR, "Vorschau: Abfahrt = Ankunft − 4 h");
  const s = await signKiContract(engine, a.playerId, key(), { kiId: albers.playerId, side: "sell", resource: "proviant", qty: 1000, days: 1, expectedPrice: sq.avgPrice });
  assert.equal(s.ok, true, JSON.stringify(s));
  const sc = await contract((s as { contractIds: number[] }).contractIds[0]);
  assert.equal(sc.delivery, "konvoi");
  assert.equal(sc.dueAt.getTime() - sc.settleAt.getTime(), 4 * HOUR, "Abfahrt = Fälligkeit − 4 h");
  assert.ok(sc.dueAt.getTime() - sc.createdAt.getTime() > 23 * HOUR, "1-Tag-Vertrag");
  await runUntil(sc.settleAt.getTime() - 60_000);
  assert.equal((await contract(sc.id)).status, "offen", "kurz vor der Abfahrt noch offen");
  assert.equal(await ledger(a.playerId, sc.id, "proviant"), 0, "Ware noch im Hafen");
  await runUntil(sc.settleAt.getTime() + 1000);
  const sent = await contract(sc.id);
  assert.equal(sent.status, "erfuellt");
  assert.equal(await ledger(a.playerId, sc.id, "proviant"), -1000, "abgebucht bei der Abfahrt");
  const scv = await noCartel(sent.deliveryId!);
  assert.equal(scv.departAt.getTime(), sc.settleAt.getTime());
  assert.equal(scv.arriveAt.getTime(), sc.dueAt.getTime(), "Ankunft bei Albers zur Fälligkeit");

  // Kauf bei Albers: Abfahrt dort 4 h vor der Fälligkeit, Ankunft im eigenen Hafen zur Fälligkeit.
  const bq = await kiContractQuote(engine, a.playerId, { kiId: albers.playerId, side: "buy", resource: "stahl", qty: 1000, days: 1 });
  assert.ok(bq.ok);
  const b = await signKiContract(engine, a.playerId, key(), { kiId: albers.playerId, side: "buy", resource: "stahl", qty: 1000, days: 1, expectedPrice: bq.avgPrice });
  assert.equal(b.ok, true, JSON.stringify(b));
  const bc = await contract((b as { contractIds: number[] }).contractIds[0]);
  assert.equal(bc.dueAt.getTime() - bc.settleAt.getTime(), 4 * HOUR);
  await runUntil(bc.settleAt.getTime() + 1000);
  const bought = await contract(bc.id);
  assert.equal(bought.status, "erfuellt");
  const bcv = await noCartel(bought.deliveryId!);
  assert.equal(bcv.arriveAt.getTime(), bc.dueAt.getTime(), "Ankunft zur Fälligkeit, nicht Tage später");
  assert.equal(await ledger(a.playerId, bc.id, "stahl"), 0, "noch unterwegs");
  await runUntil(bc.dueAt.getTime() + 1000);
  assert.equal(await ledger(a.playerId, bc.id, "stahl"), 1000, "angekommen");
});

test("Vertrag zwischen fernen Spielern: Abfahrt 4 h vor der Fälligkeit, Ankunft zur Fälligkeit", async () => {
  const s = await human("FernVerk", coast(false, 3), { stahl: 5000 });
  const k = await human("FernKauf", coast(true, 3), {});
  assert.ok(travelMs(await baseOf(s.baseId), await baseOf(k.baseId)) > 12 * HOUR, "weit auseinander");
  const band = await contractBandView(engine, "stahl", 1);
  // Echte Gültigkeit des Angebots: bei 1 Tag Laufzeit nur 23 h (bis 1 h vor der Fälligkeit), nicht offerHours = 24.
  assert.ok(Math.abs(band.offerHours - 23) < 0.01, `Angebot gilt ${band.offerHours} h`);
  assert.equal(band.convoyHours, 4);
  assert.equal(band.dueAtMs - band.offerUntilMs, HOUR);
  assert.ok(Math.abs((await contractBandView(engine, "stahl", 3)).offerHours - 24) < 0.01, "ab 2 Tagen volle 24 h");
  const p = await proposePlayerContract(engine, s.playerId, key(), { side: "sell", resource: "stahl", qty: 1000, days: 1, price: band.course, target: "FernKauf" });
  assert.equal(p.ok, true, JSON.stringify(p));
  const id = (p as { contractId: number }).contractId;
  assert.ok(p.ok && Math.abs(p.offerUntilMs - (await contract(id)).offerUntil!.getTime()) < 1, "Gültigkeit in der Antwort");
  const acc = await acceptPlayerContract(engine, k.playerId, key(), id);
  assert.equal(acc.ok, true, JSON.stringify(acc));
  const c = await contract(id);
  assert.equal(c.dueAt.getTime() - c.settleAt.getTime(), 4 * HOUR);
  assert.ok(acc.ok && acc.departsAtMs === c.settleAt.getTime(), "Abfahrt in der Antwort");
  const [msg] = await db.select().from(tables.message).where(and(eq(tables.message.toPlayerId, s.playerId), eq(tables.message.subject, "Liefervertrag angenommen")));
  assert.ok(msg && /Abfahrt und Abrechnung .* Uhr, Ankunft zur Fälligkeit .* Uhr/.test(msg.body), msg?.body);
  await runUntil(c.settleAt.getTime() - 60_000);
  assert.equal(await ledger(s.playerId, id, "stahl"), 0, "Ware noch beim Verkäufer");
  await runUntil(c.settleAt.getTime() + 1000);
  assert.equal(await ledger(s.playerId, id, "stahl"), -1000);
  const cv = await noCartel(`mc-${id}`);
  assert.equal(cv.arriveAt.getTime(), c.dueAt.getTime());
});

test("Erinnerung und Nachfrist beziehen sich auf die Abfahrt des Konvois, nicht auf die Fälligkeit", async () => {
  const albers = await ki("haendler", { stahl: 0.6, treibstoff: 0.6, elektronik: 0.6, proviant: 0.2 });
  const a = await human("Erinner4h", coast(false, 6), { proviant: 5000 });
  const q = await kiContractQuote(engine, a.playerId, { kiId: albers.playerId, side: "sell", resource: "proviant", qty: 1000, days: 1 });
  assert.ok(q.ok);
  const r = await signKiContract(engine, a.playerId, key(), { kiId: albers.playerId, side: "sell", resource: "proviant", qty: 1000, days: 1, expectedPrice: q.avgPrice });
  assert.equal(r.ok, true, JSON.stringify(r));
  const c = await contract((r as { contractIds: number[] }).contractIds[0]);
  await patchBase(a.baseId, (st) => { st.resources.proviant = 0; st.buildings.versorgungshof = 0; });
  await runUntil(c.settleAt.getTime() - balance.market.contracts!.remindHours * HOUR + 1000);
  const mail = async (subject: string) => (await db.select().from(tables.message)
    .where(and(eq(tables.message.toPlayerId, a.playerId), eq(tables.message.subject, subject))))[0];
  const remind = await mail("Liefervertrag: Ware fehlt");
  assert.ok(remind && /verlässt deinen Hafen bei der Abfahrt des Konvois \(.* Uhr; Ankunft zur Fälligkeit .* Uhr\)/.test(remind.body), remind?.body);
  await runUntil(c.settleAt.getTime() + 1000);
  const grace = await mail("Liefervertrag: Nachfrist");
  assert.ok(grace && grace.body.startsWith("Der Konvoi für deinen Liefervertrag"), grace?.body);
});
