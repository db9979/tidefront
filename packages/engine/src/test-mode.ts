// Testumgebung (ENTSCHEIDUNGEN-9, „Zuverlässige Tests“): Schalter, die Server-Tests und den E2E-Stack von echtem
// Wetter und Zufall unabhängig machen. Sie wirken NUR mit TF_TEST_MODE=1 und nie unter NODE_ENV=production (das
// Docker-Abbild setzt NODE_ENV=production); echte Spieler sehen nie festes Wetter oder feste Würfel.
//   TF_TEST_WEATHER  "ruhig" (Vorgabe): ruhiges, klares Wetter überall; "echt": Wetterfeld wie in Produktion;
//                    "wind,wolken,nebel[,tageslicht]" (je 0–1): genau dieses Wetter.
//   TF_TEST_SEED     Zahl: feste Zufallsfolge für alle Spielwürfe (randomSeed), sonst crypto.
// Die Uhr steuert die Testumgebung über die Zeitzone (game-core/test-clock.ts), nicht hier.
import { CALM_CLEAR_WEATHER, mulberry32, type FixedWeather } from "@tidefront/game-core";
import { balance } from "./context.ts";
import { setRandomSeedSource } from "./store.ts";

type Env = Record<string, string | undefined>;
const processEnv = (): Env => (globalThis as { process?: { env?: Env } }).process?.env ?? {};

/** Testschalter aktiv? Nur mit TF_TEST_MODE=1 und nie in Produktion. */
export function testModeActive(env: Env = processEnv()): boolean {
  return env.TF_TEST_MODE === "1" && env.NODE_ENV !== "production";
}

/** TF_TEST_WEATHER lesen: null = echtes Wetterfeld. Ungültige Angaben sind ein Fehler (kein stilles Echtwetter). */
export function parseTestWeather(v: string | undefined): FixedWeather | null {
  const s = (v ?? "ruhig").trim().toLowerCase();
  if (s === "" || s === "ruhig") return { ...CALM_CLEAR_WEATHER };
  if (s === "echt") return null;
  const n = s.split(",").map(Number);
  if ((n.length === 3 || n.length === 4) && n.every((x) => Number.isFinite(x) && x >= 0 && x <= 1)) {
    return { wind: n[0], clouds: n[1], fog: n[2], ...(n.length === 4 ? { daylight: n[3] } : {}) };
  }
  throw new Error(`TF_TEST_WEATHER ungültig: „${v}“ (ruhig | echt | wind,wolken,nebel[,tageslicht])`);
}

/**
 * Festes Testwetter setzen (null = echtes Wetterfeld). Schreibt balance.weather.fixed; die Balance reist über meta
 * in den Browser. Außerhalb der Testumgebung ein Fehler.
 */
export function setTestWeather(w: FixedWeather | null): void {
  if (!testModeActive()) throw new Error("setTestWeather nur in der Testumgebung (TF_TEST_MODE=1)");
  if (!balance.weather) return;
  if (w) balance.weather.fixed = { ...w };
  else delete balance.weather.fixed;
}

/** Aktuelles Testwetter (null = echtes Wetterfeld). */
export function testWeather(): FixedWeather | null {
  return balance.weather?.fixed ?? null;
}

/** Schalter aus der Umgebung anwenden (beim Laden der Engine). Liefert, was gilt; null außerhalb der Testumgebung. */
export function applyTestMode(env: Env = processEnv()): { weather: FixedWeather | null; seed: number | null } | null {
  if (!testModeActive(env)) {
    // Sicherheitsnetz: ohne Testumgebung nie festes Wetter, auch wenn jemand die Balance-Datei damit versähe.
    if (balance.weather?.fixed) delete balance.weather.fixed;
    return null;
  }
  const weather = parseTestWeather(env.TF_TEST_WEATHER);
  setTestWeather(weather);
  const seed = env.TF_TEST_SEED ? Number(env.TF_TEST_SEED) : null;
  if (seed !== null) {
    if (!Number.isInteger(seed)) throw new Error(`TF_TEST_SEED ungültig: „${env.TF_TEST_SEED}“`);
    setRandomSeedSource(mulberry32(seed));
  }
  return { weather, seed };
}

applyTestMode();
