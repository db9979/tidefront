// Testumgebung (ENTSCHEIDUNGEN-9): steuerbare Uhr über eine feste Etc/GMT-Zeitzone und festes Testwetter.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  CALM_CLEAR_WEATHER, forecastRange, forecastWeatherAt, testClockHour, testClockZone, testZoneOffsetMinutes, weatherAt,
  weatherFrontsAt, weatherSystemsAt, type WeatherBalance,
} from "../src/index.ts";
import balanceJson from "../../balance/v1/balance.json" with { type: "json" };

const H = 3600000;
const localHour = (zone: string, ms: number) => Number(new Intl.DateTimeFormat("en-GB", { timeZone: zone, hour: "2-digit", hourCycle: "h23" }).format(ms));

test("Testuhr: zu jeder echten Uhrzeit gilt in der gewählten Zone die Zielstunde", () => {
  const day = Date.UTC(2026, 10, 29);
  for (let m = 0; m < 24 * 60; m += 7) {
    const now = day + m * 60000;
    for (const target of ["12:00", "23:55", "03:00", "0"]) {
      const zone = testClockZone(target, now);
      assert.equal(localHour(zone, now), testClockHour(target), `${target} um ${new Date(now).toISOString()} → ${zone}`);
      // Minuten laufen echt mit; die Zone kennt Intl, und der Versatz passt zur Ortszeit.
      const off = testZoneOffsetMinutes(zone);
      assert.equal(new Date(now + off * 60000).getUTCHours(), testClockHour(target));
    }
  }
  assert.equal(testClockHour("25:00"), null);
  assert.throws(() => testClockZone("mittags"));
});

test("Testuhr: Mittag – ein Lauf von zwei Stunden kreuzt weder Mitternacht noch die Ruhezeit 23–7 Uhr", () => {
  for (let m = 0; m < 24 * 60; m += 13) {
    const now = Date.UTC(2026, 2, 29) + m * 60000; // auch am Tag der Zeitumstellung (Etc/GMT kennt keine)
    const zone = testClockZone("12:00", now);
    for (let t = now; t <= now + 2 * H; t += 5 * 60000) {
      const h = localHour(zone, t);
      assert.ok(h >= 12 && h < 15, `${zone}: ${h} Uhr`);
    }
  }
});

test("Festes Testwetter: überall gleich, keine Systeme oder Fronten, Vorhersage exakt; ohne fixed das Wetterfeld", () => {
  const real = (balanceJson as unknown as { weather: WeatherBalance }).weather;
  const wb: WeatherBalance = { ...real, fixed: { ...CALM_CLEAR_WEATHER } };
  const now = Date.UTC(2026, 10, 29, 3);
  for (const p of [{ lat: 46, lon: -52 }, { lat: 54, lon: 8 }, { lat: 36, lon: 15 }]) {
    for (let h = 0; h < 72; h += 5) {
      const w = weatherAt(p, now + h * H, wb);
      assert.deepEqual(w, { wind: 0.2, clouds: 0.1, fog: 0, daylight: 0.8, storm: false });
      assert.deepEqual(forecastWeatherAt(p, now + h * H, now, wb), w);
      const r = forecastRange(p, now + h * H, now, wb);
      assert.deepEqual([r.wind, r.clouds, r.fog, r.stormPossible], [[0.2, 0.2], [0.1, 0.1], [0, 0], false]);
    }
  }
  assert.deepEqual(weatherSystemsAt(now, wb), []);
  assert.deepEqual(weatherFrontsAt(now, wb), []);
  // Ohne daylight: echtes Tageslicht; Sturm ab stormFrom.
  const night = weatherAt({ lat: 54, lon: 8 }, Date.UTC(2026, 10, 29, 1), { ...real, fixed: { wind: 0.9, clouds: 0, fog: 0 } });
  assert.equal(night.daylight, 0);
  assert.equal(night.storm, true);
  // Das echte Wetterfeld bleibt unberührt (balance.json trägt kein fixed).
  assert.equal(real.fixed, undefined);
  assert.notDeepEqual(weatherSystemsAt(now, real), []);
});
