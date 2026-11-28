// Prüfbericht Wirtschaft (2026-11), reine Server-Regeln ohne Datenbank: Kartell-Verlust in Stunden Produktion unabhängig
// von der Tageszeit (W-10), Spielzeitzone für whenText auch bei POSIX-TZ (W-11), Morgenbericht in der Zeitzone des
// Spielers (W-14).
import { test } from "node:test";
import assert from "node:assert/strict";
import { createBase, type BattleReport } from "@tidefront/game-core";
import { balance } from "../src/index.ts"; // zuerst der ganze Server (Reihenfolge der Module wie im Betrieb)
import { cartelLossHours } from "../src/cartel-loss.ts";
import { whenText } from "../src/politik-run.ts";
import { pickTide } from "../src/politik-tide.ts";

test("W-10: „Verlust in h Produktion“ hängt nicht von der Tageszeit des Überfalls ab", () => {
  const day = Date.UTC(2026, 5, 20, 0);
  const b = createBase(balance, day, { lat: 50, lon: 10 });
  Object.assign(b.buildings, { solarfeld: 4, windpark: 2, stahlwerk: 6, raffinerie: 4, chipfabrik: 3, versorgungshof: 4, lagerkomplex: 2, kommandozentrale: 6 });
  const report = { loot: { stahl: 5000, treibstoff: 0, elektronik: 0, proviant: 0 }, defender: { losses: {}, returned: {} } } as unknown as BattleReport;
  const noon = cartelLossHours(b, report, undefined, day + 12 * 3_600_000)!;
  const night = cartelLossHours(b, report, undefined, day + 25 * 3_600_000)!;
  assert.ok(noon > 0 && night > 0);
  assert.ok(Math.abs(noon - night) / noon < 0.1, `12 Uhr ${noon} h, 1 Uhr ${night} h`);
});

test("W-11: whenText wirft nicht bei TZ in POSIX-Form (Spielzeitzone statt rohem TZ)", () => {
  const old = process.env.TZ;
  try {
    process.env.TZ = ":/etc/localtime";
    assert.doesNotThrow(() => whenText(Date.UTC(2026, 10, 28, 13, 5)));
    assert.match(whenText(Date.UTC(2026, 10, 28, 13, 5)), /14:05/); // Europe/Berlin
  } finally {
    if (old === undefined) delete process.env.TZ; else process.env.TZ = old;
  }
});

test("W-14: Weltpolitik im Morgenbericht in der Zeitzone des Spielers", () => {
  const at = Date.UTC(2026, 10, 28, 13, 5);
  assert.match(whenText(at, "America/New_York"), /08:05/);
  const w = { id: 1, slot: "gezeit", source: "plan", effect: "rohstoffboom", good: "stahl", startMs: at - 3_600_000, endMs: at + 3_600_000 };
  const line = pickTide([w] as never, at, undefined, "America/New_York");
  assert.ok(line && line.text.includes("09:05"), JSON.stringify(line));
});
