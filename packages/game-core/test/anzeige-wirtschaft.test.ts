// Prüfberichte „Wirtschaft, Bau, Zeit“ und „Handel“ (2026-11): je behobenem Fund ein Test, der den Widerspruch zwischen
// Anzeige und Server belegt (vorher rot, nachher grün). Server-Teile in packages/engine/test/anzeige-*.test.ts.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  baseMinFlow, createBase, electrolysisAdvice, market, nightShieldSuspendedFor, powerForecast, researchEta, researchSeconds,
  settle, startResearch, startTraining, storageCapacity, storageFullTimes, trainingEta, trainingSecondsPerUnit, productionRates,
  transferCable, type BaseState,
} from "../src/index.ts";
import { cancelAlsoRemoves } from "../../../apps/web/src/lib/build-cancel.ts";
import { fillTimes } from "../../../apps/web/src/lib/lage-times.ts";
import { consumptionRows } from "../../../apps/web/src/lib/resource-rows.ts";
import { poweredDurationText } from "../../../apps/web/src/lib/plan-texts.ts";
import { errorText } from "../../../apps/web/src/lib/names.ts";
import { loadBalance } from "./helpers.ts";

const balance = loadBalance();
const H = 3_600_000;

test("W-1: Elektrolyse-Rat bei vollem Treibstofflager – kein Gewinn, wie der Server (auch für die KI)", () => {
  const now = Date.UTC(2026, 6, 1, 0);
  const mk = (full: boolean, level: number): BaseState => {
    const b = createBase(balance, now, { lat: 45, lon: 10 });
    Object.assign(b.buildings, { solarfeld: 3, windpark: 2, elektrolyse: level, stahlwerk: 2, lagerkomplex: 0 });
    for (const r of balance.resources) b.resources[r] = 100;
    b.resources.treibstoff = full ? storageCapacity(b, balance) : 0;
    return b;
  };
  const full = mk(true, 1);
  const adv = electrolysisAdvice(powerForecast(full, now, 24, balance), 1, balance)!;
  const f1 = settle(full, now + 24 * H, balance).resources.treibstoff ?? 0;
  const f2 = settle(mk(true, 2), now + 24 * H, balance).resources.treibstoff ?? 0;
  assert.ok(Math.abs(f2 - f1) < 1, `Server: Stufe 2 bringt ${f2 - f1}`);
  assert.ok(adv.extraFuelPerDay < 1, `Rat: +${adv.extraFuelPerDay} je Tag`);
  assert.equal(adv.worth, false);
  assert.equal(adv.storageFull, true);
  // Gegenprobe leeres Lager: der Rat sieht einen Gewinn.
  const empty = electrolysisAdvice(powerForecast(mk(false, 1), now, 24, balance), 1, balance)!;
  assert.ok(empty.extraFuelPerDay > 10 && empty.storageFull === false, JSON.stringify(empty));
});

/** Knappes Netz: Kraftwerk 1, Stahlwerk 6, Forschungsamt 3, Kaserne 2 (Prüfbericht strom-dauer). */
function tightGrid(): { base: BaseState; now: number } {
  const now = Date.UTC(2026, 10, 28, 12);
  const base = createBase(balance, now, { lat: 54, lon: 10 });
  Object.assign(base.buildings, { kraftwerk: 1, stahlwerk: 6, forschungsamt: 3, kaserne: 2, kommandozentrale: 5 });
  for (const r of balance.resources) base.resources[r] = 50_000;
  return { base, now };
}

test("W-2: Forschungsdauer mit Strommangel wie der Server (Nenndauer allein ist zu kurz)", () => {
  const { base, now } = tightGrid();
  const tech = Object.keys(balance.research!.techs).find((t) => !balance.research!.techs[t].requires)!;
  const shown = researchSeconds(tech, 0, 3, balance);
  const server = startResearch(base, tech, now, balance);
  assert.ok(server.ok);
  const eta = researchEta(base, tech, now, balance)!;
  assert.ok(Math.abs(eta.seconds - (server.order.finishesAt - now) / 1000) < 1);
  assert.ok(Math.abs(eta.nominal - shown) < 1);
  assert.ok(eta.seconds > shown * 1.5, `Server ${eta.seconds} s, Nenndauer ${shown} s`);
  assert.ok(poweredDurationText(eta.nominal, eta.seconds).includes("Strommangel"));
});

test("W-4: Ausbildungsdauer mit Strommangel wie der Server", () => {
  const { base, now } = tightGrid();
  const unit = Object.keys(balance.units).find((id) => balance.units[id].builtIn === "kaserne")!;
  const shown = trainingSecondsPerUnit(unit, 2, balance) * 50;
  const server = startTraining(base, unit, 50, now, balance);
  assert.ok(server.ok);
  const eta = trainingEta(base, unit, 50, now, balance)!;
  assert.ok(Math.abs(eta.seconds - (server.order.finishesAt - now) / 1000) < 1);
  assert.ok(Math.abs(eta.nominal - shown) < 1);
  assert.ok(eta.seconds > shown * 1.5, `Server ${eta.seconds} s, Nenndauer ${shown} s`);
});

test("W-3: Nachtschild durch eigenen Angriff aufgehoben – das Fenster schützt nicht", () => {
  assert.equal(nightShieldSuspendedFor({ nightShieldSuspendedUntilMs: 2000 }, { endMs: 2000 }), true);
  assert.equal(nightShieldSuspendedFor({ nightShieldSuspendedUntilMs: 1000 }, { endMs: 2000 }), false);
});

test("W-5: „Lager voll“ mit der echten Fortschreibung statt der Rate dieses Augenblicks", () => {
  const now = Date.UTC(2026, 5, 20, 20); // abends: Solarfeld als einzige Quelle liefert nichts
  const b = createBase(balance, now, { lat: 50, lon: 10 });
  Object.assign(b.buildings, { solarfeld: 4, stahlwerk: 6, raffinerie: 4, lagerkomplex: 2, kommandozentrale: 6 });
  const cap = storageCapacity(b, balance);
  for (const r of balance.resources) b.resources[r] = cap * 0.5;
  const momentary = (cap - b.resources.stahl!) / productionRates(b, balance, undefined, now).perHour.stahl! * H;
  const at = storageFullTimes(b, now, now + 72 * H, balance).stahl;
  assert.ok(at !== undefined, "voll im Fenster");
  // Der Server-Stand: kurz vorher nicht voll, kurz danach voll.
  assert.ok((settle(b, at - 15 * 60_000, balance).resources.stahl ?? 0) < cap - 1e-6);
  assert.ok((settle(b, at + 15 * 60_000, balance).resources.stahl ?? 0) >= cap - 1e-6);
  assert.ok(Math.abs(momentary - (at - now)) > 24 * H, `Momentanrate ${momentary / H} h, echt ${(at - now) / H} h`);
});

test("W-6: Abbruch der Kommandozentrale streicht auch Aufträge über ihrem Deckel – die Rückfrage nennt sie", () => {
  const rules = { maxLevel: balance.building.maxLevel, levelCapAboveCommand: balance.building.levelCapAboveCommand };
  const queue = [{ buildingId: "kommandozentrale", targetLevel: 6 }, { buildingId: "stahlwerk", targetLevel: 9 }];
  assert.deepEqual(cancelAlsoRemoves(queue, 0, { kommandozentrale: 5, stahlwerk: 8 }, rules), [{ buildingId: "stahlwerk", targetLevel: 9 }]);
  assert.deepEqual(cancelAlsoRemoves(queue, 1, { kommandozentrale: 5, stahlwerk: 8 }, rules), []);
});

test("W-7: Zeitpunkte in Lage-Zeilen setzt die Oberfläche ein (eine Zeitzone je Zeile)", () => {
  const fmt = (ms: number) => `T${ms}`;
  assert.equal(fillTimes("Erkannt {t0} · Ankunft {t1}", [5, 9], fmt), "Erkannt T5 · Ankunft T9");
  assert.equal(fillTimes("ohne Zeit", undefined, fmt), "ohne Zeit");
  assert.equal(fillTimes("Gilt bis {t0}", undefined, fmt), "Gilt bis ?");
});

test("W-8: Mindestzufluss der Aufholhilfe einmal je Spieler, auf die Häfen verteilt", () => {
  const min = 100;
  const shares = [300, 100, 0].map((p) => baseMinFlow(min, p, 400, 3));
  assert.ok(Math.abs(shares.reduce((a, x) => a + x, 0) - min) < 1e-9, `Summe ${shares}`);
  assert.equal(baseMinFlow(min, 0, 0, 4), 25);
  assert.equal(baseMinFlow(0, 10, 10, 1), 0);
});

test("W-13: Ressourcenblatt trennt Kraftwerk-Treibstoff und Kolonie-Unterhalt", () => {
  const colony = consumptionRows("treibstoff", -62.5, { fuelPerHour: 0, colonyUpkeep: 62.5 });
  assert.deepEqual(colony, [{ label: "Unterhalt der Kolonie", perHour: -62.5 }]);
  const home = consumptionRows("treibstoff", -30, { fuelPerHour: 30, colonyUpkeep: 0 });
  assert.deepEqual(home, [{ label: "Kraftwerk verbrennt", perHour: -30 }]);
  assert.deepEqual(consumptionRows("proviant", -12, { fuelPerHour: 0, colonyUpkeep: 0 }), [{ label: "Truppen essen (Unterhalt)", perHour: -12 }]);
});

test("W-15: Versorgungsmangel sperrt nur Einheiten – der Text sagt es", () => {
  assert.match(errorText("supply_shortage"), /Anlagen gehen weiter/);
});

test("W-17: Verfallener Kabelstrom zählt nicht für „Grünster Hafen“", () => {
  const now = Date.UTC(2026, 6, 1, 0);
  const out = createBase(balance, now, { lat: 45, lon: 10 });
  const inn = createBase(balance, now, { lat: 46, lon: 11 });
  out.cable = { role: "out", partnerBaseId: 2, sent: 100 } as never;
  out.powerLog = { hours: [], greenUsed: 500, fuelMade: 0, sent: 100, drawn: 0, wasted: 0 } as never;
  inn.cable = { role: "in", partnerBaseId: 1, buffer: 0 } as never;
  const r = transferCable(out, inn, 200, 0, 0, now, balance);
  assert.ok(r.lost > 0, `verloren ${r.lost}`);
  assert.ok(Math.abs((r.out.powerLog!.greenUsed ?? 0) - (500 - r.lost)) < 1e-9);
});

test("H-5: Ansehen „Misstraut“ (negativer Bonus) verteuert den KI-Vertrag", () => {
  const cfg = market.contractsOf(balance as never)!;
  const base = market.contractSurcharge(cfg, 2 * 24 * H, 1000, 120_000, 0);
  const distrust = market.contractSurcharge(cfg, 2 * 24 * H, 1000, 120_000, -0.02);
  assert.ok(Math.abs(distrust - (base + 0.02)) < 1e-12, `${base} → ${distrust}`);
});

test("H-7: Kontingent „Du lieferst“ endet bei den Talern der KI", () => {
  assert.equal(market.quotaWithFunds(5000, 100_000, 2.5, 100), 400); // 1 000 T / 2,50 T = 400
  assert.equal(market.quotaWithFunds(300, 100_000, 2.5, 100), 300);
  assert.equal(market.quotaWithFunds(5000, 0, 2.5, 100), 0);
});
