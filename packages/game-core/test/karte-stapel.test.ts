// Ruhige Karte (apps/web/src/map/stack.ts): Stapel dicht beieinander liegender Zeichen und Bündel von Konvois auf
// derselben Strecke.
import { test } from "node:test";
import assert from "node:assert/strict";
import { rainOnField, vaneOnField } from "../../../apps/web/src/map/weather-geo.ts";
import { CHIP_SIDES, STACK_UNTIL, chipSide, convoyBundles, stackChipText, stackGroups, stackThresholdPx, type BundleConvoy, type StackPoint } from "../../../apps/web/src/map/stack.ts";

const pt = (key: string, x: number, y: number, prio = 5, keep = false): StackPoint => ({ key, x, y, prio, keep });

test("Stapel: nahe Zeichen bilden eine Gruppe, das wichtigste führt", () => {
  // Maßstab 0,5: 24 px Schwellwert ≈ 48 km (Zeichen wachsen etwas: Faktor 1,3 → 31,2 px ≈ 62 km)
  const g = stackGroups([pt("schiff", 10, 0, 4), pt("nest", 0, 0, 3), pt("flug", 0, 12, 4), pt("fern", 500, 0, 1)], 0.5);
  assert.equal(g.length, 2);
  const near = g.find((x) => x.keys.includes("nest"))!;
  assert.equal(near.lead, "nest");
  assert.deepEqual(near.keys, ["nest", "flug", "schiff"]);
  assert.deepEqual(g.find((x) => x.lead === "fern")!.keys, ["fern"]);
});

test("Stapel: bei hoher Zoomstufe nur noch, was sich wirklich überdeckt", () => {
  const pts = [pt("a", 0, 0), pt("b", 1, 1), pt("c", 2, 0)];
  assert.equal(stackGroups(pts, 0.6).length, 1);
  // Gleiche Stelle (Konvoi läuft aus dem Hafen aus): auch ganz nah herangezoomt ein Stapel – Zoomen trennt sie nie.
  assert.equal(stackGroups(pts, STACK_UNTIL).length, 1);
  assert.equal(stackGroups(pts, 4).length, 1);
  // Nur nah beieinander (20 km = 36 px bei 1,8): einzeln.
  assert.equal(stackGroups([pt("a", 0, 0), pt("b", 20, 0)], STACK_UNTIL).length, 2);
  // Näher heranzoomen trennt: 40 km Abstand sind bei 0,4 ein Stapel, bei 1,5 (60 px) nicht mehr.
  const two = [pt("a", 0, 0), pt("b", 40, 0)];
  assert.equal(stackGroups(two, 0.4).length, 1);
  assert.equal(stackGroups(two, 1.5).length, 2);
});

test("Stapel: eigener Hafen bleibt sichtbar und führt, zwei eigene Häfen bleiben getrennt", () => {
  const g = stackGroups([pt("schiff", 2, 0, 4), pt("hafen", 0, 0, 0, true), pt("hafen2", 3, 0, 0, true)], 0.5);
  const leads = g.map((x) => x.lead).sort();
  assert.deepEqual(leads, ["hafen", "hafen2"]);
  assert.equal(g.reduce((n, x) => n + x.keys.length, 0), 3);
  assert.deepEqual(g.find((x) => x.lead === "hafen2")!.keys, ["hafen2", "schiff"]); // näherer Hafen
});

test("Stapel: stabil bei gleicher Eingabe in anderer Reihenfolge, Gitter rechnet wie paarweise", () => {
  const pts: StackPoint[] = [];
  for (let i = 0; i < 400; i++) pts.push(pt(`p${i}`, (i * 37) % 900, (i * 91) % 700, i % 7));
  const a = stackGroups(pts, 0.4);
  const b = stackGroups([...pts].reverse(), 0.4);
  assert.deepEqual(a, b);
  // Jedes Mitglied liegt näher als der Schwellwert an seinem Anführer; Anführer liegen untereinander weiter auseinander.
  const r = stackThresholdPx(0.4) / 0.4;
  const at = new Map(pts.map((p) => [p.key, p]));
  for (const g of a) for (const k of g.keys) {
    const l = at.get(g.lead)!, p = at.get(k)!;
    assert.ok(Math.hypot(l.x - p.x, l.y - p.y) < r);
  }
  const leads = a.map((g) => at.get(g.lead)!);
  for (let i = 0; i < leads.length; i++) for (let j = i + 1; j < leads.length; j++) {
    assert.ok(Math.hypot(leads[i].x - leads[j].x, leads[i].y - leads[j].y) >= r || leads[i].keep || leads[j].keep);
  }
});

test("Stapel: Übersicht mit kleinerem Schwellwert", () => {
  assert.ok(stackThresholdPx(0.2) < stackThresholdPx(0.3));
  assert.ok(stackThresholdPx(2) <= 24 * 1.3);
});

const cv = (id: number, from: [number, number] | null, to: [number, number] | null, depart: number | null, arrive: number | null, own = true, enemy = false): BundleConvoy => ({
  id, from: from && { col: from[0], row: from[1] }, to: to && { col: to[0], row: to[1] }, departAtMs: depart, arriveAtMs: arrive, own, enemy,
});

test("Bündel: gleiche Strecke und Richtung → ein Bündel, vorderster Konvoi führt", () => {
  const now = 10_000;
  const b = convoyBundles([
    cv(1, [5, 5], [9, 9], 9_000, 20_000), // 1/11 der Fahrt
    cv(2, [5, 5], [9, 9], 2_000, 13_000), // am weitesten
    cv(3, [5, 5], [9, 9], 5_000, 16_000),
    cv(4, [9, 9], [5, 5], 1_000, 12_000), // Gegenrichtung: eigenes Bündel
    cv(5, [5, 5], [9, 9], 3_000, 14_000, false, true), // feindlich: eigenes Bündel
    cv(6, null, null, null, null, false), // fremde Sichtung ohne Strecke
    cv(7, null, null, null, null, false),
  ], now);
  assert.deepEqual(b, [
    { lead: 2, ids: [2, 3, 1] },
    { lead: 4, ids: [4] },
    { lead: 5, ids: [5] },
    { lead: 6, ids: [6] },
    { lead: 7, ids: [7] },
  ]);
});

test("Bündel: Chiptext", () => {
  assert.equal(stackChipText(4, true), "×4");
  assert.equal(stackChipText(3, false), "3");
});

test("Windfahnen: jedes zweite Feld, festes Raster ohne Nachbarn in derselben Reihe", () => {
  let on = 0;
  for (let row = 0; row < 20; row++) for (let col = 0; col < 20; col++) {
    if (!vaneOnField(col, row)) continue;
    on++;
    assert.equal(vaneOnField(col + 1, row), false);
    assert.equal(vaneOnField(col + 2, row), true);
  }
  assert.equal(on, 200);
});

test("Regen: auf den Feldern ohne Windfahne (versetztes Raster)", () => {
  for (let row = 0; row < 10; row++) for (let col = 0; col < 10; col++) assert.notEqual(rainOnField(col, row), vaneOnField(col, row));
});

test("Chip weicht aus: frei rechts oben, sonst die nächste freie Seite", () => {
  assert.deepEqual(chipSide([], 8, 8), CHIP_SIDES[0]);
  // Eigener Hafen rechts oben neben dem Zeichen: Chip nach links oben.
  assert.deepEqual(chipSide([{ x0: 2, y0: -30, x1: 40, y1: 0 }], 8, 8), [-12, -11]);
  // Oben alles belegt (Namensschild darüber): unten rechts.
  assert.deepEqual(chipSide([{ x0: -60, y0: -40, x1: 60, y1: -1 }], 8, 8), [12, 11]);
  // Ringsum belegt: kleinste Überdeckung.
  const s = chipSide([{ x0: -100, y0: -100, x1: 100, y1: 100 }], 8, 8);
  assert.ok(CHIP_SIDES.includes(s));
});
