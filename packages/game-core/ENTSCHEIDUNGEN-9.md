# Entscheidungen 9

Jeder Entwickler hängt einen eigenen Abschnitt an.

## Zuverlässige Tests (Testumgebung: Uhr, Wetter, Zufall, Plätze, Wartehilfen)

Ziel: `npm test`, `npm run test:server` und die E2E-Suite scheitern nicht mehr an Tageszeit, echtem Wetter, Zufall
oder paralleler Last – grundsätzlich, nicht Test für Test. Echte Spieler merken nichts: alle Schalter wirken nur in
der Testumgebung.

**Ursachenklassen**

1. *Uhrzeit/Datum*: Tagesgrenzen (Tagesmerker, „morgen“, Tageswerte), Ruhezeit 23–7 Uhr, Nachtschild, Spielzeitzone.
2. *Echtes Wetter*: Wolken beim Satellitenüberflug, Sturm am Hafen (Luftmissionen starten nicht), Nebel verkürzt die
   Radarvorwarnung, Sonne/Wind beim Ökostrom.
3. *Zufall/Weltlage*: geheime Nest-Würfe, Kampf- und Kartellwürfe, zufällige Startplätze, belegte Küstenfelder und
   Nester durch parallel laufende Tests.
4. *Last/Timing*: geschätztes Antippen von Kartenfeldern (Ziehen, Maßstab raten, feste Wartezeiten), Oberfläche
   rechnet, bevor ihre Daten da sind.

**Maßnahmen**

- **Steuerbare Uhr über die Zeitzone** (`game-core/test-clock.ts`). Alle Tagesgrenzen hängen an der Ortszeit der
  Spielzeitzone (`gameTimeZone()` = `TZ`) bzw. der Zeitzone des Browsers. Statt die absolute Zeit zu verbiegen (eine
  injizierbare `now()`-Quelle würde Postgres' `now()`, Ereignis-Zeitstempel und die Uhr des Workers auseinanderreißen
  und ~150 Stellen in fremdem Spielcode anfassen), wählt die Testumgebung eine feste `Etc/GMT±N`-Zone, in der beim
  Start eine gewünschte Uhrzeit gilt: Vorgabe **12 Uhr**, ein Lauf bis zwei Stunden kreuzt weder Mitternacht noch die
  Ruhezeit. Node, Chromium und Postgres kennen dieselben Namen; Etc-Zonen haben keine Sommerzeit. Ganze Stunden, die
  Minuten laufen echt. Server-Tests: `TF_TEST_CLOCK` (Preload `engine/test/setup.ts`, je Testdatei bestimmt),
  E2E: `E2E_CLOCK` (`e2e/env.ts`, einmal im Hauptprozess bestimmt, Stack-`TZ` und `timezoneId` gleich). „echt“
  schaltet die Uhr ab. Tests der Produktionszeitzone (Spielwoche, Spieltag) setzen `Europe/Berlin` ausdrücklich
  (`engine/test/zone.ts`), „morgen 12 Uhr“ rechnet in der Spielzeitzone statt in UTC.
- **Festes Testwetter** als `balance.weather.fixed` (`game-core/weather.ts`): überall dasselbe Wetter, keine
  Systeme/Fronten, exakte Vorhersage. Es reist mit der Balance über `meta` in den Browser – Karte und Server rechnen
  gleich, ohne neue Schnittstelle. Vorgabe „ruhig, klar“ (Wind 0,2, Wolken 0,1, kein Nebel, Tageslicht 0,8 – auch
  Tageslicht fest, damit Solarstrom nicht an der echten Tageszeit hängt). Tests, die Wetter prüfen, setzen es selbst
  (`setTestWeather`, `weather.test.ts` schaltet für die ganze Datei auf das echte Wetterfeld; Ökostrom-Tagesbefehl
  nachts/bedeckt; Sturmzeit mit Wind 0,75 deterministisch statt zufällig). `TF_TEST_WEATHER`/`E2E_WEATHER`:
  `ruhig` | `echt` | `wind,wolken,nebel[,tageslicht]`.
- **Fester Zufall**: Preload setzt `TF_TEST_SEED` (Vorgabe 1) → `setRandomSeedSource(mulberry32)` für alle Spielwürfe.
  Im E2E-Stack bewusst kein fester Seed: bei drei parallelen Workern hängt die Reihenfolge der Würfe ohnehin von der
  Last ab; dort wird der Zustand ausdrücklich gesetzt (z. B. Nest mit mittlerem Wurf `midRoll`).
- **Schalter nur in der Testumgebung** (`engine/test-mode.ts`): wirken nur mit `TF_TEST_MODE=1` und nie unter
  `NODE_ENV=production` (setzt das Docker-Abbild); außerhalb entfernt `applyTestMode` sogar ein `fixed` aus der
  Balance. `setTestWeather` wirft außerhalb der Testumgebung. Abgesichert in `engine/test/test-mode.test.ts`.
- **Testplätze reservieren statt suchen** (`e2e/fixtures.ts`, `claimSpawn`): Heimathafen unter
  `pg_advisory_xact_lock` gewählt und als Missionszeile (`e2e-reserviert`, wie `reserveField`) reserviert; er hält
  12 Feldschritte Abstand zu den Häfen aller *laufenden* Tests (Gründungsfelder 3–7 Schritte + 4 Abstand). Bei
  `spawnNear: "nest"` wird das Nest mit reserviert (`player.nest`), bei `"founding"` liegt beim Reservieren ein freies
  Gründungsfeld daneben. Reservierungen fallen nach dem Test weg.
- **Wartehilfen statt Timeouts**: `tapHex` wartet auf den Kartenhaken (`map/view-hook.ts`, nur vite dev/E2E), der das
  Feld in die freie Mitte schiebt und seine Bildschirmposition liefert (`__tfMapAim`) – kein Ziehen, kein Raten, kein
  `waitForTimeout`. Geprüft wird weiter über „Feld c/r“.
- **Oberflächen-Wettlauf behoben** (Integrator-Hinweis, 33-anzeige-server): „Abbrechen“ in der Bauschlange ist gesperrt,
  bis `meta` (Balance) geladen ist; vorher fehlten Restzeit-Verlust und die mitgestrichenen Aufträge über dem Deckel
  der Kommandozentrale („voll erstattet“).
- **alliance.test.ts „Handel: Treuhand …“ und „Handelsstatistik …“ (Integrator-Hinweis 2)**: Ursache ist kein
  Zwischenspeicher und keine geteilte Ressource, sondern Zufall. Die Lieferung eines angenommenen Spielerangebots reist
  als Konvoi; beim Anlegen würfelt `createConvoy` mit `randomSeed()` (bisher crypto), ob das Kartell abfängt. Bei einem
  Treffer kommt weniger als 980 Stahl an, der Test bricht ab, und die Handelsstatistik (baut auf denselben Angeboten auf)
  scheitert mit. Nachgestellt durch einen erzwungenen Treffer (genau diese zwei Fehlschläge). Behoben doppelt: fester
  Seed im Preload, und der Test schaltet das Abfangen für seine Lieferung ausdrücklich ab.
- **Caches**: `MAP_CACHE_MS=0`, `ADMIN_CACHE_MS=0` waren im Stack schon gesetzt; nichts weiter nötig.
- Keine Wiederholungen (`retries: 0` bleibt), keine Prüfung abgeschwächt; zwei `test.skip` wegen echten Wetters sind
  jetzt harte Erwartungen (22-nester, 31-weltpolitik2).
