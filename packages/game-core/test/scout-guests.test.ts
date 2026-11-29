// Aufklärung meldet stationierte Verbündete (Nutzerentscheid 29.11.2026): Sicht je nach Nebel, Probekampf und Vorschlag
// rechnen sie mit, „Nicht berücksichtigt“ nennt nur noch, was wirklich fehlt; Bericht → Simulator übernimmt sie.
import { test } from "node:test";
import assert from "node:assert/strict";
import { reportSimPreset, scoutGuests, simNotConsidered, simulateBattle, withScoutGuests } from "../src/index.ts";
import type { Counts } from "../src/index.ts";
import { loadBalance } from "./helpers.ts";

const balance = loadBalance();
const wb = balance.weather!;
const guests: { owner: string; units: Counts }[] = [{ owner: "Gaffel", units: { korvette: 7, schuetzen: 43 } }, { owner: "Leer", units: { korvette: 0 } }];

test("Gäste je nach Sicht: klar genau, Nebel gerundet, dichter Nebel nur Größenklasse; leere fallen weg", () => {
  assert.deepEqual(scoutGuests(guests, balance), [{ owner: "Gaffel", units: { korvette: 7, schuetzen: 43 } }]);
  assert.deepEqual(scoutGuests(guests, balance, wb.fogScoutFrom), [{ owner: "Gaffel", units: { korvette: 5, schuetzen: 45 } }]);
  assert.deepEqual(scoutGuests(guests, balance, wb.fogScoutHeavy), [{ owner: "Gaffel", size: "gross" }]);
  assert.deepEqual(scoutGuests([{ owner: "Klein", units: { korvette: 3 } }], balance, 1), [{ owner: "Klein", size: "klein" }]);
});

test("Probekampf mit Gästen: Einheiten addiert, Hinweis nur für unbekannte oder nur grob bekannte Gäste", () => {
  const host = { units: { korvette: 1 }, defenses: {}, resources: { stahl: 1000 }, protectedPerResource: 0 };
  const att = { units: { korvette: 4, landungsschiff: 2, schuetzen: 120 }, priorAttacksInWindow: 0, weakTarget: false };
  const strong = [...guests, { owner: "Festung", units: { zerstoerer: 8, schuetzen: 150 } }];
  const w = withScoutGuests(host, scoutGuests(strong, balance));
  assert.equal(w.guests, "counted");
  assert.deepEqual(w.defender.units, { korvette: 8, schuetzen: 193, zerstoerer: 8 });
  // Mit Gästen ist der Hafen deutlich schwerer zu nehmen als ohne.
  const without = simulateBattle(att, host, balance, { runs: 50 });
  const withG = simulateBattle(att, w.defender, balance, { runs: 50 });
  assert.ok(without.ok && withG.ok);
  assert.ok(withG.stats.winRate < without.stats.winRate, `${withG.stats.winRate} < ${without.stats.winRate}`);
  // Hinweise.
  assert.deepEqual(simNotConsidered(att, w.defender, undefined, "landung", "counted"), ["Forschung und Hafenkommandant des Ziels", "Wetter am Kampfort"]);
  const p = withScoutGuests(host, scoutGuests(guests, balance, wb.fogScoutHeavy));
  assert.equal(p.guests, "partial");
  assert.deepEqual(p.defender.units, host.units, "nur Größenklasse: nicht eingerechnet");
  assert.ok(simNotConsidered(att, p.defender, undefined, "landung", "partial").includes("stationierte Verbündete, die nur als Größenklasse bekannt sind"));
  assert.equal(withScoutGuests(host, undefined).guests, "unknown");
  assert.ok(simNotConsidered(att, host, undefined).includes("dort stationierte Verbündete"), "älterer Bericht ohne Gäste-Angabe");
  assert.equal(withScoutGuests(host, []).guests, "counted", "keine Gäste gemeldet");
});

test("Bericht → Simulator: Aufklärung mit Gästen rechnet sie mit", () => {
  const data = { targetName: "Hafen T", scout: { units: { korvette: 1 }, defenses: {}, resources: { stahl: 10 }, protectedPerResource: 0, buildings: {}, guests: [{ owner: "Gaffel", units: { korvette: 2 } }] } };
  const p = reportSimPreset("aufklaerung", "attacker", data, balance);
  assert.ok(p);
  assert.equal(p!.defender.units.korvette, 3);
  const old = reportSimPreset("aufklaerung", "attacker", { ...data, scout: { ...data.scout, guests: undefined } }, balance);
  assert.ok(old!.notes.some((n) => n.includes("unbekannt")));
});
