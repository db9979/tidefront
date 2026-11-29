// Karte 2: Linien und Verbandssymbole schließen an die Hafen- und Nestzeichen an (apps/web/src/map/anchor.ts). Seit
// Karte 2 stehen die Zeichen auf Küstenfeldern am Ufer statt in der Feldmitte; Routen rechnen weiter mit Feldmitten.
// Geprüft über die Prüfhilfen der Karte: data-mission-ends (erster/letzter gezeichneter Punkt je Mission) und
// window.__tfMapProbe (Lage der Zeichen und Verbandssymbole). Mit TF_ROUTEN_SHOTS=<vorher|nachher> entstehen
// Bildschirmfotos (390 px, hell/dunkel nach TF_ROUTEN_THEME) einer Insel- und einer Küstenbasis unter /tmp/tf-routen/.
import { mkdirSync } from "node:fs";
import type { Page } from "@playwright/test";
import type postgres from "postgres";
import { COLS, ROWS, hexCenter, hexCenterXY, hexDistanceKm, isTradePortHex, seaRoute, terrainAt } from "@tidefront/world";
import { markerXY } from "../src/map/anchor.ts";
import { awayFromEdge, expect, test } from "./fixtures.ts";

type Sql = ReturnType<typeof postgres>;
type Hex = { col: number; row: number };
type XY = { x: number; y: number };
const H = 3600_000;
const PREFIX = process.env.TF_ROUTEN_SHOTS ?? null;
const THEME = process.env.TF_ROUTEN_THEME === "dark" ? "dark" : "light";

async function taken(sql: Sql): Promise<Set<string>> {
  const rows = await sql`select col, row from nest union all select col, row from base union all select col, row from resource_field
                         union all select target_col as col, target_row as row from mission where status in ('outbound', 'holding')`;
  return new Set(rows.map((r) => `${r.col},${r.row}`));
}

/** Ziel 150–600 km entfernt mit Seeweg über mindestens drei Felder; bevorzugt ein Küstenfeld mit verschobenem Zeichen. */
function targetNear(home: Hex, busy: Set<string>): Hex | null {
  let fallback: Hex | null = null;
  for (let dr = -7; dr <= 7; dr++) for (let dc = -7; dc <= 7; dc++) {
    const h = { col: home.col + dc, row: home.row + dr };
    const t = terrainAt(h.col, h.row);
    if (!awayFromEdge(h) || (t !== "sea" && t !== "coast") || busy.has(`${h.col},${h.row}`) || isTradePortHex(h.col, h.row)) continue;
    const d = hexDistanceKm(home, h);
    if (d < 150 || d > 600 || seaRoute(home, h).hexes.length < 3 || seaRoute(home, h).partial) continue;
    const c = hexCenterXY(h.col, h.row), m = markerXY(h.col, h.row);
    if (t === "coast" && Math.hypot(c.x - m.x, c.y - m.y) > 8) return h;
    fallback ??= h;
  }
  return fallback;
}

/** Laufende Mission direkt in der Datenbank (Seeweg im Plan wie beim Auslaufen); `departInMs` < 0: schon unterwegs. */
async function insertMission(sql: Sql, player: { id: number; baseId: number }, home: Hex, target: Hex, departInMs: number): Promise<number> {
  const r = seaRoute(home, target);
  const now = Date.now();
  const travel = 4 * H;
  const plan = { units: { korvette: 2 }, departAtMs: now + departInMs, travelSeconds: travel / 1000, route: { hexes: r.hexes.map(([c, w]) => [c, w]), km: r.km } };
  const [m] = await sql`insert into mission (player_id, base_id, type, target_kind, target_col, target_row, plan, status, arrive_at, return_at)
    values (${player.id}, ${player.baseId}, 'aufklaerung', 'hex', ${target.col}, ${target.row}, ${JSON.stringify(plan)}::jsonb, 'outbound',
      ${new Date(now + departInMs + travel).toISOString()}::timestamptz, ${new Date(now + departInMs + 2 * travel).toISOString()}::timestamptz) returning id`;
  return m.id as number;
}

type Probe = { markers: (XY & Hex)[]; ships: { key: number; x: number; y: number }[] };
async function probe(page: Page): Promise<Probe> {
  await page.waitForFunction(() => typeof (window as unknown as { __tfMapProbe?: unknown }).__tfMapProbe === "object");
  return page.evaluate(() => {
    const p = (window as unknown as { __tfMapProbe: { markers: () => unknown; ships: () => unknown } }).__tfMapProbe;
    return { markers: p.markers(), ships: p.ships() } as Probe;
  });
}

/** data-mission-ends: „id:x,y;x,y“ je Mission. */
async function missionEnds(page: Page, id: number): Promise<[XY, XY]> {
  let out: [XY, XY] | null = null;
  await expect.poll(async () => {
    const raw = (await page.locator("main [data-mission-ends]").first().getAttribute("data-mission-ends")) ?? "";
    const hit = raw.split(" ").find((s) => s.startsWith(`${id}:`));
    if (!hit) return false;
    const [a, b] = hit.slice(String(id).length + 1).split(";").map((s) => { const [x, y] = s.split(",").map(Number); return { x, y }; });
    out = [a, b];
    return true;
  }, { timeout: 15_000 }).toBe(true);
  return out!;
}

const near = (a: XY, b: XY, tol = 0.05) => Math.hypot(a.x - b.x, a.y - b.y) <= tol;

test("Linien und Schiffssymbole schließen am Hafen- und Nestzeichen an (nicht an der Feldmitte)", async ({ page, player, seed }) => {
  test.slow();
  const home = { col: player.col, row: player.row };
  const target = targetNear(home, await taken(seed.sql));
  test.skip(!target, "kein Ziel mit Seeweg neben diesem Hafen");
  const [n] = await seed.sql`insert into nest (col, row, level) values (${target!.col}, ${target!.row}, 1) returning id`;
  const running = await insertMission(seed.sql, player, home, target!, -20 * 60_000);
  const waiting = await insertMission(seed.sql, player, home, target!, 2 * H); // Sammelangriff: liegt noch im Hafen
  try {
    await page.goto("/?tab=karte");
    const [first, last] = await missionEnds(page, running);
    const pr = await probe(page);
    const own = pr.markers.find((m) => m.col === home.col && m.row === home.row);
    const nest = pr.markers.find((m) => m.col === target!.col && m.row === target!.row);
    expect(own, "Hafenzeichen auf der Karte").toBeTruthy();
    expect(nest, "Nestzeichen auf der Karte").toBeTruthy();
    // Erster Punkt = Hafenzeichen, letzter = Nestzeichen (bei Küstenfeldern also nicht die Feldmitte).
    expect(near(first, own!), `Anfang ${JSON.stringify(first)} am Hafenzeichen ${JSON.stringify(own)}`).toBe(true);
    expect(near(last, nest!), `Ende ${JSON.stringify(last)} am Nestzeichen ${JSON.stringify(nest)}`).toBe(true);
    // Der wartende Verband liegt sichtbar am Hafenzeichen.
    const ship = pr.ships.find((s) => s.key === waiting * 2);
    expect(ship, "Symbol des wartenden Verbands").toBeTruthy();
    expect(near(ship!, own!), `Schiff ${JSON.stringify(ship)} am Hafenzeichen`).toBe(true);
  } finally {
    await seed.sql`delete from mission where player_id = ${player.id}`;
    await seed.sql`delete from nest where id = ${n.id}`;
  }
});

/** Freies Küstenfeld, dessen Zeichen deutlich neben der Feldmitte steht (nahe `around`). */
function shiftedCoast(around: Hex, busy: Set<string>, minKm: number): Hex | null {
  let best: { h: Hex; d: number } | null = null;
  for (let row = 8; row < ROWS - 8; row++) for (let col = 8; col < COLS - 8; col++) {
    if (terrainAt(col, row) !== "coast" || busy.has(`${col},${row}`) || isTradePortHex(col, row)) continue;
    const c = hexCenterXY(col, row), m = markerXY(col, row);
    if (Math.hypot(c.x - m.x, c.y - m.y) < minKm) continue;
    const d = hexDistanceKm(around, { col, row });
    if (!best || d < best.d) best = { h: { col, row }, d };
  }
  return best?.h ?? null;
}

test.describe("Bildschirmfotos 390 px", () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  test("Insel- und Küstenbasis mit laufender Fahrt", async ({ page, player, seed }) => {
    test.skip(!PREFIX, "nur mit TF_ROUTEN_SHOTS");
    test.setTimeout(240_000);
    mkdirSync("/tmp/tf-routen", { recursive: true });
    await page.addInitScript((t) => { if (t === "dark") localStorage.setItem("tf-theme", "dark"); }, THEME);
    // Insel: Bornholm (Zeichen ~28 km neben der Feldmitte); Küste: freies Festlandufer mit verschobenem Zeichen.
    const busy = await taken(seed.sql);
    const spots: [string, Hex | null][] = [["insel", busy.has("70,21") ? null : { col: 70, row: 21 }], ["kueste", shiftedCoast({ col: player.col, row: player.row }, busy, 15)]];
    for (const [name, spot] of spots) {
      if (!spot) continue;
      await seed.sql`delete from mission where player_id = ${player.id}`;
      await seed.sql`update base set col = ${spot.col}, row = ${spot.row} where id = ${player.baseId}`;
      const target = targetNear(spot, await taken(seed.sql));
      if (!target) continue;
      await insertMission(seed.sql, player, spot, target, -25 * 60_000);
      await page.goto("/?tab=karte");
      await page.waitForFunction(() => typeof (window as unknown as { __tfMapView?: unknown }).__tfMapView === "function");
      const c = hexCenter(spot.col, spot.row);
      for (const scale of [1.2, 2.4]) {
        await page.evaluate(([lo, la, s]) => (window as unknown as { __tfMapView: (a: number, b: number, c: number) => unknown }).__tfMapView(lo, la, s), [c.lon, c.lat, scale] as const);
        await page.waitForTimeout(900);
        await page.screenshot({ path: `/tmp/tf-routen/${PREFIX}-${THEME === "dark" ? "dunkel" : "hell"}-${name}-${scale}.png` });
      }
    }
    await seed.sql`delete from mission where player_id = ${player.id}`;
  });
});
