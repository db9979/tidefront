// Vorab geladen für npm run test:server (node --import, auch in jedem Kindprozess des Testläufers; ENTSCHEIDUNGEN-9):
// steuerbare Uhr, festes Wetter, fester Zufall – Server-Tests hängen nicht an Tageszeit, echtem Wetter oder Glück.
//   TF_TEST_CLOCK    Uhrzeit beim Start, Vorgabe 12:00 (feste Etc/GMT-Zeitzone, game-core/test-clock.ts); „echt“ = TZ/Europe/Berlin
//   TF_TEST_WEATHER  ruhig (Vorgabe) | echt | wind,wolken,nebel[,tageslicht] – Tests, die Wetter prüfen, setzen es selbst
//   TF_TEST_SEED     Zufallsfolge der Spielwürfe (Vorgabe 1)
// Die Zeitzone wird einmal im Hauptprozess bestimmt (TF_TEST_TZ) und an die Kindprozesse vererbt.
import { testClockZone } from "@tidefront/game-core";

const env = process.env;
env.TF_TEST_MODE = "1";
env.TF_TEST_WEATHER ??= "ruhig";
env.TF_TEST_SEED ??= "1";
if (!env.TF_TEST_TZ) {
  const clock = env.TF_TEST_CLOCK ?? "12:00";
  env.TF_TEST_TZ = clock === "echt" ? (env.TZ && !env.TZ.startsWith(":") ? env.TZ : "Europe/Berlin") : testClockZone(clock);
  const local = new Intl.DateTimeFormat("de-DE", { timeZone: env.TF_TEST_TZ, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(Date.now());
  console.error(`# Testumgebung: Uhr ${local} (${env.TF_TEST_TZ}), Wetter ${env.TF_TEST_WEATHER}, Seed ${env.TF_TEST_SEED}`);
}
env.TZ = env.TF_TEST_TZ; // Spielzeitzone (gameTimeZone) und Ortszeit des Prozesses

await import("../src/test-mode.ts");
