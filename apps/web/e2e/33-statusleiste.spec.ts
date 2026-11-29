// iPhone-Statusleiste (black-translucent): Mit simulierter Notch (--tf-safe-top = 47 px, sonst env(safe-area-inset-top))
// rutscht nichts unter Uhr/Notch – weder die Kopfleiste noch Bildschirme ohne Kopfleiste (Anmeldung) oder Blätter;
// der Streifen darüber trägt den Tintenton der Statusleiste (theme.css --tf-statusbar). Dazu das Gebäudeblatt: „+69/h“ groß ohne Umbruch, Rohstoff
// klein darunter (390 px, hell und dunkel). Bildschirmfotos unter /tmp/tf-lek/.
import { mkdirSync } from "node:fs";
import type { Page } from "@playwright/test";
import { expect, expectNoHorizontalOverflow, openHafen, test } from "./fixtures.ts";
import { setBuildings, setResources } from "./game.ts";

const DIR = "/tmp/tf-lek";
const INSET = 47;
const HEAD = { light: "rgb(26, 34, 48)", dark: "rgb(18, 20, 23)" };

async function notch(page: Page) {
  await page.addInitScript((px) => {
    const apply = () => document.documentElement?.style.setProperty("--tf-safe-top", `${px}px`);
    if (document.documentElement) apply();
    else new MutationObserver((_, obs) => { if (document.documentElement) { apply(); obs.disconnect(); } }).observe(document, { childList: true });
  }, INSET);
}

async function shot(page: Page, name: string) {
  mkdirSync(DIR, { recursive: true });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${DIR}/${name}.png` });
}

/** Oberkante des Elements in px (Viewport). */
async function top(page: Page, selector: string): Promise<number> {
  return page.locator(selector).first().evaluate((el) => el.getBoundingClientRect().top);
}

async function expectStrip(page: Page, scheme: "light" | "dark") {
  await expect(page.locator('meta[name="apple-mobile-web-app-status-bar-style"]')).toHaveAttribute("content", "black-translucent");
  const strip = await page.locator(".tf-statusbar").evaluate((el) => {
    const r = el.getBoundingClientRect();
    return { top: r.top, height: r.height, bg: getComputedStyle(el).backgroundColor };
  });
  expect(strip).toEqual({ top: 0, height: INSET, bg: HEAD[scheme] });
}

for (const scheme of ["light", "dark"] as const) {
  const mode = scheme === "light" ? "hell" : "dunkel";
  test.describe(`Statusleiste ${mode}`, () => {
    test.use({ viewport: { width: 390, height: 844 }, colorScheme: scheme });

    test(`Anmeldung ohne Kopfleiste ${mode}`, async ({ page }) => {
      await notch(page);
      await page.goto("/");
      await expect(page.getByRole("button", { name: /Anmelden/ }).first()).toBeVisible();
      await expectStrip(page, scheme);
      expect(await top(page, "#root")).toBe(0);
      // Alles Sichtbare liegt unterhalb der Notch.
      const minTop = await page.locator("#root").evaluate((root) => Math.min(...Array.from(root.querySelectorAll("img, h1, input, button")).map((e) => e.getBoundingClientRect().top)));
      expect(minTop).toBeGreaterThanOrEqual(INSET);
      await shot(page, `statusleiste-anmeldung-${mode}`);
    });

    test(`Kopfleiste, Blatt und Gebäudeblatt ${mode}`, async ({ page, player, seed }) => {
      await setBuildings(seed.sql, player.baseId, { kraftwerk: 3, stahlwerk: 4, raffinerie: 6, versorgungshof: 3, kommandozentrale: 4, lagerkomplex: 3 });
      await setResources(seed.sql, player.baseId, { stahl: 9000, treibstoff: 9000, elektronik: 9000, proviant: 9000 });
      await notch(page);
      await page.goto("/");
      await expect(page.getByTestId("lage-tab")).toBeVisible();
      await expectStrip(page, scheme);
      expect(await top(page, "header.tf-head")).toBeGreaterThanOrEqual(INSET);
      await shot(page, `statusleiste-lage-${mode}`);

      // Menü-Blatt: bleibt unter der Notch.
      await page.getByRole("button", { name: "Menü", exact: true }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      expect(await page.getByRole("dialog").locator("> div").last().evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThanOrEqual(INSET);
      await page.getByRole("dialog").getByRole("button", { name: /^Handbuch/ }).click();
      await expect(page.getByRole("heading", { name: "Handbuch", level: 1 })).toBeVisible();
      expect(await page.getByRole("heading", { name: "Handbuch", level: 1 }).evaluate((el) => el.getBoundingClientRect().top)).toBeGreaterThan(INSET);

      // Gebäudeblatt: große Zahl „+n/h“ in einer Zeile, Rohstoffname klein darunter.
      await page.goto("/");
      await expect(page.getByTestId("lage-tab")).toBeVisible();
      await openHafen(page);
      await page.getByRole("button", { name: /^Raffinerie/ }).first().click();
      const cards = page.getByTestId("building-effects");
      await expect(cards).toBeVisible();
      const rate = cards.getByTestId("effect-rate").first();
      await expect(rate).toHaveText(/^\+[\d.]+\/h/);
      const lines = await rate.evaluate((el) => Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)));
      expect(lines).toBe(1);
      await expect(cards.getByText("Treibstoff", { exact: true }).first()).toBeVisible();
      await expectNoHorizontalOverflow(page, `Gebäudeblatt ${mode}`);
      await cards.screenshot({ path: `${DIR}/gebaeudeblatt-390-${mode}.png` });
      await shot(page, `gebaeudeblatt-ganz-390-${mode}`);
    });
  });
}
