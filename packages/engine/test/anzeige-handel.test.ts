// Prüfbericht Handel (2026-11), Server-Teil gegen ein echtes PostgreSQL (TEST_DATABASE_URL, wird geleert): Grenzen des
// Anbieters bei der Annahme (H-3), eigener Code für offene Restzahlungen (H-6), Kontingent mit den Talern der KI (H-7).
import { after, before, test } from "node:test";
import assert from "node:assert/strict";
import { eq, sql } from "drizzle-orm";
import { createDb, migrateDb, tables } from "@tidefront/db";
import { isCoast, nestSites, COLS, ROWS, isTradePortHex } from "@tidefront/world";
import { settle, storageCapacity, type BaseState } from "@tidefront/game-core";
import {
  acceptPlayerContract, addBot, balance, chooseBase, contractBandView, GameError, kiContractQuote, proposePlayerContract, register, seed, type Engine,
} from "../src/index.ts";
import { dailyLimitOf } from "../src/contracts-core.ts";
import { kiOffersView } from "../src/contracts-ki.ts";

const url = process.env.TEST_DATABASE_URL;
const DAY = 86_400_000;
const { db, client } = createDb(url ?? "postgres://invalid", 10);
const engine: Engine = { db, notify: () => {}, log: () => {} };
let keyN = 0;
const key = () => `ah${++keyN}-${Date.now()}`;
let fieldN = 0;

function freeCoast(skip: number): { col: number; row: number } {
  const nests = new Set(nestSites().map((n) => `${n.col},${n.row}`));
  let k = 0;
  for (let row = 12; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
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
async function setCredits(playerId: number, credits: number) {
  await db.execute(sql`update player set trader = jsonb_set(trader, '{credits}', ${String(credits)}::jsonb) where id = ${playerId}`);
}
async function human(name: string, res: Record<string, number> = {}, lager = 10) {
  const p = await register(db, { inviteCode: "TEST", name, password: "geheim123" });
  const f = freeCoast(5 * fieldN++);
  const r = await chooseBase(engine, p.playerId, key(), { ...f, name: `Hafen ${name}`, nightShieldStartHour: null, tzOffsetMinutes: 0 });
  assert.equal(r.ok, true, JSON.stringify(r));
  const baseId = (r as { baseId: number }).baseId;
  await patchBase(baseId, (s) => {
    s.protection.createdAtMs = Date.now() - 30 * DAY;
    s.buildings.hafenkommandantur = 5; s.buildings.kommandozentrale = 5; s.buildings.lagerkomplex = lager;
    for (const [k, v] of Object.entries(res)) s.resources[k] = v;
  });
  await setCredits(p.playerId, 20_000);
  return { playerId: p.playerId, baseId };
}
async function code(p: Promise<unknown>): Promise<string> {
  try {
    const r = (await p) as { ok: boolean; code?: string };
    return r.ok ? "ok" : r.code ?? "?";
  } catch (err) {
    return err instanceof GameError ? err.code : String(err);
  }
}

before(async () => {
  if (!url) throw new Error("TEST_DATABASE_URL fehlt");
  await db.execute(sql`drop schema if exists public cascade; drop schema if exists drizzle cascade; create schema public;`);
  await migrateDb(db);
  await seed(db, "TEST:100");
});
after(async () => { await client.end(); });

test("H-3: Zwei Angebote, je einzeln in der Vertragsgrenze – das zweite scheitert bei der Annahme an der Grenze des Anbieters", async () => {
  const s = await human("AnbieterA", { stahl: 50_000 }, 2);
  const k1 = await human("NehmerA1");
  await setCredits(s.playerId, 3000);
  const limit = balance.market.contracts!.limitShare * (await dailyLimitOf(db, s.playerId, Date.now())); // wirksames Tageslimit (Gezeit)
  const qty = Math.max(balance.market.contracts!.minQty, Math.floor((limit * 0.6) / 100) * 100);
  assert.ok(qty <= limit && 2 * qty > limit, `Grenze ${limit}, Menge ${qty}`);
  const band = await contractBandView(engine, "stahl", 2);
  const ids: number[] = [];
  for (let i = 0; i < 2; i++) {
    const p = await proposePlayerContract(engine, s.playerId, key(), { side: "sell", resource: "stahl", qty, days: 2, price: band.course });
    assert.equal(p.ok, true, JSON.stringify(p));
    ids.push((p as { contractId: number }).contractId);
  }
  assert.equal(await code(acceptPlayerContract(engine, k1.playerId, key(), ids[0])), "ok");
  // Derselbe Käufer: gleiche Fahrzeit, also gleiche Abrechnung – beide Lieferungen im selben 24-h-Fenster des Anbieters.
  assert.equal(await code(acceptPlayerContract(engine, k1.playerId, key(), ids[1])), "offer_over_limit");
});

test("H-6: Offene Restzahlungen über der Kasse – eigener Code statt „Kasse übervoll“", async () => {
  const k = await human("KaeuferH6");
  await db.insert(tables.marketContract).values({
    kind: "spieler", status: "offen", proposerId: k.playerId, buyerId: k.playerId, sellerId: null, resource: "stahl", qty: 30_000,
    buyerUnit: 1, sellerUnit: 0.96, course: 1, delivery: "konvoi", dueAt: new Date(Date.now() + DAY), settleAt: new Date(Date.now() + DAY),
    signedAt: new Date(), buyerDepositCents: 0,
  });
  const band = await contractBandView(engine, "stahl", 2);
  assert.equal(await code(proposePlayerContract(engine, k.playerId, key(), { side: "buy", resource: "stahl", qty: 500, days: 2, price: band.course })), "contract_credit");
});

test("H-7: Vorschau „Du lieferst“ zählt die Taler der KI – ohne Taler kein „passt“", async () => {
  const c = await human("LieferantH7", { stahl: 20_000 });
  const r = await addBot(engine, "festung");
  assert.equal(r.ok, true, JSON.stringify(r));
  const kiId = (r as { playerId: number }).playerId;
  const [kb] = await db.select().from(tables.base).where(eq(tables.base.playerId, kiId));
  await patchBase(kb.id, (s) => {
    s.buildings.lagerkomplex = 10; s.buildings.hafenkommandantur = 3;
    const capKi = storageCapacity(settle(s, Date.now(), balance), balance);
    s.resources.stahl = Math.floor(capKi * 0.2);
  });
  await setCredits(kiId, 500_000);
  const rich = await kiContractQuote(engine, c.playerId, { kiId, side: "sell", resource: "stahl", qty: 1000, days: 2 });
  assert.equal(rich.fits, true, JSON.stringify(rich));
  await setCredits(kiId, 100); // 100 Taler: weit unter dem vollen Kaufpreis
  const poor = await kiContractQuote(engine, c.playerId, { kiId, side: "sell", resource: "stahl", qty: 1000, days: 2 });
  assert.equal(poor.fits, false, JSON.stringify(poor));
  assert.ok(poor.quota < 1000);
  assert.equal(poor.fundsLimited, true, "Vorschau nennt die Taler als Grund");
  // Angebotsliste rechnet dieselbe Grenze: ohne Taler kein freies „Du lieferst Stahl“ (Knopf aus statt „bis 0“ im Formular).
  const offer = (await kiOffersView(db, c.playerId, Date.now())).find((k) => k.id === kiId)!.offers.find((o) => o.side === "sell" && o.resource === "stahl")!;
  assert.equal(offer.quota, 0, JSON.stringify(offer));
});
