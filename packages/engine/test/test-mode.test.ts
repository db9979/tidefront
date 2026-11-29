// Testschalter (ENTSCHEIDUNGEN-9): wirken nur mit TF_TEST_MODE=1 und nie unter NODE_ENV=production.
import { test } from "node:test";
import assert from "node:assert/strict";
import { CALM_CLEAR_WEATHER } from "@tidefront/game-core";
import { applyTestMode, balance, parseTestWeather, setTestWeather, testModeActive, testWeather } from "../src/index.ts";

test("Testschalter: nur in der Testumgebung, nie in Produktion", (t) => {
  t.after(() => { applyTestMode(); });
  assert.equal(testModeActive({ TF_TEST_MODE: "1" }), true);
  assert.equal(testModeActive({ TF_TEST_MODE: "1", NODE_ENV: "production" }), false, "Produktion schlägt den Schalter");
  assert.equal(testModeActive({}), false);
  assert.equal(testModeActive({ TF_TEST_MODE: "true" }), false);
  // Produktion (Docker: NODE_ENV=production) mit gesetztem Schalter: kein festes Wetter, auch wenn es vorher gesetzt war.
  setTestWeather({ wind: 0.5, clouds: 0.5, fog: 0.5 });
  assert.equal(applyTestMode({ TF_TEST_MODE: "1", TF_TEST_WEATHER: "ruhig", NODE_ENV: "production" }), null);
  assert.equal(balance.weather!.fixed, undefined);
  assert.equal(applyTestMode({ TF_TEST_WEATHER: "ruhig" }), null);
  assert.equal(testWeather(), null);
  // Testumgebung: Vorgabe ruhig und klar, „echt“ = Wetterfeld, Zahlen = genau dieses Wetter.
  assert.deepEqual(applyTestMode({ TF_TEST_MODE: "1" })?.weather, { ...CALM_CLEAR_WEATHER });
  assert.deepEqual(testWeather(), { ...CALM_CLEAR_WEATHER });
  assert.equal(applyTestMode({ TF_TEST_MODE: "1", TF_TEST_WEATHER: "echt" })?.weather, null);
  assert.equal(balance.weather!.fixed, undefined);
  assert.deepEqual(parseTestWeather("0.9,0.2,0"), { wind: 0.9, clouds: 0.2, fog: 0 });
  assert.deepEqual(parseTestWeather("0.1,0.2,0.3,0"), { wind: 0.1, clouds: 0.2, fog: 0.3, daylight: 0 });
  assert.throws(() => parseTestWeather("stürmisch"));
  assert.throws(() => parseTestWeather("2,0,0"));
});
