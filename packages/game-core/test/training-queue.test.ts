// Ausbildungsschlange (Balance v1.41): bis zu building.trainingQueueSlots Aufträge je Gebäude, nacheinander.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  cancelTraining,
  completeTraining,
  deliverTraining,
  nextTrainingDelivery,
  startTraining,
  trainingCost,
  trainingQueueSlots,
} from "../src/index.ts";
import { T0, loadBalance, makeBase } from "./helpers.ts";

const balance = loadBalance();
const rich = { stahl: 1e7, treibstoff: 1e7, elektronik: 1e7, proviant: 1e7 };
// Werft Stufe 3 (U-Boote), Kraftwerk für volle Stromversorgung: Dauer = Nenndauer.
const yard = () => makeBase(balance, { resources: rich, buildings: { werft: 3, kraftwerk: 3 } });

test("Mix in der Werft: 2 Zerstörer, dann 1 U-Boot – nacheinander, Kosten beim Einreihen", () => {
  assert.equal(trainingQueueSlots(balance), 3);
  const a = startTraining(yard(), "zerstoerer", 2, T0, balance);
  assert.ok(a.ok);
  const b = startTraining(a.base, "uboot", 1, T0, balance);
  assert.ok(b.ok);
  assert.equal(b.order.startedAt, a.order.finishesAt, "U-Boot beginnt, wenn die Zerstörer fertig sind");
  assert.ok(b.order.finishesAt > b.order.startedAt);
  const paid = { ...trainingCost("zerstoerer", 2, balance) };
  for (const [r, v] of Object.entries(trainingCost("uboot", 1, balance))) paid[r] += v;
  for (const r of balance.resources) assert.equal(b.base.resources[r], rich[r as keyof typeof rich] - paid[r], r);
  // Vor dem Start des U-Boots: nur Zerstörer geliefert, das U-Boot wartet.
  const mid = completeTraining(b.base, a.order.finishesAt, balance);
  assert.ok(mid.ok);
  assert.equal(mid.base.units.zerstoerer, 2);
  assert.equal(mid.base.units.uboot ?? 0, 0);
  assert.equal(mid.base.trainingQueue.length, 1);
  assert.equal(nextTrainingDelivery(mid.base), b.order.finishesAt);
  const end = deliverTraining(b.base, b.order.finishesAt, balance);
  assert.equal(end.base.units.uboot, 1);
  assert.equal(end.base.trainingQueue.length, 0);
});

test("Schlange voll: höchstens trainingQueueSlots Aufträge je Gebäude, andere Gebäude unberührt", () => {
  let s = makeBase(balance, { resources: rich, buildings: { werft: 1, kaserne: 1, kraftwerk: 3 } });
  for (let i = 0; i < 3; i++) {
    const r = startTraining(s, "korvette", 1, T0, balance);
    assert.ok(r.ok);
    s = r.base;
  }
  assert.deepEqual(startTraining(s, "korvette", 1, T0, balance), { ok: false, code: "queue_busy" });
  assert.ok(startTraining(s, "schuetzen", 1, T0, balance).ok);
  // Ist der erste fertig, ist wieder Platz; der neue schließt an den letzten an.
  const later = startTraining(s, "korvette", 1, s.trainingQueue[0].finishesAt, balance);
  assert.ok(later.ok);
  assert.equal(later.order.startedAt, s.trainingQueue[2].finishesAt);
});

test("Wartenden Auftrag streichen: volle Erstattung, die dahinter rücken nach", () => {
  let s = yard();
  const orders = [];
  for (const [id, n] of [["korvette", 2], ["zerstoerer", 1], ["korvette", 1]] as const) {
    const r = startTraining(s, id, n, T0, balance);
    assert.ok(r.ok);
    s = r.base;
    orders.push(r.order);
  }
  const now = T0 + 1000;
  const c = cancelTraining(s, "werft", now, balance, undefined, orders[1].startedAt);
  assert.ok(c.ok);
  assert.deepEqual(c.refund, trainingCost("zerstoerer", 1, balance));
  assert.equal(c.base.trainingQueue.length, 2);
  const [first, third] = c.base.trainingQueue;
  assert.equal(first.startedAt, orders[0].startedAt, "laufender Auftrag unverändert");
  assert.equal(third.startedAt, first.finishesAt, "letzter rückt an den ersten heran");
  assert.equal(third.finishesAt - third.startedAt, orders[2].finishesAt - orders[2].startedAt, "Dauer bleibt");
});

test("Laufenden Auftrag abbrechen: anteilige Erstattung, der nächste beginnt sofort", () => {
  let s = yard();
  const a = startTraining(s, "korvette", 1, T0, balance);
  assert.ok(a.ok);
  const b = startTraining(a.base, "zerstoerer", 1, T0, balance);
  assert.ok(b.ok);
  s = b.base;
  const half = T0 + (a.order.finishesAt - T0) / 2;
  const c = cancelTraining(s, "werft", half, balance); // ohne Angabe: der laufende
  assert.ok(c.ok);
  assert.equal(c.refund.stahl, Math.floor(trainingCost("korvette", 1, balance).stahl * 0.5));
  assert.equal(c.base.trainingQueue.length, 1);
  const next = c.base.trainingQueue[0];
  assert.equal(next.id, "zerstoerer");
  assert.equal(next.startedAt, half);
  assert.equal(next.finishesAt - next.startedAt, b.order.finishesAt - b.order.startedAt);
  // Unbekannter Start: kein Auftrag.
  assert.deepEqual(cancelTraining(s, "werft", half, balance, undefined, 42), { ok: false, code: "no_order" });
});
