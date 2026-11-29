// Karte 2: Linien und bewegte Symbole schließen an die Zeichenposition an (apps/web/src/map/anchor.ts). Hafen- und
// Nestzeichen stehen auf Küstenfeldern am Ufer, Handelshäfen an ihrer echten Lage; Routen rechnen mit Feldmitten.
import { test } from "node:test";
import assert from "node:assert/strict";
import { COLS, ROWS, hexCenterXY, pointAlongRoute, routePointsXY, seaRoute, terrainAt, tradePortHexes } from "@tidefront/world";
import { anchorXY, lineOnMap, markerXY, pointOnMap, routeHexesOnMap, routePointsOnMap } from "../../../apps/web/src/map/anchor.ts";
import { xyOf } from "../../../apps/web/src/map/coastline.ts";

type Hex = { col: number; row: number };
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);

/** Küstenfeld, dessen Zeichen deutlich (> 10 km) neben der Feldmitte steht, und ein Seeziel mit Route dorthin. */
function shiftedCoast(): { home: Hex; target: Hex } {
  const ports = new Set(tradePortHexes().map((p) => `${p.col},${p.row}`));
  for (let row = 20; row < ROWS - 20; row++) for (let col = 20; col < COLS - 20; col++) {
    if (terrainAt(col, row) !== "coast" || ports.has(`${col},${row}`)) continue;
    if (dist(markerXY(col, row), hexCenterXY(col, row)) < 10) continue;
    for (let dc = -4; dc <= 4; dc++) {
      const t = { col: col + dc, row: row + 4 };
      if (terrainAt(t.col, t.row) !== "sea") continue;
      if (seaRoute({ col, row }, t).hexes.length >= 3) return { home: { col, row }, target: t };
    }
  }
  throw new Error("kein verschobenes Küstenfeld gefunden");
}

test("Zeichenposition: Küstenfeld am Ufer, Seefeld in der Mitte, Handelshafen an der echten Lage", () => {
  const { home, target } = shiftedCoast();
  assert.deepEqual(anchorXY(home.col, home.row), markerXY(home.col, home.row));
  assert.ok(dist(anchorXY(home.col, home.row), hexCenterXY(home.col, home.row)) > 10);
  assert.deepEqual(anchorXY(target.col, target.row), hexCenterXY(target.col, target.row));
  const port = tradePortHexes()[0];
  const real = xyOf(port.lon, port.lat);
  assert.ok(dist(anchorXY(port.col, port.row), real) < 1e-9, "Handelshafen: Anker an der echten Lage");
});

test("routePointsOnMap: erster und letzter Punkt auf den Zeichen, Zwischenpunkte unverändert", () => {
  const { home, target } = shiftedCoast();
  const r = seaRoute(home, target);
  const centers = routePointsXY(r);
  const drawn = routeHexesOnMap(r.hexes);
  assert.equal(drawn.length, centers.length);
  assert.deepEqual(drawn[0], anchorXY(home.col, home.row));
  assert.deepEqual(drawn[drawn.length - 1], anchorXY(target.col, target.row));
  for (let i = 1; i < drawn.length - 1; i++) assert.deepEqual(drawn[i], centers[i]);
  // Rückfahrt: umgekehrt ebenso
  const back = routePointsOnMap([...centers].reverse());
  assert.deepEqual(back[back.length - 1], anchorXY(home.col, home.row));
  // Punkt neben jeder Feldmitte (Wendepunkt der Aufklärung auf Sicht) bleibt stehen
  const turn = { x: centers[1].x + 7, y: centers[1].y + 3 };
  assert.deepEqual(routePointsOnMap([centers[0], turn]).at(-1), turn);
  // Gerade Linie zwischen zwei Feldern
  assert.deepEqual(lineOnMap(home, target), [anchorXY(home.col, home.row), anchorXY(target.col, target.row)]);
});

test("pointOnMap: Symbol an den Enden auf dem Zeichen, unterwegs auf der gezeichneten Linie", () => {
  const { home, target } = shiftedCoast();
  const r = seaRoute(home, target);
  const centers = routePointsXY(r);
  const drawn = routePointsOnMap(centers);
  // Im Hafen (Fahrt noch nicht begonnen) und am Ziel
  assert.ok(dist(pointOnMap(pointAlongRoute(r, 0), centers, drawn), drawn[0]) < 1e-6);
  assert.ok(dist(pointOnMap(pointAlongRoute(r, r.km), centers, drawn), drawn[drawn.length - 1]) < 1e-6);
  // Auf dem ersten Abschnitt: gleicher Anteil der gezeichneten Linie (liegt auf ihr)
  const seg = dist(centers[0], centers[1]);
  const p = pointOnMap({ x: centers[0].x + (centers[1].x - centers[0].x) * 0.4, y: centers[0].y + (centers[1].y - centers[0].y) * 0.4 }, centers, drawn);
  const want = { x: drawn[0].x + (drawn[1].x - drawn[0].x) * 0.4, y: drawn[0].y + (drawn[1].y - drawn[0].y) * 0.4 };
  assert.ok(seg > 0 && dist(p, want) < 1e-6);
  // Zwischenabschnitte (falls vorhanden) unverändert
  if (centers.length >= 4) {
    const mid = { x: (centers[1].x + centers[2].x) / 2, y: (centers[1].y + centers[2].y) / 2 };
    assert.deepEqual(pointOnMap(mid, centers, drawn), mid);
  }
  // Gerade Linie ohne Route: auf halbem Weg zwischen den Zeichen
  const line = [hexCenterXY(home.col, home.row), hexCenterXY(target.col, target.row)];
  const half = pointOnMap({ x: (line[0].x + line[1].x) / 2, y: (line[0].y + line[1].y) / 2 }, line, routePointsOnMap(line));
  const a = anchorXY(home.col, home.row), b = anchorXY(target.col, target.row);
  assert.ok(dist(half, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }) < 1e-6);
});
