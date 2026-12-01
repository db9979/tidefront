// Rohstofffeld besetzen: Feld auf der Karte antippen, Besetzen planen, auslaufen, vorspulen, Feld gehört uns.
import { expect, expectNoHorizontalOverflow, tapHex, test, until } from "./fixtures.ts";
import { fastForwardMission, reserveField, setBuildings, setUnits } from "./game.ts";

test.use({ spawnNear: "field" });

test("Rohstofffeld besetzen", async ({ page, player, seed }) => {
  await setBuildings(seed.sql, player.baseId, { werft: 3, hafenkommandantur: 4, kommandozentrale: 4 });
  await setUnits(seed.sql, player.baseId, { korvette: 8, zerstoerer: 4 });
  // Feld für diesen Test atomar reservieren (TE-03: parallele Specs nehmen nie dasselbe Feld).
  const field = await reserveField(seed.sql, player);

  await page.goto("/");
  await page.getByRole("navigation").getByRole("button", { name: "Karte" }).click();
  await tapHex(page, player, field);
  await expect(page.getByText(/^Ertrag: .* je Stunde/)).toBeVisible();
  await expect(page.getByText("Besatzung unbekannt – erst aufklären.")).toBeVisible();
  await expectNoHorizontalOverflow(page, "Karte mit Rohstofffeld");
  await page.getByRole("button", { name: "Besetzen", exact: true }).click();

  await expect(page.getByRole("heading", { name: "Mission planen" })).toBeVisible();
  for (const name of ["Korvette", "Zerstörer"]) {
    await page.getByRole("listitem").filter({ hasText: new RegExp(`^${name}\\d`) }).getByRole("button", { name: "alle" }).click();
  }
  await expect(page.getByText(/^Fahrt .* Treibstoff( · .* Proviant)?$/)).toBeVisible();
  await expectNoHorizontalOverflow(page, "Besetzen planen");
  await page.getByRole("button", { name: "Auslaufen" }).click();
  await expect(page.getByRole("heading", { name: "Mission gestartet" })).toBeVisible();
  await page.getByRole("button", { name: "Fertig" }).click();

  const [m] = await seed.sql`select id, type from mission where player_id = ${player.id} order by id desc limit 1`;
  expect(m.type).toBe("besetzen");
  await fastForwardMission(seed.sql, m.id);
  await until(async () => (await seed.sql`select player_id from resource_field where id = ${field.id}`)[0].player_id === player.id, "Feld besetzt");

  await page.reload();
  await page.getByRole("navigation").getByRole("button", { name: "Truppen" }).click();
  await page.getByRole("tab", { name: "Einsatz" }).click();
  await page.getByRole("button", { name: /^Rohstofffelder 1\// }).click();
  await expect(page.getByRole("dialog").getByRole("heading", { name: /^Meine Felder 1\// })).toBeVisible();
  await expectNoHorizontalOverflow(page, "Truppen mit eigenem Feld");
});

test("Feldmeldung: Lage im Text, „Auf der Karte zeigen“ und Push-Link ?feld= öffnen das Feld", async ({ page, player, seed }) => {
  const field = await reserveField(seed.sql, player);
  await seed.sql`insert into message (from_player_id, to_player_id, subject, body)
    values (null, ${player.id}, 'Kartell hält auf Erzbucht (Stufe 1) zu', ${`Ein Kartellverband (11 Schnellboote) greift in etwa 60 Minuten dein Feld an.\nLage: Feld ${field.col}/${field.row}, 120 km östlich von Testhafen.`})`;
  await page.goto("/?tab=post");
  await page.getByText("Kartell hält auf Erzbucht (Stufe 1) zu").first().click();
  await expect(page.getByRole("dialog").getByText(`Lage: Feld ${field.col}/${field.row}`)).toBeVisible();
  await page.getByRole("button", { name: "Auf der Karte zeigen" }).click();
  await expect(page.getByText(/^Ertrag: .* je Stunde/)).toBeVisible();

  await page.goto(`/?tab=karte&feld=${field.col}-${field.row}`);
  await expect(page.getByText(/^Ertrag: .* je Stunde/)).toBeVisible();
});

test("Bedrohung: geplanter Kartellangriff steht im Feldblatt und als Warnring auf der Karte", async ({ page, player, seed }) => {
  const field = await reserveField(seed.sql, player);
  // Eigenes Feld mit Besatzung (wie nach einer Einnahme) und gewürfeltem Kartellangriff in einer Stunde (fields-run.ts).
  const [m] = await seed.sql`insert into mission (player_id, base_id, type, target_kind, target_id, target_col, target_row, plan, status, arrive_at, "returning")
    values (${player.id}, ${player.baseId}, 'besetzen', 'field', ${field.id}, ${field.col}, ${field.row}, ${JSON.stringify({ units: { korvette: 2 } })}::jsonb, 'stationed', now(), ${JSON.stringify({ korvette: 2 })}::jsonb) returning id`;
  await seed.sql`update resource_field set player_id = ${player.id}, base_id = ${player.baseId}, mission_id = ${m.id}, guard = '{}'::jsonb, captured_at = now(), last_tick_at = now() where id = ${field.id}`;
  await seed.sql`insert into game_event (type, due_at, payload, status, base_id)
    values ('field_raid', now() + interval '1 hour', ${JSON.stringify({ fieldId: field.id, ownerId: player.id, units: { schnellboot: 9 } })}::jsonb, 'pending', null)`;
  await seed.sql`insert into message (from_player_id, to_player_id, subject, body)
    values (null, ${player.id}, 'Kartell hält auf Erzbucht (Stufe 1) zu', ${`Ein Kartellverband (9 Schnellboote) greift in etwa 60 Minuten dein Feld an.\nLage: Feld ${field.col}/${field.row}, 120 km östlich von Testhafen.`})`;

  // „Auf der Karte zeigen“ springt aufs Feld: Feldblatt mit Block „Bedrohung“ (Art, Stärke, Uhrzeit, Countdown).
  await page.goto("/?tab=post");
  await page.getByText("Kartell hält auf Erzbucht (Stufe 1) zu").first().click();
  await page.getByRole("button", { name: "Auf der Karte zeigen" }).click();
  await expect(page.getByText(/^Ertrag: .* je Stunde/)).toBeVisible();
  const block = page.getByTestId("field-threat");
  await expect(block.getByText("Bedrohung", { exact: true })).toBeVisible();
  await expect(block).toContainText(/Kartellangriff · 9 Schnellboote · Ankunft .* Uhr \(in (1 h|59 min|60 min)\)/);
  // Warnring am Feld: gezeichnet, sichtbar und im Bild.
  await expect.poll(() => page.evaluate(() => {
    type Node = { label?: string; visible: boolean; alpha: number; children?: Node[]; getGlobalPosition: () => { x: number; y: number } };
    const app = (window as unknown as { __tfMapApp?: { stage: Node; screen: { width: number; height: number } } }).__tfMapApp;
    const find = (n: Node): Node | null => (n.label === "feld-bedrohung" ? n : (n.children ?? []).reduce<Node | null>((a, c) => a ?? find(c), null));
    const ring = app ? find(app.stage) : null;
    if (!ring || !app) return "fehlt";
    const p = ring.getGlobalPosition();
    const inside = p.x > 0 && p.y > 0 && p.x < app.screen.width && p.y < app.screen.height;
    return ring.visible && ring.alpha > 0.5 && inside ? "sichtbar" : `verdeckt ${ring.alpha} ${Math.round(p.x)},${Math.round(p.y)}`;
  })).toBe("sichtbar");
  await expectNoHorizontalOverflow(page, "Feldblatt mit Bedrohung");
});
