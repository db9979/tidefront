// Prüfberichte „Anzeige gegen Server“ (2026-11), Oberfläche: Ausbildungsdauer mit Strommangel wie der Server (W-4),
// Forschungsabbruch mit Rückfrage und Verlust (W-12), Rückfrage beim Abbruch der Kommandozentrale nennt die Aufträge,
// die der Server mit streicht (W-6), Versorgungsmangel sperrt Anlagen nicht (W-15).
import { expect, test } from "./fixtures.ts";
import { readState, setBuildings, setResources, updateState } from "./game.ts";

const RICH = { stahl: 90_000, treibstoff: 90_000, elektronik: 90_000, proviant: 90_000 };
const H = 3_600_000;

test("Ausbildung: Dauer mit Strommangel, wie der Server sie festschreibt", async ({ page, player, seed }) => {
  // Knappes Netz: Kraftwerk 1 deckt Stahlwerk 6 kaum, Forschungsamt und Kaserne bleiben unterversorgt.
  await setBuildings(seed.sql, player.baseId, { kraftwerk: 1, stahlwerk: 6, forschungsamt: 3, kaserne: 2, kommandozentrale: 5, lagerkomplex: 8 });
  await setResources(seed.sql, player.baseId, RICH);
  await page.goto("/");
  await page.getByRole("navigation").getByRole("button", { name: "Truppen" }).click();
  await page.getByRole("tab", { name: "Ausbilden" }).click();
  const row = page.getByRole("listitem").filter({ has: page.getByRole("button", { name: /^Schützen: Info/ }) });
  await row.getByLabel("Anzahl").fill("50");
  await expect(row.getByTestId("train-dauer")).toContainText("Strommangel", { timeout: 15_000 });
});

test("Forschung: Abbruch fragt nach und nennt den Verlust; Abbrechen der Rückfrage lässt sie laufen", async ({ page, player, seed }) => {
  await setBuildings(seed.sql, player.baseId, { forschungsamt: 3, kraftwerk: 4, kommandozentrale: 5 });
  const now = Date.now();
  await updateState(seed.sql, player.baseId, (s) => {
    s.research = { levels: {}, order: { techId: "logistik", targetLevel: 1, startedAt: now - H, finishesAt: now + H, cost: { stahl: 400, treibstoff: 300, elektronik: 200 }, chance: 0, seed: 1 } };
  });
  await page.goto("/");
  await page.getByRole("navigation").getByRole("button", { name: "Truppen" }).click();
  await page.locator("main").getByRole("button", { name: "Forschung" }).first().click();
  await expect(page.getByRole("heading", { name: "Forschung" })).toBeVisible();
  let msg = "";
  page.once("dialog", (d) => { msg = d.message(); void d.dismiss(); });
  await page.getByRole("button", { name: "Abbrechen" }).click();
  await expect.poll(() => msg).toContain("abbrechen?");
  expect(msg).toContain("verloren gehen");
  expect((await readState(seed.sql, player.baseId)).research.order).not.toBeNull();
});

test("Bauhof: Abbruch der Kommandozentrale nennt auch die Aufträge über ihrem Deckel", async ({ page, player, seed }) => {
  await setBuildings(seed.sql, player.baseId, { kommandozentrale: 5, stahlwerk: 8 });
  await setResources(seed.sql, player.baseId, RICH);
  const now = Date.now();
  await updateState(seed.sql, player.baseId, (s) => {
    s.buildQueue = [
      { buildingId: "kommandozentrale", targetLevel: 6, startedAt: now - 60_000, finishesAt: now + 2 * H },
      { buildingId: "stahlwerk", targetLevel: 9, startedAt: now + 2 * H, finishesAt: now + 3 * H },
    ];
  });
  await page.goto("/?sub=hafen");
  let msg = "";
  page.once("dialog", (d) => { msg = d.message(); void d.dismiss(); });
  await page.getByRole("listitem").filter({ hasText: "Kommandozentrale · Ausbau auf Stufe 6" }).getByRole("button", { name: "Abbrechen" }).click();
  await expect.poll(() => msg).toContain("Stahlwerk Stufe 9");
  expect((await readState(seed.sql, player.baseId)).buildQueue).toHaveLength(2);
});

test("Versorgungsmangel: Anlagen lassen sich weiter bauen (nur Einheiten gesperrt)", async ({ page, player, seed }) => {
  await setBuildings(seed.sql, player.baseId, { kaserne: 2, kraftwerk: 3, kommandozentrale: 5 });
  await setResources(seed.sql, player.baseId, { ...RICH, proviant: 0 });
  await updateState(seed.sql, player.baseId, (s) => { s.versorgungsmangel = true; s.units = { ...s.units, schuetzen: 5000 }; });
  await page.goto("/");
  await page.getByRole("navigation").getByRole("button", { name: "Truppen" }).click();
  await page.getByRole("tab", { name: /^Abwehr/ }).click();
  const anlage = page.locator("main li").filter({ has: page.getByRole("button", { name: /^Küstenbatterie: Info/ }) });
  await anlage.getByLabel("Anzahl").fill("1");
  await expect(anlage.getByText(/Versorgungsmangel/)).toHaveCount(0);
});

test("Seeblockade: Verkauf als gesperrt angezeigt, Kurszettel nennt die zurückgehaltene Lieferung", async ({ page, player, seed }) => {
  await setBuildings(seed.sql, player.baseId, { hafenkommandantur: 3, lagerkomplex: 3 });
  await setResources(seed.sql, player.baseId, { stahl: 4000 });
  await seed.sql`update player set trader = jsonb_set(trader, '{credits}', '5000'::jsonb) where id = ${player.id}`; // Taler für den Kauf
  const now = Date.now();
  await seed.sql`insert into blockade (mission_id, attacker_id, attacker_base_id, target_base_id, target_player_id, col, row, units, status, starts_at, ends_at)
    values (0, ${player.id}, ${player.baseId}, ${player.baseId}, ${player.id}, ${player.col}, ${player.row}, ${JSON.stringify({ korvette: 2 })}::jsonb, 'active', ${new Date(now - H).toISOString()}, ${new Date(now + 10 * H).toISOString()})`;
  await page.goto("/");
  await page.getByRole("navigation").getByRole("button", { name: "Börse" }).click();
  await page.getByRole("tab", { name: "Handel" }).click();
  await page.getByRole("radio", { name: "Verkaufen", exact: true }).click();
  await page.locator("#tf-qty").fill("500");
  await expect(page.locator("#tf-order").getByText(/Seeblockade vor deinem Hafen: keine Verkäufe bis zu ihrem Ende/)).toBeVisible();
  await page.getByRole("radio", { name: "Kaufen", exact: true }).click();
  await page.locator("#tf-qty").fill("100");
  await expect(page.getByTestId("slip-blockade")).toBeVisible();
});

