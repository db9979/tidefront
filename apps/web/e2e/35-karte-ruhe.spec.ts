// Ruhige Karte: Windfahnen dezent (jedes zweite Feld, erst ab einer Zoomstufe), Konvois auf derselben Strecke gebündelt
// („×4“ an der vordersten Position), Zeichen dicht beieinander als Stapel mit Zahl (Tipp: Auswahlliste), Sicht- und
// Reichweitenkreise nur für das Ausgewählte. Szene direkt in der Datenbank: Nest neben dem Hafen, zwei Verbände (Schiff,
// Flugzeug) kurz vor dem Nest, vier Börsenkonvois vom nächsten Handelshafen. Mit TF_RUHE_SHOTS=<vorher|nachher>
// entstehen Bildschirmfotos (390 px, hell und dunkel) unter TF_RUHE_DIR (Vorgabe /tmp/tf-karte-ruhe).
import { mkdirSync } from "node:fs";
import type { Page } from "@playwright/test";
import type postgres from "postgres";
import { hexAtXY, hexCenter, hexDistanceKm, isTradePortHex, nearestTradePortBySea, seaRoute, terrainAt } from "@tidefront/world";
import { awayFromEdge, expect, test, type Player } from "./fixtures.ts";

type Sql = ReturnType<typeof postgres>;
type Hex = { col: number; row: number };
const H = 3600_000;
const SHOTS = process.env.TF_RUHE_SHOTS ?? null;
const DIR = process.env.TF_RUHE_DIR ?? "/tmp/tf-karte-ruhe";

async function busy(sql: Sql): Promise<Set<string>> {
  const rows = await sql`select col, row from nest union all select col, row from base union all select col, row from resource_field`;
  return new Set(rows.map((r) => `${r.col},${r.row}`));
}

/** Freies Feld 80–200 km vom Hafen mit Seeweg (für das Nest); bevorzugt offene See (Zeichen in der Feldmitte). */
function nestSpot(home: Hex, taken: Set<string>): Hex | null {
  let coast: Hex | null = null;
  for (let dr = -3; dr <= 3; dr++) for (let dc = -3; dc <= 3; dc++) {
    const h = { col: home.col + dc, row: home.row + dr };
    const t = terrainAt(h.col, h.row);
    if (!awayFromEdge(h) || (t !== "sea" && t !== "coast") || taken.has(`${h.col},${h.row}`) || isTradePortHex(h.col, h.row)) continue;
    const d = hexDistanceKm(home, h);
    if (d < 80 || d > 200 || seaRoute(home, h).partial) continue;
    if (t === "sea") return h;
    coast ??= h;
  }
  return coast;
}

/** Verband kurz vor dem Ziel (Anteil `done` der Hinfahrt zurückgelegt). */
async function mission(sql: Sql, p: Player, target: Hex, units: Record<string, number>, done: number): Promise<number> {
  const home = { col: p.col, row: p.row };
  const r = seaRoute(home, target);
  const now = Date.now();
  const travel = 4 * H;
  const depart = now - done * travel;
  const plan = { units, departAtMs: depart, travelSeconds: travel / 1000, route: { hexes: r.hexes.map(([c, w]) => [c, w]), km: r.km } };
  const [m] = await sql`insert into mission (player_id, base_id, type, target_kind, target_col, target_row, plan, status, arrive_at, return_at)
    values (${p.id}, ${p.baseId}, 'aufklaerung', 'hex', ${target.col}, ${target.row}, ${JSON.stringify(plan)}::jsonb, 'outbound',
      ${new Date(depart + travel).toISOString()}::timestamptz, ${new Date(depart + 2 * travel).toISOString()}::timestamptz) returning id`;
  return m.id as number;
}

/** Vier Börsenkonvois vom nächsten Handelshafen zum Hafen, gestaffelt (gleiche Strecke, gleiche Richtung). */
async function convoys(sql: Sql, p: Player, n = 4): Promise<number[]> {
  const port = nearestTradePortBySea(p);
  const now = Date.now();
  const ids: number[] = [];
  for (let i = 0; i < n; i++) {
    const depart = now - (0.5 + i * 0.7) * H;
    const [c] = await sql`insert into convoy (kind, sender_id, recipient_id, recipient_base_id, from_col, from_row, to_col, to_row, cargo, depart_at, arrive_at)
      values ('boerse', null, ${p.id}, ${p.baseId}, ${port.col}, ${port.row}, ${p.col}, ${p.row}, ${JSON.stringify({ stahl: 100 + i })}::jsonb,
        ${new Date(depart).toISOString()}, ${new Date(depart + 5 * H).toISOString()}) returning id`;
    ids.push(c.id as number);
  }
  return ids;
}

async function scene(sql: Sql, p: Player): Promise<{ nest: Hex; nestId: number; missions: number[]; convoys: number[] }> {
  const home = { col: p.col, row: p.row };
  const nest = nestSpot(home, await busy(sql));
  test.skip(!nest, "kein freies Feld für das Nest neben diesem Hafen");
  const [n] = await sql`insert into nest (col, row, level) values (${nest!.col}, ${nest!.row}, 3) returning id`;
  const missions = [await mission(sql, p, nest!, { korvette: 2 }, 0.97), await mission(sql, p, nest!, { abfangjaeger: 2 }, 0.98)];
  return { nest: nest!, nestId: n.id as number, missions, convoys: await convoys(sql, p) };
}

async function cleanup(sql: Sql, p: Player, s: { nestId: number; convoys: number[] }): Promise<void> {
  await sql`delete from mission where player_id = ${p.id}`;
  await sql`delete from convoy where id in ${sql(s.convoys)}`;
  await sql`delete from nest where id = ${s.nestId}`;
}

async function view(page: Page, at: Hex, scale: number): Promise<void> {
  await page.waitForFunction(() => typeof (window as unknown as { __tfMapView?: unknown }).__tfMapView === "function");
  const c = hexCenter(at.col, at.row);
  await page.evaluate(([lo, la, s]) => (window as unknown as { __tfMapView: (a: number, b: number, c: number) => unknown }).__tfMapView(lo, la, s), [c.lon, c.lat, scale] as const);
  await page.waitForTimeout(1500);
}

test.describe("Bildschirmfotos 390 px", () => {
  test.use({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  for (const theme of ["hell", "dunkel"] as const) {
    test(`volle Karte ${theme}`, async ({ page, player, seed }) => {
      test.skip(!SHOTS, "nur mit TF_RUHE_SHOTS");
      test.setTimeout(180_000);
      mkdirSync(DIR, { recursive: true });
      await page.addInitScript((t) => { localStorage.setItem("tf-wetter", "an"); localStorage.setItem("tf-theme", t === "dunkel" ? "dark" : "light"); }, theme);
      const s = await scene(seed.sql, player);
      try {
        await page.goto("/?tab=karte");
        const home = { col: player.col, row: player.row };
        const mid = { col: Math.round((home.col + s.nest.col) / 2), row: Math.round((home.row + s.nest.row) / 2) };
        for (const scale of [0.45, 0.8]) {
          await view(page, mid, scale);
          await page.screenshot({ path: `${DIR}/${SHOTS}-${theme}-${scale}.png` });
        }
        // Konvoistrecke: zwischen Handelshafen und Hafen
        const port = nearestTradePortBySea(player);
        await view(page, { col: Math.round((home.col * 2 + port.col) / 3), row: Math.round((home.row * 2 + port.row) / 3) }, 0.5);
        await page.screenshot({ path: `${DIR}/${SHOTS}-${theme}-strecke.png` });
        // Nachher: Auswahlliste am Stapel des Nests
        await view(page, s.nest, 0.6);
        const g = (await probe(page)).stacks.find((x) => x.keys.includes(`nest:${s.nest.col},${s.nest.row}`));
        if (g) {
          const at = await screenOf(page, g.x, g.y);
          await page.mouse.click(at.x, at.y);
          await page.waitForTimeout(500);
          await page.screenshot({ path: `${DIR}/${SHOTS}-${theme}-stapel.png` });
          // Gewählter Verband: kräftige Strecke und Bordsicht nur für ihn
          await page.getByTestId("map-stapel").getByRole("button", { name: /Eigener Verband/ }).click();
          await page.waitForTimeout(1500);
          await page.screenshot({ path: `${DIR}/${SHOTS}-${theme}-auswahl.png` });
        }
        // Hafen direkt neben einem Handelshafen: Namensschilder weichen aus, Chip verdeckt den Hafen nicht.
        const taken = await busy(seed.sql);
        let spot: Hex | null = null;
        for (let dr = -1; dr <= 1 && !spot; dr++) for (let dc = -1; dc <= 1 && !spot; dc++) {
          const h = { col: port.col + dc, row: port.row + dr };
          if ((dc || dr) && terrainAt(h.col, h.row) === "coast" && !taken.has(`${h.col},${h.row}`) && !isTradePortHex(h.col, h.row)) spot = h;
        }
        if (spot) {
          await seed.sql`update base set col = ${spot.col}, row = ${spot.row} where id = ${player.baseId}`;
          await page.goto("/?tab=karte");
          await view(page, spot, 0.8);
          await view(page, spot, 0.8); // nach dem Zentrieren der Karte auf den Hafen erneut
          await page.screenshot({ path: `${DIR}/${SHOTS}-${theme}-handelshafen.png` });
        }
      } finally {
        await seed.sql`update base set col = ${player.col}, row = ${player.row} where id = ${player.baseId}`;
        await cleanup(seed.sql, player, s);
      }
    });
  }
});

type StackProbe = { lead: string; keys: string[]; count: number; x: number; y: number; visible: boolean };
type ShipProbe = { key: number; x: number; y: number; visible: boolean };
async function probe(page: Page): Promise<{ stacks: StackProbe[]; ships: ShipProbe[] }> {
  await page.waitForFunction(() => typeof (window as unknown as { __tfMapProbe?: unknown }).__tfMapProbe === "object");
  return page.evaluate(() => {
    const p = (window as unknown as { __tfMapProbe: { stacks: () => unknown; ships: () => unknown } }).__tfMapProbe;
    return { stacks: p.stacks(), ships: p.ships() } as { stacks: StackProbe[]; ships: ShipProbe[] };
  });
}

/** Bildschirmlage (Seite) eines Weltpunkts der Karte. */
async function screenOf(page: Page, x: number, y: number): Promise<{ x: number; y: number }> {
  const box = (await page.locator("main canvas").first().boundingBox())!;
  const p = await page.evaluate(([wx, wy]) => {
    const w = (window as unknown as { __tfMapApp: { stage: { children: { x: number; y: number; scale: { x: number } }[] } } }).__tfMapApp.stage.children[0];
    return { x: wx * w.scale.x + w.x, y: wy * w.scale.x + w.y };
  }, [x, y] as const);
  return { x: box.x + p.x, y: box.y + p.y };
}

/** Stapel mit dem Bündel der eigenen Konvois (Schlüssel: kleinste ID). */
const bundleOf = (pr: { stacks: StackProbe[] }, ids: number[]) => pr.stacks.find((g) => g.keys.includes(`konvoi:${Math.min(...ids)}`));

test("Ruhige Karte: Nest mit Verbänden als Stapel, Konvois gebündelt, nah nur echte Überdeckung", async ({ page, player, seed }) => {
  test.slow();
  const s = await scene(seed.sql, player);
  try {
    await page.goto("/?tab=karte");
    await view(page, s.nest, 0.45);
    const nestKey = `nest:${s.nest.col},${s.nest.row}`;
    const keys = s.missions.map((id) => `verband:${id * 2}`);
    let pr = await probe(page);
    // Stapel mit Nest und beiden Verbänden (Anführer: das Nest – oder ein wichtigeres Zeichen daneben, z. B. ein Hafen).
    const nestStack = (p: { stacks: StackProbe[] }) => p.stacks.find((g) => g.keys.includes(nestKey));
    await expect.poll(async () => { pr = await probe(page); return nestStack(pr)?.keys ?? []; }, { timeout: 10_000 })
      .toEqual(expect.arrayContaining([nestKey, ...keys]));
    const stack = nestStack(pr)!;
    expect(stack.visible, "Chip am Stapel sichtbar").toBe(true);
    for (const k of s.missions) expect(pr.ships.find((x) => x.key === k * 2)?.visible, `Verband ${k} gestapelt`).toBe(false);
    // Vier Börsenkonvois auf derselben Strecke: ein Zeichen (Bündel) mit vier Einträgen.
    const bundle = bundleOf(pr, s.convoys);
    expect(bundle, "Konvoibündel").toBeTruthy();
    expect(bundle!.count).toBeGreaterThanOrEqual(4);
    const all = pr.stacks.flatMap((g) => g.keys);
    expect(s.convoys.filter((id) => all.includes(`konvoi:${id}`)), "ein Zeichen für alle vier").toHaveLength(1);

    // Tippen auf den Stapel: Auswahlliste; Eintrag „Luftverband“ öffnet das Missionsblatt (Hinflug).
    const at = await screenOf(page, stack.x, stack.y);
    await page.mouse.click(at.x, at.y);
    const list = page.getByTestId("map-stapel");
    await expect(list).toBeVisible();
    await expect(list.getByRole("button", { name: /Piratennest Stufe 3/ })).toBeVisible();
    await expect(list.getByRole("button", { name: /Eigener Verband · Hinfahrt/ })).toBeVisible();
    await list.getByRole("button", { name: /Eigener Luftverband · Hinflug/ }).click();
    await expect(list).toBeHidden();
    await expect(page.getByText(/· Hinflug/).first()).toBeVisible();
    // Der gewählte Verband führt seinen Stapel: sein Zeichen ist sichtbar.
    await expect.poll(async () => (await probe(page)).ships.find((x) => x.key === s.missions[1] * 2)?.visible, { timeout: 10_000 }).toBe(true);
    await page.locator("main").getByRole("button", { name: "Schließen", exact: true }).click();

    // Konvoibündel antippen: Liste der vier Konvois, ein Eintrag wählt das Feld (Infoblatt mit dem Konvoi).
    const b0 = bundleOf(await probe(page), s.convoys)!;
    await view(page, hexAtXY(b0.x, b0.y), 0.45); // Bündel in die Kartenmitte (nicht unter die Knopfleiste)
    pr = await probe(page);
    const b = bundleOf(pr, s.convoys)!;
    const bt = await screenOf(page, b.x, b.y);
    await page.mouse.click(bt.x, bt.y);
    await expect(list).toBeVisible();
    await expect(list.getByRole("button", { name: /Eigener Konvoi · Ankunft in/ })).toHaveCount(4);
    await list.getByRole("button", { name: /Eigener Konvoi/ }).first().click();
    await expect(page.getByText(/Feld \d+\/\d+/).first()).toBeVisible();
    await page.locator("main").getByRole("button", { name: "Schließen", exact: true }).click();

    // Nah herangezoomt: gestapelt bleibt nur, was sich wirklich überdeckt (unter 20 px vom Anführer), der Rest einzeln.
    await view(page, s.nest, 2.2);
    await page.waitForTimeout(1500);
    pr = await probe(page);
    const near = pr.stacks.find((g) => g.keys.includes(nestKey));
    for (const k of s.missions) {
      const ship = pr.ships.find((x) => x.key === k * 2)!;
      const inStack = !!near?.keys.includes(`verband:${k * 2}`);
      if (inStack) expect(Math.hypot(ship.x - near!.x, ship.y - near!.y) * 2.2, `Verband ${k} überdeckt den Anführer`).toBeLessThan(20);
      else expect(ship.visible, `Verband ${k} einzeln`).toBe(true);
    }
  } finally {
    await cleanup(seed.sql, player, s);
  }
});

test("Ruhige Karte: Schalter „Alle Reichweiten“ standardmäßig aus", async ({ page, player }) => {
  void player; // angemeldet
  await page.goto("/?tab=karte");
  await page.getByTestId("map-ebenen").click();
  const sw = page.getByRole("switch", { name: "Alle Reichweiten (sonst nur Auswahl)" });
  if (await sw.count()) await expect(sw).toHaveAttribute("aria-checked", "false");
});

test("Ruhige Karte: Hafen neben einem Handelshafen – Namensschilder überlappen nicht, eigenes bleibt sichtbar", async ({ page, player, seed }) => {
  const port = nearestTradePortBySea(player);
  const taken = await busy(seed.sql);
  let spot: Hex | null = null;
  for (let dr = -1; dr <= 1 && !spot; dr++) for (let dc = -1; dc <= 1 && !spot; dc++) {
    const h = { col: port.col + dc, row: port.row + dr };
    if ((dc || dr) && terrainAt(h.col, h.row) === "coast" && !taken.has(`${h.col},${h.row}`) && !isTradePortHex(h.col, h.row)) spot = h;
  }
  test.skip(!spot, "kein freies Küstenfeld neben dem Handelshafen");
  const [b] = await seed.sql`select name from base where id = ${player.baseId}`;
  await seed.sql`update base set col = ${spot!.col}, row = ${spot!.row} where id = ${player.baseId}`;
  try {
    await page.goto("/?tab=karte");
    for (const scale of [0.6, 0.9, 1.3]) {
      await view(page, spot!, scale);
      const tags = await page.evaluate((own) => {
        type Node = { children?: Node[]; text?: string; parent: Node; visible: boolean; alpha: number; getBounds: () => { x: number; y: number; width: number; height: number } };
        const app = (window as unknown as { __tfMapApp: { stage: Node } }).__tfMapApp;
        const out: { text: string; x0: number; y0: number; x1: number; y1: number }[] = [];
        const shown = (n: Node | null): boolean => !n || (n.visible && n.alpha > 0.05 && shown(n.parent));
        const walk = (n: Node) => {
          if (typeof n.text === "string" && /^[A-ZÄÖÜ0-9 ]{4,}$/.test(n.text) && n.parent && shown(n.parent)) {
            const r = n.parent.getBounds();
            if (r.width > 0 && r.width < 400) out.push({ text: n.text, x0: r.x, y0: r.y, x1: r.x + r.width, y1: r.y + r.height });
          }
          for (const c of n.children ?? []) walk(c);
        };
        walk(app.stage);
        return { own: out.find((t) => t.text === own.toUpperCase()) ?? null, all: out };
      }, b.name as string);
      expect(tags.own, `eigenes Namensschild sichtbar (${scale})`).toBeTruthy();
      const o = tags.own!;
      const hit = tags.all.filter((t) => t !== o && t.text !== o.text && t.x0 < o.x1 - 1 && t.x1 > o.x0 + 1 && t.y0 < o.y1 - 1 && t.y1 > o.y0 + 1);
      expect(hit.map((t) => t.text), `kein Schild über dem eigenen (${scale})`).toEqual([]);
    }
  } finally {
    await seed.sql`update base set col = ${player.col}, row = ${player.row} where id = ${player.baseId}`;
  }
});
