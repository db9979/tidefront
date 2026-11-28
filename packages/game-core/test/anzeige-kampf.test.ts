// Prüfbericht „Missionen und Kampf: Vorschau gegen Server“ (2026-11): je behobenem Fund ein Test, der den Widerspruch
// belegt (vorher rot, nachher grün). Server-Teile (Sammelangriff, Großflotte, Beute) in packages/engine/test.
import { test } from "node:test";
import assert from "node:assert/strict";
import { hexCenter, hexDistanceKm } from "@tidefront/world";
import {
  afterDefense, combatWeatherOf, finaleProbe, midRoll, planMission, reportSimPreset, stateOf, simNotConsidered,
  type Balance as CoreBalance,
} from "../src/index.ts";
import { nestProbeRate } from "../../../apps/web/src/lib/sim-nest.ts";
import { planNestRaid } from "../../../apps/web/src/lib/raid-plan.ts";
import { reachFilter } from "../../../apps/web/src/lib/plan-reach.ts";
import { pairBrakeText, previewLines, transportConvoyText } from "../../../apps/web/src/lib/plan-texts.ts";
import type { MapNestLagebild } from "../../../apps/web/src/lib/nest-intel.ts";
import type { Balance } from "../../../apps/web/src/lib/trpc.ts";
import { T0, loadBalance, makeBase } from "./helpers.ts";

const balance = loadBalance();
const web = balance as unknown as Balance;
const H = 3_600_000;

/** Nest Stufe 3 nach einer gewonnenen Abwehr fast leer; Lagebild 1 h danach (wie im Prüfbericht). */
function weakNest(): MapNestLagebild {
  const st = afterDefense(3, stateOf(midRoll(3, balance), 0), {}, T0, balance);
  return { atMs: T0 + H, roll: st.roll, garrison: st.garrison, garrisonAtMs: st.garrisonAtMs, lootAtMs: st.lootAtMs };
}

test("K-1: Probekampf/Einschätzung gegen ein Nest mit Lagebild rechnen die Besatzung zur Ankunft (Erholung 5 %/h)", () => {
  const lb = weakNest();
  const att = { units: { korvette: 4, landungsschiff: 2, schuetzen: 130 } };
  const now = T0 + H;
  const atNow = nestProbeRate(att, 3, lb, web, undefined, now)!;
  const atArrival = nestProbeRate(att, 3, lb, web, undefined, now + 6 * H)!;
  assert.ok(atNow > 0.9, `jetzt ${atNow}`);
  assert.ok(atArrival < atNow - 0.3, `Ankunft +6 h: ${atArrival} statt ${atNow}`);
});

test("K-1: „Lohnende Ziele“ rechnen mit der Ankunft am Nest (größerer Verband nötig)", () => {
  const lb = weakNest();
  const full = { korvette: 30, landungsschiff: 12, schuetzen: 900 };
  const now = T0 + H;
  const p = hexCenter(40, 30);
  const sum = (u: Record<string, number>) => Object.values(u).reduce((a, n) => a + n, 0);
  const soon = planNestRaid(full, 3, web, { lagebild: lb, nowMs: now, weather: combatWeatherOf({ wind: 0.2, clouds: 0.2 }, balance.weather!) });
  const late = planNestRaid(full, 3, web, { lagebild: lb, nowMs: now, weather: combatWeatherOf({ wind: 0.2, clouds: 0.2 }, balance.weather!), arrival: { lat: p.lat, lon: p.lon, atMs: now + 8 * H } });
  assert.ok(sum(late.units) > sum(soon.units), `${JSON.stringify(soon.units)} → ${JSON.stringify(late.units)}`);
});

test("K-5: Vorschlag nur mit Flugzeugen, die das Ziel erreichen", () => {
  const ok = reachFilter(balance.units, 550);
  assert.equal(ok("korvette"), true);
  assert.equal(ok("jagdbomber"), (balance.units.jagdbomber.rangeKm ?? 0) >= 550);
  assert.equal(ok("jagdbomber"), false, "Jagdbomber (500 km) erreicht 550 km nicht");
  assert.equal(reachFilter(balance.units, undefined)("jagdbomber"), true, "ohne Entfernung keine Sperre");
});

test("K-6: Probekampf gegen Spielerhafen nennt fehlende Forschung/Hafenkommandant und Gäste", () => {
  const harbor = { units: { korvette: 1 }, defenses: {}, resources: { stahl: 100 } };
  const notes = simNotConsidered({ units: {}, priorAttacksInWindow: 0, weakTarget: false }, harbor, combatWeatherOf({ wind: 0.2, clouds: 0.5 }, balance.weather!));
  assert.ok(notes.includes("dort stationierte Verbündete") && notes.includes("Forschung und Hafenkommandant des Ziels"));
});

test("K-7: Finale-Bericht im Simulator mit der Armada-Balance (U-Jagd der Schnellboote)", () => {
  const data = { worldEvent: { id: 1, kind: "finale" }, battle: { attacker: { before: { uboot: 4 } }, defender: { before: { schnellboot: 6 } }, winner: "attacker", loot: {} } };
  const p = reportSimPreset("weltereignis", "attacker", data, balance)!;
  assert.equal(p.finale, true);
  assert.ok(p.notes.some((n) => n.includes("Saisonfinale")));
  const plain = reportSimPreset("weltereignis", "attacker", { ...data, worldEvent: { id: 1, kind: "grossflotte" } }, balance)!;
  assert.equal(plain.finale, undefined);
});

test("K-8: Vorschau-Zeilen je Art – Verlegung nur hin, Stationierung bleibt, Gründung: Geleit zurück", () => {
  const p = { travelSeconds: 3600, fuelCost: 120, arriveAtMs: T0 + H, returnAtMs: T0 + H };
  const fmt = (ms: number) => `@${(ms - T0) / H}`;
  const v = previewLines("verlegung", p, fmt);
  assert.ok(v.fuel.includes("nur hin") && !v.times.includes("zurück"), JSON.stringify(v));
  assert.ok(previewLines("stationierung", { ...p, returnAtMs: T0 + 2 * H }, fmt).times.includes("bleibt bis zum Rückruf"));
  assert.ok(previewLines("gruendung", { ...p, returnAtMs: T0 + 2 * H }, fmt).times.includes("Geleit zurück @2"));
  assert.equal(previewLines("ueberfall", { ...p, returnAtMs: T0 + 2 * H }, fmt).times, "Ankunft @1 · zurück @2");
});

test("K-9: Aufklärung auf Sicht – Drohnenreichweite gilt bis zum Wendepunkt, nicht bis zum Ziel", () => {
  const base = makeBase(balance, { units: { aufklaerungsdrohne: 2 }, resources: { treibstoff: 50_000 }, buildings: { flugfeld: 3, kommandozentrale: 5 } });
  const range = balance.units.aufklaerungsdrohne.rangeKm!;
  const from = { col: 40, row: 30 };
  // Ziel etwas jenseits der Reichweite, aber der Wendepunkt (Lagebild aus 200 km) liegt diesseits.
  let to = { col: 40, row: 30 };
  for (let c = 41; c < 200; c++) { const d = hexDistanceKm(from, { col: c, row: 30 }); if (d > range + 30 && d < range + 150) { to = { col: c, row: 30 }; break; } }
  assert.ok(hexDistanceKm(from, to) > range, "Testziel jenseits der Reichweite");
  const input = { type: "aufklaerung" as const, units: { aufklaerungsdrohne: 1 }, origin: hexCenter(from.col, from.row), target: hexCenter(to.col, to.row), activeMissions: 0 };
  assert.equal(planMission(base, input, T0, balance).ok, false, "ohne Sicht-Umkehr: out_of_range");
  const sight = planMission(base, { ...input, sightRecon: true }, T0, balance);
  assert.equal(sight.ok, true, JSON.stringify(sight));
  // Weit jenseits (Wendepunkt selbst außer Reichweite) bleibt es abgelehnt.
  let far = to;
  for (let c = to.col; c < 260; c++) { const d = hexDistanceKm(from, { col: c, row: 30 }); if (d > range + 400) { far = { col: c, row: 30 }; break; } }
  assert.equal(planMission(base, { ...input, target: hexCenter(far.col, far.row), sightRecon: true }, T0, balance).ok, false);
});

test("K-11: Paarbremse nennt die Nummer DIESES Kampfs (bisherige + 1)", () => {
  const f = (x: number) => `×${x}`;
  assert.equal(pairBrakeText(1, 0.5, "Kapitän", 72, f), "Paarbremse: 2. Kampf mit Kapitän in 72 h – zählt nur ×0.5 für die Wertung.");
  assert.ok(pairBrakeText(4, 0, "Kapitän", 72, f).includes("schon 4 Kämpfe"));
});

test("K-13: Finale-Probekampf rechnet Wetter und Versorgungsmangel mit", () => {
  const units = { korvette: 3, jagdbomber: 20 };
  const sector = { schnellboot: 80 };
  const b = balance as CoreBalance;
  const calm = finaleProbe({ units }, sector, b, 30);
  const storm = finaleProbe({ units }, sector, b, 30, { air: 0.2, strike: 0.2 } as never);
  const hungry = finaleProbe({ units, versorgungsmangel: true }, sector, b, 30);
  assert.ok(storm.damageHp < calm.damageHp, `Sturm ${storm.damageHp} vs ${calm.damageHp}`);
  assert.ok(hungry.damageHp < calm.damageHp, `Mangel ${hungry.damageHp} vs ${calm.damageHp}`);
});

test("K-10: Transportplanung nennt den abfangbaren Konvoi mit den Zahlen der Balance", () => {
  const t = transportConvoyText(balance as never);
  assert.ok(t.includes(`${Math.round(balance.convoys!.cartelMaxChance * 100)} %`) && t.includes(`${Math.round(balance.convoys!.lossShareUnescorted * 100)} %`), t);
});

