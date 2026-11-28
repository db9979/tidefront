// Kartendarstellung (Karte 2): scharf auf hochauflösenden Bildschirmen (Zeichenfläche in voller Gerätepixeldichte,
// iPhone DPR 3 und Desktop DPR 2) und „Planen“ auf den Kartenblättern. Mit TF_KARTE2_SHOTS=<Präfix> entstehen
// Bildschirmfotos mehrerer Regionen und Zoomstufen unter /tmp/tf-karte2/ (Handy 390 × 844 @3, Desktop 1440 × 900 @2).
import { mkdirSync } from "node:fs";
import type { Page } from "@playwright/test";
import { expect, test } from "./fixtures.ts";

const PREFIX = process.env.TF_KARTE2_SHOTS ?? null;
/** „Seekarte 2.0“: Modus der Fotos (TF_KARTE2_THEME=dark für dunkel). */
const THEME = process.env.TF_KARTE2_THEME === "dark" ? "dark" : "light";

/** Regionen für die Fotos: Name, Länge, Breite, Maßstab (Bildschirmpixel je km; 0 = kleinste Stufe). */
const REGIONS: [string, number, number, number][] = [
  ["uebersicht", 0, 50, 0], ["nordsee", 4, 55.5, 0.6], ["nordsee-nah", 5, 54, 1.6], ["aermelkanal", -1.5, 50.2, 1.2],
  ["dover-max", 1.4, 51, 2.5], ["ostsee-eingang", 11.5, 56, 1.3], ["oeresund-max", 12.5, 55.7, 2.5], ["mittelmeer", 15, 38.5, 0.45],
  ["aegaeis", 25, 38.3, 1.1], ["bosporus", 28.2, 40.7, 2.2], ["gibraltar", -5.5, 36, 1.6], ["gibraltar-max", -5.5, 36, 2.5],
  ["azoren", -27.5, 38.5, 1.0], ["korsika-sardinien", 9, 41, 1.0], ["faeroeer-shetland", -4, 60, 0.8], ["neufundland", -58, 48, 0.7],
];

async function view(page: Page, lon: number, lat: number, scale: number): Promise<{ scale: number; resolution: number }> {
  await page.waitForFunction(() => typeof (window as unknown as { __tfMapView?: unknown }).__tfMapView === "function");
  const r = await page.evaluate(([lo, la, s]) => (window as unknown as { __tfMapView: (a: number, b: number, c: number) => { scale: number; resolution: number } }).__tfMapView(lo, la, s), [lon, lat, scale] as const);
  await page.waitForTimeout(500); // Überblendung der Beschriftungen
  return r;
}

async function shots(page: Page, device: string): Promise<void> {
  if (!PREFIX) return;
  mkdirSync("/tmp/tf-karte2", { recursive: true });
  for (const [name, lon, lat, scale] of REGIONS) {
    await view(page, lon, lat, scale);
    await page.locator("canvas").first().screenshot({ path: `/tmp/tf-karte2/${PREFIX}-${THEME === "dark" ? "dunkel" : "hell"}-${device}-${name}.png` });
  }
}

/** Zeichenfläche in voller Gerätepixeldichte: Breite der Bitmap = CSS-Breite × devicePixelRatio. */
async function expectFullDensity(page: Page, dpr: number): Promise<void> {
  const canvas = page.locator("canvas").first();
  await expect(canvas).toBeVisible();
  const r = await view(page, 4, 55, 1);
  expect(r.resolution).toBe(dpr);
  const m = await canvas.evaluate((c: HTMLCanvasElement) => ({ w: c.width, cw: c.getBoundingClientRect().width }));
  expect(Math.abs(m.w - Math.round(m.cw * dpr))).toBeLessThanOrEqual(dpr);
}

test.describe("Handy 390 × 844 @3", () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 3 });
  test("Karte in voller Pixeldichte", async ({ page, player }) => {
    test.setTimeout(PREFIX ? 400_000 : 120_000); // Fotos in vielen Regionen; DPR 2–3 im kopflosen Chromium langsam
    void player;
    // Kopfloses Chromium zeichnet WebGL ohne Grafikkarte – dort deckelt die Karte sonst auf Dichte 2 (map/density.ts).
    await page.addInitScript((t) => { localStorage.setItem("tf-karte-dichte", "voll"); if (t === "dark") localStorage.setItem("tf-theme", "dark"); }, THEME);
    await page.goto("/?tab=karte");
    await expectFullDensity(page, 3);
    await shots(page, "handy");
  });
});

test.describe("Desktop 1440 × 900 @2", () => {
  test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, isMobile: false, hasTouch: false });
  test("Karte in voller Pixeldichte", async ({ page, player }) => {
    test.setTimeout(PREFIX ? 400_000 : 120_000); // Fotos in vielen Regionen; DPR 2–3 im kopflosen Chromium langsam
    void player;
    // Kopfloses Chromium zeichnet WebGL ohne Grafikkarte – dort deckelt die Karte sonst auf Dichte 2 (map/density.ts).
    await page.addInitScript((t) => { localStorage.setItem("tf-karte-dichte", "voll"); if (t === "dark") localStorage.setItem("tf-theme", "dark"); }, THEME);
    await page.goto("/?tab=karte");
    await expectFullDensity(page, 2);
    await shots(page, "desktop");
  });
});

/** Lange Aufgaben des Hauptthreads (ms) seit Seitenstart, gemessen per PerformanceObserver. */
async function longTasks(page: Page): Promise<number[]> {
  return page.evaluate(() => (window as unknown as { __tfLong?: number[] }).__tfLong ?? []);
}

test.describe("Leistung Desktop 1440 × 900 @2", () => {
  test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 2, isMobile: false, hasTouch: false });
  for (const dichte of ["standard", "voll"] as const) test(`Erstes Zeichnen, Zoom und Schwenken ohne lange Blockade des Hauptthreads (viele Objekte, Dichte ${dichte})`, async ({ page, player, seed }) => {
    test.setTimeout(240_000);
    void player;
    // Viele Objekte: 150 Wracks verstreut (Nester und Häfen der übrigen Tests sind ohnehin da).
    await seed.sql`insert into wreck (col, row, stahl, elektronik, created_at)
      select (random() * 80 + 5)::int, (random() * 50 + 5)::int, 10, 5, now() from generate_series(1, 150)`;
    await page.addInitScript((d) => {
      // standard: wie alle anderen Tests (kopfloses Chromium ohne Grafikkarte ⇒ Dichte 1); voll: Dichte 2 erzwungen
      if (d === "voll") localStorage.setItem("tf-karte-dichte", "voll");
      const w = window as unknown as { __tfLong: number[] };
      w.__tfLong = [];
      new PerformanceObserver((l) => { for (const e of l.getEntries()) w.__tfLong.push(Math.round(e.duration)); }).observe({ type: "longtask", buffered: true });
    }, dichte);
    const t0 = Date.now();
    await page.goto("/?tab=karte");
    await page.waitForFunction(() => typeof (window as unknown as { __tfMapView?: unknown }).__tfMapView === "function");
    await page.waitForTimeout(1500); // Gelände im Hintergrund fertig rechnen lassen
    const readyMs = Date.now() - t0;
    const first = await longTasks(page);
    const t1 = Date.now();
    for (const [lon, lat, s] of [[0, 50, 0.3], [5, 55, 0.8], [10, 56, 1.6], [12, 55.5, 2.5], [-5, 48, 1.2], [15, 40, 0.5], [25, 38, 1.0], [0, 50, 0.2]] as const) {
      await view(page, lon, lat, s);
    }
    const box = (await page.locator("canvas").first().boundingBox())!;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.mouse.down();
    for (let i = 0; i < 20; i++) await page.mouse.move(box.x + box.width / 2 - i * 20, box.y + box.height / 2 - i * 8);
    await page.mouse.up();
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, -240);
    await page.waitForTimeout(800);
    const opMs = Date.now() - t1;
    const later = (await longTasks(page)).slice(first.length);
    const msg = `Karte 2 Leistung (1440×900 @2, Dichte ${dichte}): Karte bereit nach ${readyMs} ms, lange Aufgaben beim Aufbau ${JSON.stringify(first)} ms; ` +
      `8 Ansichten + Schwenken + 6× Mausrad in ${opMs} ms, lange Aufgaben dabei ${JSON.stringify(later)} ms`;
    console.log(msg);
    test.info().annotations.push({ type: "leistung", description: msg });
    if (dichte === "voll") return; // nur Messwert: ohne Grafikkarte ist jedes Bild in voller Dichte teuer
    expect(Math.max(0, ...later), "keine Blockade > 1 s beim Zoomen/Schwenken").toBeLessThan(1000);
    expect(Math.max(0, ...first), "keine Blockade > 2,5 s beim ersten Zeichnen").toBeLessThan(2500);
  });
});
