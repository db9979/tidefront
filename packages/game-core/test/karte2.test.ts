// Karte 2 (nach 0.50): genauere Küstenlinien in @tidefront/world. Geprüft: Ringe ohne Selbstüberschneidung, bekannte
// Orte, Inseln und Meere an der richtigen Stelle, Handelshäfen auf Küstenfeldern, Meerengen befahrbar, feste Nest- und
// Feldplätze stabil (gleiche Reihenfolge/Stufen/Indizes wie bis 0.50) und auf gültigem Gelände.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  COAST_PLACES, LAND, MAP_LABELS, WATER, fieldSiteOk, fieldSites, hexAtLonLat, hexDistanceKm, isLandPoint, isTradePortHex,
  legacyFieldSites, legacyNestSites, neighbors, nestSites, seaRoute, terrainAt, terrainMap, tradePortHexes,
} from "@tidefront/world";
import { fieldsOf } from "../src/index.ts";
import { loadBalance } from "./helpers.ts";

type P = readonly [number, number];
const cross = (a: P, b: P, c: P, d: P) => {
  const o = (p: P, q: P, r: P) => Math.sign((q[0] - p[0]) * (r[1] - p[1]) - (q[1] - p[1]) * (r[0] - p[0]));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
};

test("Karte 2: Küstenringe schneiden weder sich selbst noch einander", () => {
  const rings = [...LAND, ...WATER];
  const bad: string[] = [];
  for (let ri = 0; ri < rings.length; ri++) {
    const r = rings[ri];
    for (let rj = ri; rj < rings.length; rj++) {
      const s = rings[rj];
      for (let i = 0; i < r.length; i++) for (let j = ri === rj ? i + 2 : 0; j < s.length; j++) {
        if (ri === rj && i === 0 && j === r.length - 1) continue;
        if (cross(r[i], r[(i + 1) % r.length], s[j], s[(j + 1) % s.length])) bad.push(`${ri}/${rj}: ${r[i]} × ${s[j]}`);
      }
    }
  }
  assert.deepEqual(bad, []);
});

test("Karte 2: Meere auf Wasser, Länder auf Land (Beschriftungen und Stichproben)", () => {
  for (const l of MAP_LABELS) assert.equal(isLandPoint(l.lon, l.lat), l.kind === "region", `${l.name} (${l.lon}, ${l.lat})`);
  const land: [string, number, number][] = [["Paris", 2.35, 48.85], ["Madrid", -3.7, 40.4], ["Rom", 12.5, 41.9], ["Athen-Hinterland", 22.4, 37.6],
    ["Peloponnes", 22.2, 37.5], ["Chalkidiki", 23.4, 40.3], ["Kopenhagen", 12.5, 55.65], ["Sizilien", 14.2, 37.5], ["Korsika", 9.1, 42.1],
    ["Sardinien", 9.0, 40.0], ["Kreta", 24.9, 35.2], ["Zypern", 33.2, 35.0], ["Mallorca", 2.9, 39.6], ["Gotland", 18.5, 57.5], ["Island", -19, 64.8],
    ["Irland", -8, 53], ["Schottland", -4.2, 57], ["Jütland", 9.2, 56.2], ["Krim", 34.2, 45.2], ["Neufundland", -56, 48.5], ["Euböa", 23.8, 38.55]];
  const sea: [string, number, number][] = [["Nordsee", 3, 56], ["Kattegat", 11.4, 56.9], ["Marmarameer", 28.2, 40.75], ["Golf von Korinth", 22.4, 38.2],
    ["Thermaischer Golf", 22.85, 40.3], ["Rigaer Bucht", 23.5, 57.6], ["Bottnischer Meerbusen", 20, 62], ["Finnischer Meerbusen", 26, 59.9],
    ["Golf von Taranto", 17.0, 39.8], ["Asowsches Meer", 36.5, 46.2], ["Irische See", -5.0, 53.5], ["Ärmelkanal", -1.5, 50.2],
    ["Golf von Biskaya", -4, 45.5], ["Adria", 15, 43], ["Ägäis", 25, 38.6], ["Schwarzes Meer", 34, 43.5]];
  for (const [n, lon, lat] of land) assert.equal(isLandPoint(lon, lat), true, `${n} ist Land`);
  for (const [n, lon, lat] of sea) assert.equal(isLandPoint(lon, lat), false, `${n} ist Wasser`);
});

test("Karte 2: Küstenorte liegen auf oder neben einem Küstenfeld", () => {
  for (const p of COAST_PLACES) {
    const h = hexAtLonLat(p.lon, p.lat);
    const near = [h, ...neighbors(h.col, h.row)].some((n) => terrainAt(n.col, n.row) === "coast");
    assert.ok(near, `${p.name} (${h.col}/${h.row}, ${terrainAt(h.col, h.row)})`);
  }
});

test("Karte 2: Handelshäfen auf Küstenfeldern nahe ihrer echten Lage, kein Platz doppelt", () => {
  const seen = new Set<string>();
  for (const p of tradePortHexes()) {
    assert.equal(terrainAt(p.col, p.row), "coast", p.name);
    assert.ok(hexDistanceKm(p, hexAtLonLat(p.lon, p.lat)) <= 160, `${p.name} nahe der echten Lage`);
    assert.ok(!seen.has(`${p.col},${p.row}`));
    seen.add(`${p.col},${p.row}`);
  }
});

test("Karte 2: Meerengen und Seewege befahrbar, kein Weg quer über Halbinseln", () => {
  const at = (lon: number, lat: number) => hexAtLonLat(lon, lat);
  for (const [name, a, b, f] of [
    ["Skagerrak/Kattegat/Öresund (Nordsee → Danzig)", at(4, 56.5), at(18.7, 54.6), 1.6],
    ["Dardanellen/Bosporus (Ägäis → Schwarzes Meer)", at(25, 39), at(31, 43), 1.5],
    ["Straße von Otranto (Bari → Korfu)", at(16.9, 41.1), at(19.9, 39.6), 1.8],
    ["Straße von Gibraltar (Cádiz → Málaga)", at(-6.3, 36.5), at(-4.4, 36.7), 2.2],
    ["Straße von Messina (Palermo → Tarent)", at(13.35, 38.1), at(17.2, 40.5), 2.2],
    ["Ärmelkanal (Brest → Dover)", at(-4.5, 48.4), at(1.3, 51.1), 1.5],
  ] as const) {
    const r = seaRoute(a, b);
    assert.equal(r.partial, undefined, `${name}: erreichbar`);
    assert.ok(r.km <= f * hexDistanceKm(a, b), `${name}: ohne großen Umweg (${Math.round(r.km)} km)`);
  }
  const italy = seaRoute(at(8.9, 44.4), at(12.3, 45.4));
  assert.ok(italy.km > 1400, `Genua → Venedig um den Stiefel (${Math.round(italy.km)} km)`);
});

test("Karte 2: feste Nestplätze – gleiche Stufen und Reihenfolge wie bis 0.50, alle auf Küste, höchstens ein paar gerückt", () => {
  const now = nestSites();
  const old = legacyNestSites();
  assert.equal(now.length, old.length);
  assert.deepEqual(now.map((n) => n.level), old.map((n) => n.level));
  assert.equal(new Set(now.map((n) => `${n.col},${n.row}`)).size, now.length, "kein Feld doppelt");
  let moved = 0;
  now.forEach((n, i) => {
    assert.equal(terrainAt(n.col, n.row), "coast", `Nest ${i}`);
    assert.equal(isTradePortHex(n.col, n.row), false);
    const d = hexDistanceKm(n, old[i]);
    if (d > 0) moved++;
    assert.ok(d <= 400, `Nest ${i} höchstens wenige Felder gerückt (${Math.round(d)} km)`);
  });
  assert.ok(moved <= now.length / 4, `${moved} gerückt`);
});

test("Karte 2: feste Feldplätze – Indizes bleiben, alle auf See an der Küste", () => {
  const f = fieldsOf(loadBalance())!;
  const kinds = Object.fromEntries(Object.entries(f.kinds).map(([k, v]) => [k, v.share]));
  const now = fieldSites(f.siteSeed, kinds, f.tierShares);
  const old = legacyFieldSites(f.siteSeed, kinds, f.tierShares);
  assert.equal(now.length, old.length);
  const t = terrainMap();
  now.forEach((s, i) => {
    assert.equal(s.index, old[i].index);
    assert.equal(s.kind, old[i].kind);
    assert.equal(s.tier, old[i].tier);
    assert.ok(fieldSiteOk(t, s.col, s.row), `Feld ${s.index} auf See an der Küste`);
  });
  assert.equal(new Set(now.map((s) => `${s.col},${s.row}`)).size, now.length);
});
