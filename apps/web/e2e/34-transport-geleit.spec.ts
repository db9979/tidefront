// Transport mit Geleit-Empfehlung (Nutzerentscheid 29.11.2026): Die Transportplanung zeigt den Kasten „Geleitschutz“
// wie die Börse (erwartete Kartellgruppe, Empfehlung mit Probekampf, Abwägung); „Empfehlung übernehmen“ setzt die
// Kriegsschiffe im Verband, das Landungsschiff mit der Ladung bleibt; der Konvoi fährt mit diesem Geleit.
import { chooseBase, register } from "@tidefront/engine";
import { COLS, ROWS, hexDistanceKm, hexIndex, isCoast, nearestTradePort, seaRoute, terrainMap } from "@tidefront/world";
import { E2E } from "./env.ts";
import { awayFromEdge, expect, expectNoHorizontalOverflow, tapHex, test, uniqueName } from "./fixtures.ts";
import { setBuildings, setResources, setUnits } from "./game.ts";

// Heimathafen mit freiem, erreichbarem Küstenfeld in der Nähe (fixtures.ts, spawnNear "nachbar"; sonst je nach Startplatz kein Ziel).
test.use({ spawnNear: "nachbar" });

test("Transport: Geleit-Empfehlung übernehmen setzt die Korvetten, der Konvoi fährt mit Geleit", async ({ page, player, seed }) => {
  test.slow();
  await setBuildings(seed.sql, player.baseId, { werft: 3, kommandozentrale: 5, hafenkommandantur: 4, lagerkomplex: 6 });
  await setUnits(seed.sql, player.baseId, { korvette: 6, landungsschiff: 1 });
  await setResources(seed.sql, player.baseId, { stahl: 20_000, treibstoff: 20_000 });

  // Empfänger 170–320 km entfernt (über der Mindeststrecke des Kartells), per Schiff erreichbar.
  const taken = new Set((await seed.sql`select col, row from base union all select col, row from nest union all select col, row from resource_field`).map((r) => `${r.col},${r.row}`));
  const t = terrainMap();
  const spots: { col: number; row: number; d: number }[] = [];
  for (let row = 0; row < ROWS; row++) {
    for (let col = 0; col < COLS; col++) {
      const h = { col, row };
      if (t[hexIndex(col, row)] !== "coast" || !isCoast(col, row) || taken.has(`${col},${row}`) || !awayFromEdge(h)) continue;
      const d = hexDistanceKm(player, h);
      if (d < 170 || d > 320 || nearestTradePort(h).distanceKm < 1) continue;
      spots.push({ ...h, d });
    }
  }
  spots.sort((a, b) => a.d - b.d);
  const spot = spots.find((h) => !seaRoute(player, h).partial);
  if (!spot) throw new Error("kein Empfängerhafen in 170–320 km");
  const name = uniqueName("Empf");
  const r = await register(seed.engine.db, { inviteCode: E2E.invite, name, password: "e2e-geheim-123" });
  const res = await chooseBase(seed.engine, r.playerId, `e2e-${name}`, { col: spot.col, row: spot.row, name: `Hafen ${name.slice(5)}`, nightShieldStartHour: null, tzOffsetMinutes: 60 });
  expect(res.ok, JSON.stringify(res)).toBe(true);

  await page.goto("/");
  await page.getByRole("navigation").getByRole("button", { name: "Karte" }).click();
  await tapHex(page, player, spot);
  await page.getByRole("button", { name: "Planen", exact: true }).click();
  await expect(page.getByRole("heading", { name: "Mission planen" })).toBeVisible();
  const quick = page.getByTestId("plan-quick-types");
  if (await quick.getByRole("button", { name: "Transport", exact: true }).isVisible()) await quick.getByRole("button", { name: "Transport", exact: true }).click();
  else {
    await page.getByRole("button", { name: "Ändern" }).click();
    await page.locator("main").getByRole("button", { name: /^Transport/ }).click();
  }
  const unitRow = (n: string) => page.getByRole("listitem").filter({ hasText: new RegExp(`^${n}\\d`) });
  await unitRow("Landungsschiff").getByRole("button", { name: "alle" }).click();
  await expect(page.getByTestId("transport-konvoi")).toBeVisible();
  // Ladung: 4 000 Stahl (Laderaum eines Landungsschiffs).
  await page.getByTestId("transport-konvoi").locator("..").getByLabel("Anzahl").first().fill("4000");

  const box = page.getByTestId("transport-geleit").getByRole("group", { name: "Geleitschutz" });
  await expect(box).toBeVisible({ timeout: 20_000 });
  await expect(box).toHaveAttribute("data-escort-advice", "ok");
  await expect(box.getByText(/Erwartete Kartellgruppe: \d+ Schnellboote?/)).toBeVisible();
  await expect(box.getByText(/Empfehlung: .*Korvette/)).toBeVisible();
  await expect(box.getByText(/hält im Probekampf in [\d,]+ %/)).toBeVisible();
  await expect(box.getByText(/Ohne Geleit erwarteter Verlust ~/)).toBeVisible();
  await expectNoHorizontalOverflow(page, "Transport · Geleitschutz");
  await box.getByRole("button", { name: "Empfehlung übernehmen" }).click();
  await expect(box.getByRole("button", { name: "Empfehlung übernommen" })).toBeDisabled();
  const korvetten = Number(await unitRow("Korvette").getByLabel("Anzahl").inputValue());
  expect(korvetten).toBeGreaterThan(0);
  expect(await unitRow("Landungsschiff").getByLabel("Anzahl").inputValue()).toBe("1");

  await page.getByRole("button", { name: "Auslaufen" }).click();
  await expect(page.getByRole("heading", { name: "Mission gestartet" })).toBeVisible();
  const [m] = await seed.sql`select id from mission where player_id = ${player.id} order by id desc limit 1`;
  const [cv] = await seed.sql`select escort from convoy where mission_id = ${m.id}`;
  expect((cv.escort as Record<string, number>).korvette).toBe(korvetten);
});
