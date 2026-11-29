// Gemeinsame Bausteine der End-to-End-Tests: Datenbankzugriff auf die Test-DB, Spieler samt Hafen anlegen
// (ohne Oberfläche, für Abläufe nach der Anmeldung), Konsolenfehler sammeln, Layout-Prüfung bei 390 px.
import { randomBytes } from "node:crypto";
import { test as base, expect, type Locator, type Page } from "@playwright/test";
import postgres from "postgres";
import Valkey from "iovalkey";
import { createDb } from "@tidefront/db";
import { chooseBase, register, type Engine } from "@tidefront/engine";
import { hexSteps } from "@tidefront/game-core";
import { COLS, ROWS, hexAtLonLat, hexCenter, hexDistanceKm, hexIndex, isCoast, nearestTradePort, seaRoute, terrainMap } from "@tidefront/world";
import { E2E } from "./env.ts";
import { foundingSpot } from "./game.ts";

export { expect };

type Sql = ReturnType<typeof postgres>;

export interface Seed {
  sql: Sql;
  engine: Engine;
}

export interface Player {
  id: number;
  name: string;
  password: string;
  baseId: number;
  col: number;
  row: number;
  /** Bei spawnNear "nest": das für diesen Test reservierte Nest der Stufe 1 neben dem Heimathafen. */
  nest: { id: number; col: number; row: number } | null;
}

/** Konsolenmeldungen, die kein Fehler der App sind (Grafiktreiber im kopflosen Chromium). */
const IGNORED = [/GL Driver Message/i, /WebGL/i, /GPU stall/i];

/** Eindeutiger, gültiger Spielername (3–24 Zeichen). */
export function uniqueName(prefix: string): string {
  return `${prefix} ${randomBytes(5).toString("hex")}`.slice(0, 24);
}

/** Freie Küstenfelder, nach Abstand zum Wunschort sortiert. */
async function freeCoastNear(sql: Sql, lon: number, lat: number): Promise<{ col: number; row: number }[]> {
  const taken = new Set<string>();
  for (const r of await sql`select col, row from base union all select col, row from nest union all select col, row from resource_field`) {
    taken.add(`${r.col},${r.row}`);
  }
  const t = terrainMap();
  const target = hexAtLonLat(lon, lat);
  const out: { col: number; row: number; d: number }[] = [];
  for (let row = 0; row < ROWS; row++) for (let col = 0; col < COLS; col++) {
    if (t[hexIndex(col, row)] !== "coast" || taken.has(`${col},${row}`)) continue;
    // Handelshäfen meiden: der Server ließe den Heimathafen dort zu (siehe 10-befunde.spec.ts), Lieferungen kämen sofort.
    if (nearestTradePort({ col, row }).distanceKm < 1) continue;
    out.push({ col, row, d: hexDistanceKm(target, { col, row }) });
  }
  return out.sort((a, b) => a.d - b.d);
}

/**
 * Wunschorte für neue Spieler: weit genug auseinander, damit sich Tests nicht stören, und nicht an den Orten der
 * Schnellwahl (die nutzt der Anmeldetest über die Oberfläche).
 */
const SPOTS: [number, number][] = [
  [-1.6, 47.2], [3.2, 51.3], [8.6, 53.9], [-8.4, 43.4], [-0.4, 39.5], [2.2, 41.4], [9.0, 44.4], [15.3, 40.6],
  [23.7, 37.9], [-6.3, 53.3], [-3.0, 56.0], [11.9, 57.7], [18.1, 59.3], [24.9, 60.2], [-66.1, 18.4], [-80.1, 25.8],
];
let spot = 0;

/** "founding": wie "spot", aber nur Hafenlagen, neben denen noch ein freies Gründungsfeld liegt (Außenposten, Radarposten, Seekabel). */
/** "nachbar": wie "spot", aber mit einem freien Küstenfeld in 170–260 km, per Schiff erreichbar (Zielhafen eines zweiten Spielers). */
export type SpawnNear = "spot" | "nest" | "field" | "founding" | "nachbar";

/** Abseits des Kartenrands (dort lässt sich die Karte nicht weit genug verschieben, um ein Feld frei anzutippen). */
export function awayFromEdge(h: { col: number; row: number }): boolean {
  return h.col >= 8 && h.col < COLS - 8 && h.row >= 8 && h.row < ROWS - 8;
}

/** Mindestabstand (Feldschritte) zwischen den Heimathäfen gleichzeitig laufender Tests: Gründungsfelder (3–7 Schritte),
 * Abstand zu fremden Häfen (4) und Spielraum – ein Test findet sein Umfeld so vor, wie er es angelegt hat. */
export const SPAWN_ZONE_STEPS = 12;

/**
 * Heimathafen atomar wählen und reservieren (ENTSCHEIDUNGEN-9, „Testplätze reservieren statt suchen“): unter
 * pg_advisory_xact_lock; der Hafen hält SPAWN_ZONE_STEPS Abstand zu den Häfen aller laufenden Tests, bei "nest" wird
 * das Nest für diesen Test reserviert (kein anderer laufender Test bekommt es), bei "founding" liegt ein freies
 * Gründungsfeld daneben. Reservierungen sind Missionszeilen ohne Spieler (Status e2e-reserviert, wie reserveField) und
 * werden nach dem Test gelöscht.
 */
async function claimSpawn(seed: Seed, playerId: number, name: string, near: SpawnNear): Promise<{ home: { col: number; row: number }; nest: { id: number; col: number; row: number } | null; reservations: number[] }> {
  return seed.sql.begin(async (tx) => {
    const q = tx as unknown as Sql;
    await tx`select pg_advisory_xact_lock(hashtext('e2e-spawn'))`;
    const busy = (await tx`select target_kind, target_col, target_row from mission where status = 'e2e-reserviert' and type = 'e2e' and target_kind in ('spawn', 'nest')`)
      .map((r) => ({ kind: r.target_kind as string, col: r.target_col as number, row: r.target_row as number }));
    const homes = busy.filter((b) => b.kind === "spawn");
    const free = (h: { col: number; row: number }) => homes.every((b) => hexSteps(b, h) >= SPAWN_ZONE_STEPS);
    const points: { lon: number; lat: number; nest?: { id: number; col: number; row: number } }[] = [];
    if (near === "nest") {
      const nests = (await tx`select id, col, row from nest where level = 1 and defeated_at is null`)
        .map((n) => ({ id: n.id as number, col: n.col as number, row: n.row as number }))
        .filter((n) => awayFromEdge(n) && free(n) && !busy.some((b) => b.kind === "nest" && b.col === n.col && b.row === n.row));
      for (const n of shuffle(nests).slice(0, 6)) { const c = hexCenter(n.col, n.row); points.push({ lon: c.lon, lat: c.lat, nest: n }); }
    } else if (near === "field") {
      const rows = await until(async () => {
        const r = await q`select col, row from resource_field where tier = 1 and player_id is null`;
        return r.length > 0 ? r : null;
      }, "Rohstofffelder angelegt");
      for (const f of shuffle(rows.map((r) => ({ col: r.col as number, row: r.row as number })).filter((f) => awayFromEdge(f) && free(f))).slice(0, 6)) {
        const c = hexCenter(f.col, f.row);
        points.push({ lon: c.lon, lat: c.lat });
      }
    } else {
      const spots = SPOTS.filter(([lon, lat]) => awayFromEdge(hexAtLonLat(lon, lat)));
      const first = spot++ + Math.floor(Math.random() * spots.length);
      for (let i = 0; i < spots.length; i++) { const [lon, lat] = spots[(first + i) % spots.length]; points.push({ lon, lat }); }
    }
    for (const pt of points) {
      for (const h of (await freeCoastNear(q, pt.lon, pt.lat)).filter(free).slice(0, 40)) {
        if (near === "founding" && !(await foundingSpot(q, h).then(() => true, () => false))) continue;
        if (near === "nachbar" && !(await neighborCoast(q, h))) continue;
        const res = await chooseBase(seed.engine, playerId, `e2e-${name}-${h.col}-${h.row}`, {
          col: h.col, row: h.row, name: `Hafen ${name.slice(4)}`, nightShieldStartHour: null, tzOffsetMinutes: E2E.tzOffsetMinutes,
        });
        if (!res.ok) continue;
        const ids: number[] = [];
        const reserve = async (kind: string, at: { col: number; row: number }) => {
          const [m] = await tx`insert into mission (player_id, base_id, type, target_kind, target_col, target_row, plan, status, arrive_at)
            values (null, null, 'e2e', ${kind}, ${at.col}, ${at.row}, '{}'::jsonb, 'e2e-reserviert', now() + interval '1 day') returning id`;
          ids.push(m.id as number);
        };
        await reserve("spawn", h);
        if (pt.nest) await reserve("nest", pt.nest);
        return { home: { col: h.col, row: h.row }, nest: pt.nest ?? null, reservations: ids };
      }
    }
    throw new Error(`kein freies Küstenfeld gefunden (${near}, ${homes.length} laufende Tests)`);
  }) as Promise<{ home: { col: number; row: number }; nest: { id: number; col: number; row: number } | null; reservations: number[] }>;
}

/** Freies Küstenfeld 170–260 km von `h`, abseits des Kartenrands und der Handelshäfen, per Seeweg ganz erreichbar? */
async function neighborCoast(sql: Sql, h: { col: number; row: number }): Promise<boolean> {
  const taken = new Set((await sql`select col, row from base union all select col, row from nest union all select col, row from resource_field`).map((r) => `${r.col},${r.row}`));
  const t = terrainMap();
  for (let row = Math.max(0, h.row - 6); row <= Math.min(ROWS - 1, h.row + 6); row++) for (let col = Math.max(0, h.col - 6); col <= Math.min(COLS - 1, h.col + 6); col++) {
    const c = { col, row };
    if (t[hexIndex(col, row)] !== "coast" || !isCoast(col, row) || taken.has(`${col},${row}`) || !awayFromEdge(c)) continue;
    const d = hexDistanceKm(h, c);
    if (d < 170 || d > 260 || nearestTradePort(c).distanceKm < 1) continue;
    if (!seaRoute(h, c).partial) return true;
  }
  return false;
}

function shuffle<T>(a: T[]): T[] {
  const out = [...a];
  for (let i = out.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [out[i], out[j]] = [out[j], out[i]]; }
  return out;
}

export const test = base.extend<{ player: Player; consoleErrors: string[]; spawnNear: SpawnNear }, { seed: Seed }>({
  spawnNear: ["spot", { option: true }],

  seed: [async ({}, use) => {
    const { db, client } = createDb(E2E.databaseUrl, 3);
    const engine: Engine = { db, notify: () => {}, log: () => {} };
    await use({ sql: client, engine });
    await client.end();
  }, { scope: "worker" }],

  // Jede Seite: Konsolenfehler und unbehandelte Ausnahmen sammeln; am Ende muss die Liste leer sein.
  consoleErrors: [async ({ page }, use, testInfo) => {
    const errors: string[] = [];
    page.on("console", (m) => {
      if (m.type() !== "error") return;
      const t = m.text();
      if (IGNORED.some((re) => re.test(t))) return;
      errors.push(`console.error: ${t}`);
    });
    page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
    await use(errors);
    if (!testInfo.annotations.some((a) => a.type === "console-errors-allowed")) {
      expect(errors, "keine Konsolenfehler").toEqual([]);
    }
  }, { auto: true }],

  // Spieler mit Heimathafen direkt in der Test-DB (über die Engine, ohne Ratenbegrenzung der Anmeldung),
  // angemeldet per Sitzungs-Cookie; Begrüßung als gesehen markiert.
  player: async ({ seed, context, spawnNear }, use) => {
    const name = uniqueName("Kpt");
    const password = "e2e-geheim-123";
    const r = await register(seed.engine.db, { inviteCode: E2E.invite, name, password });
    const claim = await claimSpawn(seed, r.playerId, name, spawnNear);
    const [b] = await seed.sql`select id from base where player_id = ${r.playerId} and is_home`;
    await context.addCookies([{ name: "tf_session", value: r.token, url: E2E.webUrl }]);
    // Push-Frage nach dem ersten Bau (UX 0.43) gilt als gestellt; der eigene Test entfernt die Marke wieder.
    await context.addInitScript(() => { localStorage.setItem("tf-welcome-v1", "1"); localStorage.setItem("tf-push-asked", "e2e"); });
    await use({ id: r.playerId, name, password, baseId: b.id as number, ...claim.home, nest: claim.nest });
    await seed.sql`delete from mission where id in ${seed.sql(claim.reservations)}`;
  },
});

/**
 * Bildschirm prüfen: kein waagerechtes Überlaufen bei Handybreite. Geprüft werden das Dokument und der
 * Hauptbereich (der waagerechten Überlauf abschneidet, sonst bliebe er unsichtbar) sowie offene Blätter/Dialoge.
 */
export async function expectNoHorizontalOverflow(page: Page, label: string, opts: { soft?: boolean } = {}): Promise<void> {
  await page.waitForLoadState("networkidle").catch(() => {});
  const res = await page.evaluate(() => {
    const vw = window.innerWidth;
    const out: string[] = [];
    const de = document.documentElement;
    if (de.scrollWidth > vw + 1) out.push(`document ${de.scrollWidth} > ${vw}`);
    if (document.body.scrollWidth > vw + 1) out.push(`body ${document.body.scrollWidth} > ${vw}`);
    for (const el of Array.from(document.querySelectorAll<HTMLElement>("main, [role=dialog]"))) {
      const cs = getComputedStyle(el);
      if (cs.display === "none" || cs.visibility === "hidden") continue;
      if (el.scrollWidth > el.clientWidth + 1 && cs.overflowX !== "auto" && cs.overflowX !== "scroll") {
        out.push(`${el.tagName.toLowerCase()}${el.getAttribute("role") ? `[role=${el.getAttribute("role")}]` : ""} ${el.scrollWidth} > ${el.clientWidth}`);
      }
      // Sichtbare Kinder, die rechts aus dem Bildschirm ragen (ohne waagerechte Schiebeleisten).
      for (const c of Array.from(el.querySelectorAll<HTMLElement>("*"))) {
        const r = c.getBoundingClientRect();
        if (r.width === 0 || r.height === 0 || r.right <= vw + 1) continue;
        let scroller = false;
        for (let p = c.parentElement; p && p !== el.parentElement; p = p.parentElement) {
          const o = getComputedStyle(p).overflowX;
          if (o === "auto" || o === "scroll") { scroller = true; break; }
        }
        if (scroller || getComputedStyle(c).position === "fixed") continue;
        out.push(`ragt heraus: <${c.tagName.toLowerCase()} class="${(c.className as unknown as string).toString().slice(0, 60)}"> right=${Math.round(r.right)} text="${(c.textContent ?? "").trim().slice(0, 40)}"`);
        if (out.length > 8) break;
      }
    }
    return { vw, out };
  });
  (opts.soft ? expect.soft : expect)(res.out, `${label}: kein waagerechtes Überlaufen bei ${res.vw} px`).toEqual([]);
}

/** Wartet, bis die Bedingung (z. B. eine DB-Abfrage) wahr ist. */
export async function until<T>(fn: () => Promise<T | null | undefined | false>, what: string, timeoutMs = 20000): Promise<T> {
  const end = Date.now() + timeoutMs;
  for (;;) {
    const v = await fn();
    if (v) return v;
    if (Date.now() > end) throw new Error(`Zeitüberschreitung: ${what}`);
    await new Promise((r) => setTimeout(r, 250));
  }
}

/**
 * Feld auf der Pixi-Karte antippen. Die Karte zeichnet ins Canvas; Ziel ist deshalb eine Pixelposition. Die Karte ist
 * bereit, sobald ihr Entwicklungs-Haken (map/view-hook.ts, nur vite dev/E2E) steht; er schiebt das Feld in die freie
 * Mitte (oben liegen Wetter- und Zoomknöpfe, unten das Infoblatt) und nennt seine Bildschirmposition – kein Ziehen,
 * kein Schätzen des Maßstabs, keine festen Wartezeiten. Öffnet das Tippen die Auswahlliste eines Stapels, wird dort das
 * Ziel (bzw. das erste Feld) gewählt. Geprüft wird über die angezeigte Feldnummer („Feld c/r“).
 * `center` und `opts` bleiben für ältere Aufrufer (früher Startpunkt der Schätzung).
 */
export async function tapHex(page: Page, center: { col: number; row: number }, target: { col: number; row: number }, opts: { scale?: number } = {}): Promise<void> {
  void center; void opts;
  const canvas = page.locator("main canvas").first();
  await expect(canvas).toBeVisible();
  await page.waitForFunction(() => typeof (window as unknown as { __tfMapAim?: unknown }).__tfMapAim === "function");
  const want = `Feld ${target.col}/${target.row}`;
  const line = page.getByText(/Feld \d+\/\d+/).first();
  const stack = page.getByTestId("map-stapel");
  let last = "";
  for (let i = 0; i < 4; i++) {
    const box = (await canvas.boundingBox())!;
    // Erst die freie Mitte, dann andere Stellen: ein Schiffssymbol oder Etikett über dem Feld fängt den Tipp sonst ab.
    const [fx, fy] = [[0.5, 0.4], [0.4, 0.35], [0.6, 0.45], [0.5, 0.3]][i];
    const at = await page.evaluate(([c, r, x, y]) => (window as unknown as { __tfMapAim: (c: number, r: number, x: number, y: number) => { x: number; y: number } }).__tfMapAim(c, r, x, y), [target.col, target.row, fx, fy] as const);
    await page.mouse.click(box.x + at.x, box.y + at.y);
    try {
      // Mehrere Zeichen dicht beieinander bilden einen Stapel – Tippen öffnet eine Auswahlliste.
      await expect(line.or(stack).first()).toBeVisible({ timeout: 3000 });
      if (await stack.isVisible()) {
        const exact = stack.locator(`button[data-hex="${target.col},${target.row}"]`);
        await ((await exact.count()) > 0 ? exact.first() : stack.locator("button[data-hex]").first()).click();
      }
      await expect(line).toHaveText(new RegExp(`${want}(?!\\d)`), { timeout: 3000 });
      return;
    } catch {
      last = (await line.textContent().catch(() => null)) ?? "(kein Feldblatt)";
    }
    const close = page.locator("main").getByRole("button", { name: "Schließen", exact: true });
    if (await close.isVisible()) {
      await close.click();
      await expect(close).toBeHidden();
    }
  }
  throw new Error(`${want} nicht getroffen (zuletzt: ${last})`);
}

/**
 * Nach einem Tipp auf die Karte: Liegen dort mehrere Zeichen dicht beieinander (auch Häfen früherer Tests), öffnet die
 * Ruhige Karte erst die Auswahlliste des Stapels – dann den ersten Eintrag wählen. Wartet, bis `ready` (z. B. das
 * Feldblatt) sichtbar ist.
 */
export async function pickFromStack(page: Page, ready: Locator): Promise<void> {
  const stack = page.getByTestId("map-stapel");
  await expect(ready.or(stack).first()).toBeVisible();
  if (await stack.isVisible()) await stack.locator("button[data-hex]").first().click();
  await expect(ready).toBeVisible();
}

/** Navigationsumbau: Gebäude, Bauhof und Hafen-Kopf liegen unter Basis → Hafen (Startseite ist Basis → Lage). */
export async function openHafen(page: Page): Promise<void> {
  await page.getByRole("tablist", { name: "Basis" }).getByRole("tab", { name: /^Hafen/ }).click();
  await expect(page.getByRole("tablist", { name: "Basis" }).getByRole("tab", { name: /^Hafen/ })).toHaveAttribute("aria-selected", "true");
}

/** Ratenbegrenzung (Anmeldung, Registrierung) der Test-Instanz zurücksetzen, damit wiederholte Läufe nicht anstoßen. */
export async function resetRateLimits(): Promise<void> {
  const v = new Valkey(E2E.valkeyUrl, { lazyConnect: true, maxRetriesPerRequest: 1 });
  await v.connect();
  const keys = await v.keys("tf:rl:*");
  if (keys.length > 0) await v.del(...keys);
  v.disconnect();
}
