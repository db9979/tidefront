// „Alles andere“ (ENTSCHEIDUNGEN-8.md): Lage → „Spieler ohne Allianz – einladen“ mit Einladen-Knopf, Missionsplanung mit
// schon gewähltem Ziel (Art eingeklappt, Schnellwahl, aufklappbar), Rückkehrkarte mit Gezeit-Zeile, Vertragsangebot
// eines verbundenen Spielers „zählt nicht für Erfolge“. Handy 390 px ohne waagerechte Überbreite.
import { chooseBase, createAlliance, invitePlayer, register, requestJoin } from "@tidefront/engine";
import { hexDistanceKm } from "@tidefront/world";
import { E2E } from "./env.ts";
import { awayFromEdge, expect, expectNoHorizontalOverflow, tapHex, test, uniqueName, type Player, type Seed } from "./fixtures.ts";
import { foundingSpot, setBuildings, setUnits } from "./game.ts";

const HOUR = 3_600_000;
const DONE_1_TO_5 = { kraftwerk: 1, stahlwerk: 1, raffinerie: 1, versorgungshof: 1, kommandozentrale: 1, kaserne: 1 };

/** Zweiter Mensch mit Hafen neben dem Spieler, seit zwei Tagen angemeldet, gerade gesehen. */
async function neighbour(seed: Seed, player: Player): Promise<{ id: number; name: string }> {
  const name = uniqueName("Nbr");
  const r = await register(seed.engine.db, { inviteCode: E2E.invite, name, password: "e2e-geheim-123" });
  const spot = await foundingSpot(seed.sql, player, Infinity, true);
  const res = await chooseBase(seed.engine, r.playerId, `e2e-${name}`, { ...spot, name: `Hafen ${name.slice(4)}`, nightShieldStartHour: null, tzOffsetMinutes: 60 });
  expect(res.ok, JSON.stringify(res)).toBe(true);
  // Zuletzt gesehen in der Zukunft: steht vor den Spielern paralleler Tests.
  await seed.sql`update player set created_at = now() - interval '2 days', last_seen_at = now() + interval '1 hour' where id = ${r.playerId}`;
  return { id: r.playerId, name };
}

test.describe("Handy 390 × 844", () => {
  test.use({ viewport: { width: 390, height: 844 }, spawnNear: "founding" });

  test("Lage: Spieler ohne Allianz einladen (Führung mit freien Plätzen)", async ({ page, player, seed }) => {
    await setBuildings(seed.sql, player.baseId, DONE_1_TO_5); // kein Neuling mehr
    const other = await neighbour(seed, player);
    const a = await createAlliance(seed.engine, player.id, { name: uniqueName("Bund").slice(0, 20), tag: `E${player.id % 1000}` });
    expect(a.ok, JSON.stringify(a)).toBe(true);
    await page.goto("/");
    const box = page.getByTestId("lage-invite");
    await expect(box).toBeVisible();
    await expect(box).toContainText("Spieler ohne Allianz – einladen");
    const row = box.getByRole("listitem").filter({ hasText: other.name });
    await expect(row).toBeVisible();
    await expectNoHorizontalOverflow(page, "Lage · Spieler einladen");
    await row.getByRole("button", { name: "Einladen" }).click();
    await expect(box.getByRole("listitem").filter({ hasText: other.name })).toHaveCount(0);
    const [inv] = await seed.sql`select kind from alliance_request where player_id = ${other.id} and alliance_id = ${(a as { allianceId: number }).allianceId}`;
    expect(inv?.kind).toBe("einladung");
  });

  test("Missionsplanung vom Nest: Art eingeklappt mit Schnellwahl, über „Ändern“ aufklappbar", async ({ page, player, seed }) => {
    await setBuildings(seed.sql, player.baseId, { werft: 3, kommandozentrale: 4, hafenkommandantur: 4 });
    await setUnits(seed.sql, player.baseId, { korvette: 2 });
    const nests = await seed.sql`select id, col, row from nest where defeated_at is null`;
    const nest = nests.map((n) => ({ col: n.col as number, row: n.row as number, d: hexDistanceKm(player, { col: n.col as number, row: n.row as number }) }))
      .filter(awayFromEdge).sort((x, y) => x.d - y.d)[0];
    await page.goto("/");
    await page.getByRole("navigation").getByRole("button", { name: "Karte" }).click();
    await tapHex(page, player, nest);
    await page.getByRole("button", { name: "Planen", exact: true }).click();
    await expect(page.getByRole("heading", { name: "Mission planen" })).toBeVisible();
    // Ziel gewählt: Art eingeklappt (Überfall), Schnellwahl daneben, das Raster erst nach „Ändern“.
    await expect(page.getByRole("button", { name: "Ändern" })).toBeVisible();
    const quick = page.getByTestId("plan-quick-types");
    await expect(quick.getByRole("button", { name: "Aufklärung", exact: true })).toBeVisible();
    await expect(page.locator("main").getByRole("button", { name: /^Transport/ })).toHaveCount(0);
    await expectNoHorizontalOverflow(page, "Planung · Art eingeklappt");
    await quick.getByRole("button", { name: "Aufklärung", exact: true }).click();
    await expect(quick.getByRole("button", { name: "Überfall", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Ändern" }).click();
    await expect(page.locator("main").getByRole("button", { name: /^Transport/ })).toBeVisible();
  });

  test("Rückkehrkarte: Zeile zur kommenden Gezeit", async ({ page, player, seed }) => {
    await setBuildings(seed.sql, player.baseId, DONE_1_TO_5);
    const now = Date.now();
    await seed.sql`update player set lage_ack_at = ${new Date(now - 3 * HOUR).toISOString()}, created_at = now() - interval '3 days' where id = ${player.id}`;
    await seed.sql`insert into message (from_player_id, to_player_id, subject, body) values (null, ${player.id}, 'Hallo', 'Text')`;
    const [season] = await seed.sql`select id from season where status = 'running' order by number desc limit 1`;
    // Kommende Gezeit (in 30 h, kurz): wirkt in diesem Test nicht, steht aber auf der Karte.
    const [w] = await seed.sql`insert into politik_fenster (season_id, slot, idx, plan_kind, effect, source, starts_at, ends_at)
      values (${season.id}, 'gezeit', ${300 + (player.id % 100000)}, 'handelskrise', 'handelskrise', 'plan',
        ${new Date(now + 30 * HOUR).toISOString()}::timestamptz, ${new Date(now + 31 * HOUR).toISOString()}::timestamptz) returning id`;
    try {
      await page.goto("/");
      const card = page.getByTestId("lage-return");
      await expect(card).toBeVisible();
      const line = card.locator('[data-return="gezeit"]');
      await expect(line).toContainText(/(Gezeit|Seerat-Beschluss): .+ (ab|läuft bis) /);
      await expectNoHorizontalOverflow(page, "Lage · Rückkehrkarte mit Gezeit");
    } finally {
      await seed.sql`delete from politik_fenster where id = ${w.id}`;
    }
  });

  test("Verträge: Angebot eines Verbündeten zählt nicht für Erfolge (gekennzeichnet)", async ({ page, player, seed }) => {
    const other = await neighbour(seed, player);
    const a = await createAlliance(seed.engine, other.id, { name: uniqueName("Hanse").slice(0, 20), tag: `H${player.id % 1000}` });
    expect(a.ok, JSON.stringify(a)).toBe(true);
    const allianceId = (a as { allianceId: number }).allianceId;
    expect((await invitePlayer(seed.engine, other.id, player.id)).ok).toBe(true);
    expect((await requestJoin(seed.engine, player.id, allianceId)).ok).toBe(true);
    const [b] = await seed.sql`select id from base where player_id = ${other.id}`;
    const now = Date.now();
    await seed.sql`insert into market_contract (kind, status, seller_id, seller_base_id, proposer_id, target_id, resource, qty, buyer_unit, seller_unit, course,
        delivery, due_at, settle_at, offer_until, created_at)
      values ('spieler', 'angeboten', ${other.id}, ${b.id}, ${other.id}, ${player.id}, 'stahl', 200, 1, 1, 1, 'konvoi',
        ${new Date(now + 2 * 24 * HOUR).toISOString()}::timestamptz, ${new Date(now + 2 * 24 * HOUR).toISOString()}::timestamptz,
        ${new Date(now + 24 * HOUR).toISOString()}::timestamptz, now())`;
    try {
      await page.goto("/");
      await page.getByRole("navigation").getByRole("button", { name: "Börse" }).click();
      await page.getByRole("tab", { name: "Verträge" }).click();
      await expect(page.getByText("zählt nicht für Erfolge", { exact: true })).toBeVisible();
      await expect(page.locator("[data-contract-not-counting]")).toContainText("zählt aber nicht für Erfolge, Tagesbefehle und Ruf");
      await expectNoHorizontalOverflow(page, "Verträge · Angebot eines Verbündeten");
    } finally {
      await seed.sql`delete from market_contract where proposer_id = ${other.id}`;
    }
  });
});
