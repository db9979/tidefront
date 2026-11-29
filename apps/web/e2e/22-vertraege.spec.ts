// Lieferverträge (v1.31): Reiter „Verträge“ der Börse – Angebot eines KI-Händlers annehmen, eigene Vertragsliste mit
// Status und Fälligkeit, Kündigung mit genauer Strafe; Vertrag einem Spieler anbieten und zurückziehen.
import { addBot, balance, removeBotStep } from "@tidefront/engine";
import { settle, storageCapacity, type BaseState } from "@tidefront/game-core";
import { expect, expectNoHorizontalOverflow, test } from "./fixtures.ts";
import { setBuildings, updateState } from "./game.ts";

test("Verträge: Angebot der Reederei annehmen, Liste mit Status, Kündigung", async ({ page, player, seed }) => {
  await setBuildings(seed.sql, player.baseId, { hafenkommandantur: 3, lagerkomplex: 6 });
  await seed.sql`update player set trader = jsonb_set(trader, '{credits}', '20000'::jsonb) where id = ${player.id}`;
  // Ein Händler-KI mit vollem Stahllager; er zieht während des Tests nicht (nächster Zug in ferner Zukunft).
  const bot = await addBot(seed.engine, "haendler");
  expect(bot.ok, JSON.stringify(bot)).toBe(true);
  const { playerId: botId, name } = bot as { playerId: number; name: string };
  try {
    await seed.sql`update player set bot_state = jsonb_set(bot_state, '{nextActAt}', '99999999999999'::jsonb) where id = ${botId}`;
    // „Du lieferst“: die KI zahlt in Treuhand – ohne Taler wäre ihr Kontingent 0 (H-7).
    await seed.sql`update player set trader = jsonb_set(trader, '{credits}', '100000'::jsonb) where id = ${botId}`;
    const [kb] = await seed.sql`select id from base where player_id = ${botId}`;
    await updateState(seed.sql, kb.id as number, (s) => {
      s.buildings.lagerkomplex = 8;
      const cap = storageCapacity(settle(s as BaseState, Date.now(), balance), balance);
      s.resources = { ...s.resources, stahl: Math.floor(cap * 0.7), proviant: Math.floor(cap * 0.7) };
      s.resUpdatedAt = Date.now();
    });

    await page.goto("/");
    await page.getByRole("navigation").getByRole("button", { name: "Börse" }).click();
    await page.getByRole("tab", { name: "Verträge" }).click();
    await expect(page.getByText(/Heute den Preis festmachen/)).toBeVisible();
    const card = page.getByRole("region", { name });
    await expect(card).toBeVisible();
    await card.getByRole("button", { name: "Du kaufst Stahl" }).click();
    const form = page.getByRole("group", { name: `Vertrag ${name} Stahl` });
    await form.getByRole("textbox", { name: "Vertragsmenge" }).fill("1000");
    await form.getByRole("radio", { name: "2 Tage" }).click();
    const quote = form.getByTestId("contract-quote");
    await expect(quote).toContainText("an der Börse jetzt");
    await expect(quote).toContainText("Anzahlung jetzt");
    // Vorschau Kauf: Preis je Einheit mit Abstand zur Börse, Preis · Gebühr · Gesamt, Abfahrt (Fälligkeit − 4 h), Ankunft.
    await expect(quote).toContainText(/Preis je Einheit[\d.,]+/);
    await expect(quote.getByTestId("contract-vs")).toHaveText(/^(wie an der Börse|[\d,]+ % (über|unter) Börse)$/);
    for (const k of ["Preis", "Gebühr", "Gesamt", "Abfahrt", "Ankunft"]) await expect(quote.getByText(k, { exact: true })).toBeVisible();
    await expect(quote).toContainText(/Gesamt[\d.]+,\d\d Taler/);
    await expect(form.getByTestId("contract-delivery")).toHaveText(/^Lieferung per Konvoi \(4 h\) – das Kartell fängt gelegentlich ab, Kriegsgegner gezielt\. Den Verlust trägst du; Geleitschutz möglich\.$/);
    await expect(form.getByTestId("contract-security")).toContainText("Die Anzahlung wird auf den Preis angerechnet");
    // Laufzeitknöpfe in einer Zeile (390 px).
    const tops = await form.getByTestId("contract-days").getByRole("radio").evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().top)));
    expect(new Set(tops).size).toBe(1);
    await expectNoHorizontalOverflow(page, "Börse · Verträge · Angebot");
    await form.screenshot({ path: "/tmp/tf-lek/vertrag-kauf-390-hell.png" });
    // Vorschau Verkauf (an die Reederei): Erlös brutto · Gebühr · Erlös netto, Pfand, Abfahrt aus deinem Hafen.
    await card.getByRole("button", { name: "Du lieferst Treibstoff" }).click();
    const sell = page.getByRole("group", { name: `Vertrag ${name} Treibstoff` });
    await sell.getByRole("textbox", { name: "Vertragsmenge" }).fill("1000");
    const sq = sell.getByTestId("contract-quote");
    for (const k of ["Erlös brutto", "Gebühr", "Erlös netto", "Pfand jetzt", "Abfahrt", "Ankunft"]) await expect(sq.getByText(k, { exact: true })).toBeVisible();
    await expect(sell.getByTestId("contract-delivery")).toHaveText(/^Die Ware bleibt bis zur Abfahrt des Konvois \(.+ Uhr\) in deinem Hafen\. Ein Verlust unterwegs geht zulasten des Käufers\.$/);
    await expect(sell.getByTestId("contract-security")).toContainText("Das Pfand bekommst du bei Lieferung zurück");
    await expectNoHorizontalOverflow(page, "Börse · Verträge · Verkauf");
    await sell.screenshot({ path: "/tmp/tf-lek/vertrag-verkauf-390-hell.png" });
    await page.evaluate(() => { localStorage.setItem("tf-theme", "dark"); document.documentElement.setAttribute("data-theme", "dark"); });
    await sell.screenshot({ path: "/tmp/tf-lek/vertrag-verkauf-390-dunkel.png" });
    await card.getByRole("button", { name: "Du kaufst Stahl" }).click();
    await form.getByRole("textbox", { name: "Vertragsmenge" }).fill("1000");
    await form.getByRole("radio", { name: "2 Tage" }).click();
    await expect(form.getByTestId("contract-quote")).toContainText("Gesamt");
    await form.screenshot({ path: "/tmp/tf-lek/vertrag-kauf-390-dunkel.png" });
    await page.evaluate(() => { localStorage.setItem("tf-theme", "light"); document.documentElement.setAttribute("data-theme", "light"); });
    await form.getByRole("button", { name: "Vertrag abschließen" }).click();
    await expect(form.getByText(/Vertrag abgeschlossen/)).toBeVisible();

    const list = page.getByRole("list", { name: "Meine Verträge" });
    const row = list.getByTestId("contract-row").filter({ hasText: `Kauf 1.000 Stahl · von ${name}` });
    await expect(row).toBeVisible();
    await expect(row.getByText("offen", { exact: true })).toBeVisible();
    await expect(row).toContainText(/Abfahrt .* Uhr \(in [12] (Tag|h)/);
    await expect(row).toContainText(/Ankunft .* Uhr/);
    await expectNoHorizontalOverflow(page, "Börse · Verträge · Liste");

    // Kündigen nennt die genaue Strafe (25 % des Werts), danach steht der Vertrag als gekündigt in der Liste.
    await row.getByRole("button", { name: "Kündigen" }).click();
    const confirm = row.getByRole("group", { name: "Kündigung bestätigen" });
    await expect(confirm).toContainText(/Kündigen kostet dich \d[\d.]*,\d\d Taler/);
    await confirm.getByRole("button", { name: "Kündigung bestätigen" }).click();
    await expect(row.getByText("gekündigt", { exact: true })).toBeVisible();
  } finally {
    await seed.sql`delete from market_contract where buyer_id = ${botId} or seller_id = ${botId}`;
    await removeBotStep(seed.engine, botId);
  }
});

test("Verträge: einem Spieler einen Liefervertrag anbieten und zurückziehen", async ({ page, player, seed }) => {
  await setBuildings(seed.sql, player.baseId, { hafenkommandantur: 3, lagerkomplex: 6 });
  await seed.sql`update player set trader = jsonb_set(trader, '{credits}', '20000'::jsonb) where id = ${player.id}`;
  await page.goto("/");
  await page.getByRole("navigation").getByRole("button", { name: "Börse" }).click();
  await page.getByRole("tab", { name: "Verträge" }).click();
  await page.getByText("Selbst einen Vertrag anbieten").click();
  const form = page.getByRole("group", { name: "Vertrag anbieten" });
  await form.getByRole("radio", { name: "Du kaufst" }).click();
  await form.getByRole("combobox", { name: "Vertragsressource" }).selectOption("proviant");
  await form.getByRole("textbox", { name: "Angebotsmenge" }).fill("800");
  await expect(form.getByText(/Erlaubt: .* bis .* je Einheit/)).toBeVisible();
  await expectNoHorizontalOverflow(page, "Börse · Verträge · Angebot an Spieler");
  await form.getByRole("button", { name: "Vertrag anbieten" }).click();
  await expect(form.getByText("Vertrag angeboten.")).toBeVisible();
  const row = page.getByRole("list", { name: "Meine Verträge" }).getByTestId("contract-row").filter({ hasText: "Kauf 800 Proviant · Angebot an alle" });
  await expect(row.getByText("angeboten", { exact: true })).toBeVisible();
  await row.getByRole("button", { name: "Zurückziehen" }).click();
  await expect(row.getByText("zurückgezogen", { exact: true })).toBeVisible();
});
