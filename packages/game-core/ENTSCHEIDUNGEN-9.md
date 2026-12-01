# game-core – Entscheidungen, Teil 9

Fortsetzung von `ENTSCHEIDUNGEN-8.md` (fast voll). Verbindlich bleibt `docs/REGELN.md`. Neue Abschnitte bitte hier anhängen.

## Kartenlinien am Hafenzeichen (Routen-Anker)

Befund: Seit Karte 2 (0.52.0) stehen Hafen- und Nestzeichen auf Küstenfeldern am Ufer (`markerXY`), Handelshäfen an
ihrer echten Lage; Missionslinien, Schiffs-/Flugzeugsymbole, Konvois usw. endeten weiter in der Feldmitte – oft im
Wasser neben dem Hafen.

- **Nur Darstellung:** Server, Entfernungen, Fahrzeiten, Nebel und Sichtprüfung rechnen unverändert mit den
  Feldmitten. Neues Modul `apps/web/src/map/anchor.ts` (ohne Pixi): `anchorXY` (Zeichenposition: Handelshafen an der
  echten Lage, sonst `markerXY`, das von `terrain.ts` dorthin umgezogen ist), `routePointsOnMap` (erster/letzter Punkt,
  der auf einer Feldmitte liegt, rückt auf das Zeichen; Zwischenpunkte und Wendepunkte bleiben), `pointOnMap`
  (bewegtes Symbol auf dem ersten/letzten Abschnitt steht auf demselben Anteil des gezeichneten Abschnitts – im Hafen
  also auf dem Hafenzeichen, unterwegs immer auf der Linie).
- **Angewendet:** Hafen-/Nestzeichen selbst (`HexMap`), eigene Missionen inkl. Kampagne, Aufklärung auf Sicht,
  Rückfahrt, Heimweg der Patrouille, Zielkreuz, Warnring (`movers.ts`), Seewege-Vorschau der Planung, Konvois mit
  Frachtschiff, Blockade-Ring, Minenfeld (`naval.ts`), Schatzschiff, Großflotte, Vorhuten, Belagerung
  (`world-events.ts`), Felder und Zonenlinien (`fields.ts`), Sensorringe der Häfen/Posten, fremde Verbände, Radarposten,
  Wegpunkte der Planung (`intel.ts`), Zielwinkel der Auswahl und Ring des aktiven Hafens (`selection.ts`).
- **Bewusst Feldmitte:** Feldumriss der Auswahl (das Feld selbst), Nebelfelder und deren Aussparung (Spiellogik wie der
  Server), Reichweitenkreis der Gründung (Regelreichweite), Zielregion der Großflotte, Kartenzentrierung (Oberflächentests
  rechnen damit). Tippen: Zeichen werden über `markerHexes` (jetzt `anchorXY`) getroffen, Verbände über die
  gezeichnete Symbolposition – beides passt.
- **Prüfhilfen:** `data-mission-ends` am Kartenhost (je Mission erster/letzter gezeichneter Punkt) und in der Entwicklung

  `window.__tfMapProbe` (Lage der Zeichen und Verbandssymbole); E2E `34-routen-anker.spec.ts`.

## Nutzerentscheide zu „Anzeige gegen Server“: Hafenkommandant, Kampfpunkte, Kasse, Gäste im Lagebild, Transport-Geleit (29.11.2026)

Grundlage: Prüfberichte Kampf (K-3, K-6, K-10), Wirtschaft (W-16), Handel (H-10) und der Abschnitt „Anzeige gegen Server“
in `ENTSCHEIDUNGEN-8.md`, wo diese Punkte zunächst nur als Text an das Server-Verhalten angeglichen waren. Keine
Schemaänderung, keine Balance-Änderung.

### 1. Der Hafenkommandant verteidigt immer (K-3)

- Server: `alliance-ops-battle.ts fightBase` (Sammelangriff auf einen Spielerhafen) und `world-events-run.ts
  worldEventAttack` (Großflotte greift einen Hafen an) holen wie der Einzelüberfall und der Kartell-Überfall
  `defenseAdmiral` (Kampfwerte der Rolle „defense“ über `combineModifiers`) und rechnen danach `admiralsAfterBattle`
  (Erfahrung nur bei Sieg, Beförderung, W20-Wurf bei deutlicher Niederlage). Der Bericht trägt `admirals.defender`; bei
  einem Sammelangriff sehen die Angreifer wie üblich nur Name und Rang (`hideOpponentAdmiral`).
- Der Angreifer eines Sammelangriffs hat weiterhin keinen Führer-Admiral (der Auftrag betraf die Verteidigung).
- `applyDefenseResult` bekommt wie beim Einzelüberfall die Modifikatoren ohne Admiral (Erholung, Wiederaufbau).
- Großflotte: Stationierte Verbündete kämpfen dort weiterhin nicht mit (unverändert; REGELN-SOZIAL nennt nur
  Spielerüberfall, Kartell und Sammelangriff).
- Texte: Handbuch (Admiral-Kapitel), REGELN.md (Admirale), Simulator „Eigener Hafen“ (Hinweis „verteidigt gegen jeden
  Angriff“). Der Simulator rechnete den Hafenkommandanten schon immer ein – jetzt stimmt das für alle Angriffsarten.
- Test: `packages/engine/test/hafenkommandant-immer.test.ts` (vorher rot, nachher grün).

### 2. Kampfpunkte nur für echte Verluste (W-16)

- `scoring.ts`: `netLosses(losses, returned)` – Verluste abzüglich Rückkehrer aus Lazarett, Reparatur und beschädigten
  Flugzeugen, nie negativ. `reportScore` rechnet **beide Seiten** damit (Angreifer erhält die endgültigen Verluste des
  Verteidigers, Verteidiger die des Angreifers): Der Grundsatz „nur echte Verluste“ gilt symmetrisch, wie beim
  Kartell-Verlust (`cartel-loss.ts`). `computeStandings` liest dazu `battle.attacker.returned`/`battle.defender.returned`.
- Weil die Rangliste aus den Berichten neu rechnet, gilt das rückwirkend für die laufende Saison (wie jede Wertungsregel).
- Kampfbericht: neue Zeile „Kampfpunkte gibt es nur für endgültige Verluste: … verliert endgültig …“ unter den Verlusten
  (BattleLog, `data-testid="battle-points"`). Bewusst ohne Punktzahl: Die Faktoren (Nester, Kartell, Spielerkampf,
  Kopfgeld, Paarbremse) hängen an der ganzen Saison.
- Texte: Handbuch (Wertung), REGELN.md (Wertung). Test: `scoring.test.ts` (rein und gegen die Datenbank).

### 3. Kasse ohne harte Obergrenze (H-10)

Nichts am Server geändert. Geprüft: Handbuch, Order-Hinweise und Kassenbalken sagen „bis zur Kasse lässt sich verkaufen“.
Zwei Texte sagten noch „höchstens so viele Taler“ und sind angeglichen: `lib/info.ts` (Hafenkommandantur) und
REGELN.md (Gebäude-Formeln).

### 4. Aufklärung meldet stationierte Verbündete (K-6, Folgeidee A)

- game-core `scout-guests.ts`: `scoutGuests(guests, balance, fog)` – Besitzer und Einheiten; klare Sicht genau, Nebel ab
  `weather.fogScoutFrom` auf 5 gerundet (`roughCount`, jetzt exportiert), dichter Nebel ab `fogScoutHeavy` nur die
  Größenklasse (`fleetSize`, klein/mittel/groß). Das ist die „Aufklärungsstufe“: dieselbe Unsicherheit wie bei den
  Einheiten des Hafens, eine Stufe gröber im dichten Nebel. `ScoutReport.guests` (optional; ältere Berichte ohne).
- Engine `scout-guests.ts`: `scoutGuestsAt` (nur lesen, keine Sperre) und `baseScout` (Aufklärungs-Lagebild mit Nebel,
  Desinformation und Gästen; aus `handlers.ts` herausgezogen, damit die Datei unter 500 Zeilen bleibt). Das Dossier
  „Erkunden“ meldet die Gäste immer genau. Desinformation verfälscht nur die Einheiten des Hafens, nicht die Gäste.
- `comfort.lastScout` liefert `guests`; Probekampf (`BattleSim`), Vorschlag „kleinster Verband“ (`PlanSuggest`), „Was fehlt
  zum Sieg?“ und Bericht → Simulator (`report-sim.ts fromScout`) addieren bekannte Gäste über `withScoutGuests` zu den
  Verteidigern (sie kämpfen unter den Werten des Gastgebers, wie `withGuests` am Server).
- `simNotConsidered(…, guests)`: „counted“ → kein Gäste-Hinweis mehr; „partial“ → „stationierte Verbündete, die nur als
  Größenklasse bekannt sind“; ohne Angabe (alter Bericht, freier Simulator) wie bisher „dort stationierte Verbündete“.
  „Forschung und Hafenkommandant des Ziels“ bleibt (bleibt geheim, Nutzerentscheid „Boni beidseitig geheim“).
- Anzeige: Bericht (ScoutView), Dossier und Mail (Abschnitt „Stationierte Verbündete“); Probekampf und Vorschlag nennen,
  welche Gäste eingerechnet sind.
- Bewusst nicht: Erkennung/Sichtung per Radar oder Satellit zeigen Gäste nicht (Lagebild der Karte speichert für Häfen
  nur den Schutzstatus); die Gäste kommen nur aus Aufklärung, Erkunden und Kampfbericht.
- Texte: REGELN-LAGEBILD.md 7, REGELN-SOZIAL.md (Anzeige), Handbuch (Aufklärung, Probekampf). Tests:
  `game-core/test/scout-guests.test.ts`, `engine/test/aufklaerung-gaeste.test.ts`.

### 5. Transport mit Geleit-Empfehlung (K-10, Folgeidee B)

- `components/TransportEscort.tsx` in der Ladungskarte der Transportplanung: derselbe Baustein `EscortAdvice` wie an der
  Börse (erwartete Kartellgruppe, Empfehlung mit Siegchance im Probekampf, Abwägung, „Empfehlung übernehmen“).
- Parameter wie der Server (`createConvoy` für Transporte): Kartellrisiko mit der Luftlinie Start–Ziel und dem Warenwert
  der Ladung, keine Börsen-Ermäßigung (`market: false`); Geleitfahrt mit der Weglänge über Wasser aus der Vorschau und
  der Zeit bis zur Rückkehr (ohne Vorschau Luftlinie und Konvoigeschwindigkeit).
- Das Geleit eines Transports sind die Kriegsschiffe im Verband selbst (`escort = Einheiten der Mission`). „Empfehlung
  übernehmen“ ersetzt deshalb nur die geleitfähigen Schiffe (`escortCapable`) im Verband; Landungsschiffe, Kolonieschiffe
  und Truppen bleiben. Die Kommandopunkte der Empfehlung rechnen gegen den ganzen Hafen (die Träger im Verband sind dabei
  nicht abgezogen; die Missionsvorschau meldet eine Überschreitung).
- E2E: `apps/web/e2e/34-transport-geleit.spec.ts`.

## Ruhige Karte: Wind dezent, Konvois gebündelt, Stapel, Ringe nur bei Auswahl (29.11.2026)

Befund (Bildschirmfoto Handy 390 px): Windpfeil auf jedem Feld, mehrere Konvoischiffe auf derselben Strecke, Nest,
Gruppe-III-Raute, Flugzeug und Schiff übereinander, großer gestrichelter Sichtkreis, viele gestrichelte Linien. Der Nutzer
hat alle vier Maßnahmen entschieden:

1. **Wind dezent** (`map/weather.ts`, `weather-geo.ts vaneOnField`): Windfahnen der Feldansicht nur auf jedem zweiten Feld
   (`(col + row)` gerade – festes Raster am Feld, steht beim Verschieben; versetzte Reihen ergeben ein gleichmäßiges
   Zickzack), kürzer (0,75 statt 0,9 Feldradius), gewöhnlicher Wind dünn und blass (1 px, Deckkraft 0,4). Starker Wind
   (Schiffe gebremst, `stormShare > 0`) und Sturm kräftig in Siegelrot (1,7 px, 0,9). Übersicht: Windfahnen erst ab
   Zoom 0,32 (`VANE_FROM`, vorher 0,25), darunter ganz aus; dieselbe Zweiteilung blass/kräftig.
2. **Konvois bündeln** (`map/stack.ts convoyBundles`, `map/naval.ts`): gleicher Start, gleiches Ziel (also gleiche
   Richtung) und gleiche Art (eigen/feindlich/fremd) → ein Zeichen am vordersten Konvoi (größter Anteil der Fahrt), Strecke
   nur einmal und gedämpft (Deckkraft 0,4). Chip „×n“. Tippen zeigt die Liste der Konvois mit Ankunftszeit; ein Eintrag
   wählt das Feld an dessen Position (bestehendes Infoblatt `NavalSheet`). Fremde Sichtungen ohne Strecke bleiben einzeln.
   Analog zur Bündelung der Felderträge in `engine/src/lage.ts`.
3. **Stapel statt Überlappung** (`map/stack.ts stackGroups`, `map/stack-layer.ts`, `map/StackList.tsx`): Jedes Objekt ist
   eine Einheit (Zeichen, Übersichtspunkt und Schild zusammen). Liegen Einheiten am Bildschirm näher als etwa ein
   Zeichendurchmesser (24 px, wächst mit dem Zoom wie die Zeichen bis 31 px; Übersicht 9 px), bleibt die wichtigste
   stehen (Rangfolge: eigener Hafen, Weltereignis, fremder Hafen, Nest, eigener Verband, fremder Verband, Konvoi, Feld,
   Posten, Mine, Wrack); die übrigen werden ausgeblendet, am Zeichen erscheint ein Chip mit der Gesamtzahl. Ab Zoom 1,8
   (`STACK_UNTIL`) wieder alles einzeln. Tippen: liegen alle Einträge auf einem Feld (z. B. Nest und fremder Verband im
   selben Feld), wird direkt das Feld gewählt; sonst Auswahlliste am Stapel (Feld wählen bzw. Missionsblatt öffnen).
   Eigener Hafen: immer sichtbar und Anführer (`keep`), liegt mit Namen in einer eigenen obersten Ebene über den
   Verbänden; darüber nur die Chips. Positionen ändern sich nicht – Linien schließen weiter am Zeichen an
   (Routen-Anker, `data-mission-ends`, E2E 34 unverändert grün). Blockade- und Belagerungsringe gehören zu keiner Einheit.
   Der gewählte Verband führt seinen Stapel (bleibt sichtbar, mit pulsierendem Ring und Bordsicht).
   Leistung: Gruppenbildung über ein Gitter mit Zellen in Schwellwertgröße (linear), nur bei Zoom- oder Datenänderung und
   für bewegte Verbände höchstens einmal je Sekunde; neu gelayoutet wird nur, wenn sich die Stapel ändern. Je Takt werden
   nur die Chips an die (bewegten) Anführer gesetzt.
4. **Ringe nur bei Auswahl**: Bordsicht eines Verbands nur beim gewählten Verband (`movers.ts`; der Nebel spart die Sicht
   aller Verbände weiter aus), Reichweiten von Hafen, Posten und Allianz nur für das gewählte Feld (`intel.ts rescale(sc,
   sel)`). Der Schalter in „Ebenen“ heißt jetzt „Alle Reichweiten (sonst nur Auswahl)“ und ist anfangs aus
   (`tf-sensoren` = „an“ zeigt alle). Satellitenstreifen bleiben immer sichtbar (keine Kreise). Gestrichelte Strecken
   eigener Verbände dünn und gedämpft (1,1 px, 0,55, ohne Papier-Saum), der gewählte Verband kräftig (2,4 px, mit Saum).

Hell und dunkel: Chips in Tinte mit Papierschrift aus dem Farbsatz (`symbols.ts`, beim Aufbau gelesen), Legende mit
`--tf-art-ink/paper`. Texte: Legende, Handbuch-Kapitel Lagebild, Sichtungen, `docs/REGELN-LAGEBILD.md`.

Prüfhilfen: `__tfMapProbe.stacks()` (Anführer, Mitglieder, Zahl, Lage, Chip sichtbar) und `ships()` mit `visible`. Die
Auswahlliste trägt `data-testid="map-stapel"`, Einträge `data-hex`; `tapHex` (e2e/fixtures.ts) wählt dort das Ziel.
Tests: `game-core/test/karte-stapel.test.ts` (Gruppen, Zoom, eigener Hafen, Gitter gegen paarweise, Bündel,
Windraster), E2E `35-karte-ruhe.spec.ts` (Stapel am Nest mit zwei Verbänden, Liste → Missionsblatt, Konvoibündel ×4 →
Liste → Infoblatt, nah wieder einzeln, Schalter aus; mit `TF_RUHE_SHOTS` Bildschirmfotos hell/dunkel).

Bewusst nicht: Auffächern der Zeichen auf der Karte (stattdessen Auswahlliste, barrierearm und testbar); Bündel über
verschiedene Strecken; Linien von Weltereignissen und Feldzonen unverändert.

### Nachtrag: Regen, Hafennamen, Chip-Lage (Nutzerentscheid nach Durchsicht der Fotos)

- Bestätigt: Schalter „Alle Reichweiten“ für alle anfangs aus; Satellitenstreifen immer sichtbar; Stapel-Tipp als Liste.
- **Regenschraffur „///“ dezent** (`weather.ts`, `weather-geo.ts rainOnField`): blass wie gewöhnlicher Wind (1 px,
  Deckkraft 0,35) und nur auf den Feldern ohne Windfahne (`rainOnField` = nicht `vaneOnField`, versetztes Raster: Wind
  und Regen nie auf demselben Feld); in der Übersicht nur in den Zellen ohne Windfahne. Sturm bleibt deutlich (Wimpel,
  rote Fläche und Rand).
- **Hafennamen weichen aus** (`lod.ts`, Feld `solid`): Hafenzeichen (Handelshäfen, fremde Häfen, auch ihre
  Übersichtspunkte) belegen in der Kollisionsprüfung zuerst Platz, ohne selbst ausgeblendet zu werden. Namensschilder,
  die ein fremdes Hafenzeichen überdecken, spiegeln nach oben oder werden ausgeblendet; das eigene Namensschild
  (immer sichtbar) spiegelt nach oben, wenn dort frei ist. Schild und Zeichen desselben Hafens stören sich nicht.
- **Stapel-Chip weicht aus** (`stack.ts chipSide`, `stack-layer.ts`): Der Chip sitzt rechts oben; überdeckt er dort ein
  sichtbares Nachbarzeichen, ein Namensschild (auch das eigene Hafenschild) oder ein Handelshafenzeichen, nimmt er die
  erste freie Seite (links oben, unten rechts/links, seitlich), sonst die mit der kleinsten Überdeckung. Gerechnet in
  `compute()` (Zoom-/Datenänderung, höchstens einmal je Sekunde), nicht je Takt.
- Tests: `karte-stapel.test.ts` (Regenraster, chipSide), E2E `35-karte-ruhe` „Hafen neben einem Handelshafen –
  Namensschilder überlappen nicht“ (Bildschirmrechtecke der sichtbaren Schilder bei drei Zoomstufen).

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
  `waitForTimeout`. Felder mit Zeichen (Hafen, Nest) zielt er seit den Routen-Ankern auf das Zeichen am Ufer
  (`__tfMapProbe`). Geprüft wird weiter über „Feld c/r“; bei Fehltreffer (Symbol darüber) wird an anderer Stelle der
  Fläche neu gezielt. Behebt auch 20-saisonfinale „Feld 55/21 nicht getroffen“ (Integrator-Hinweis 3).
- **Oberflächen-Wettlauf behoben** (Integrator-Hinweis, 33-anzeige-server): „Abbrechen“ in der Bauschlange ist gesperrt,
  bis `meta` (Balance) geladen ist; vorher fehlten Restzeit-Verlust und die mitgestrichenen Aufträge über dem Deckel
  der Kommandozentrale („voll erstattet“).
- **alliance.test.ts „Handel: Treuhand …“ und „Handelsstatistik …“ (Integrator-Hinweis 2)**: Ursache ist kein
  Zwischenspeicher und keine geteilte Ressource, sondern Zufall. Die Lieferung eines angenommenen Spielerangebots reist
  als Konvoi; beim Anlegen würfelt `createConvoy` mit `randomSeed()` (bisher crypto), ob das Kartell abfängt. Bei einem
  Treffer kommt weniger als 980 Stahl an, der Test bricht ab, und die Handelsstatistik (baut auf denselben Angeboten auf)
  scheitert mit. Nachgestellt durch einen erzwungenen Treffer (genau diese zwei Fehlschläge). Behoben doppelt: fester
  Seed im Preload, und der Test schaltet das Abfangen für seine Lieferung ausdrücklich ab.
- **contracts.test „Absprache-Schutz“ (field_taken) und lage-since „Rückkehrkarte“ (Integrator-Hinweis 4):**
  `human()` zählte Küstenfelder über die statische Karte fort; KI-Häfen entstehen zur Laufzeit → jetzt freie Felder aus
  dem Datenbankstand mit Ausweichen bei `field_taken` (`engine/test/coast.ts`, `chooseFreeBase`). Zusammenfassungs-
  einträge bekamen ihren Zeitstempel von der Datenbankuhr (Docker-VM), die Leser (`buildSummary`, `lageSince`) filtern bis
  `Date.now()` der Prozessuhr – geht die Datenbank vor, fällt ein eben geschriebener Eintrag aus dem Fenster.
  `recordSummaryEntry` schreibt `created_at` jetzt aus der Prozessuhr (dieselbe Uhr wie die Leser; für Spieler gleich).
- **Lauf mit Uhr 23:55** fand zwei echte Mitternachtsabhängigkeiten in `welle2.test.ts` (Tagesschnappschuss „einmal je
  Tag“ mit `now + 1 min`, Admin-Bilanz mit dem Tag des Schnappschusses): beide rechnen jetzt mit heute 12 Uhr Spielzeit
  (`localTimeMs(12)`) statt `Date.now()`.
- **Caches**: `MAP_CACHE_MS=0`, `ADMIN_CACHE_MS=0` waren im Stack schon gesetzt; nichts weiter nötig.
- Keine Wiederholungen (`retries: 0` bleibt), keine Prüfung abgeschwächt; zwei `test.skip` wegen echten Wetters sind
  jetzt harte Erwartungen (22-nester, 31-weltpolitik2).
- **Stapel (Ruhige Karte, von main):** Tippen auf dicht liegende Zeichen öffnet eine Auswahlliste; `tapHex` und
  26-navigation wählen dann den Zieleintrag bzw. den ersten. Neue Tests mit festem Spawnort neben einem Nachbarhafen:
  `spawnNear: "nachbar"` (erreichbares freies Küstenfeld in 170–260 km; 20-kopfgeld, 34-transport-geleit).
- **Leistungsmessung** (32-karte-darstellung „Leistung …“, Blockade des Hauptthreads in ms) läuft als eigenes
  Playwright-Projekt `leistung` erst nach allen anderen Tests (`dependencies`), nicht mehr neben drei parallelen
  Workern; Grenzwerte unverändert. Einzeln: `npm run e2e -- --project leistung --no-deps`.
- **Verbleibende Risiken:** Uhr nur in ganzen Stunden (Etc/GMT); ein Lauf länger als ~2 h kreuzt auch mit 12 Uhr eine
  Grenze. E2E-Stack ohne festen Seed (Würfe hängen von der Reihenfolge paralleler Worker ab) – Tests müssen Zustände wie
  Nest-Würfe weiter ausdrücklich setzen. Der erste Aufbau der großen Karte (1440 px) blockiert den Hauptfaden unter Last
  mehrere Sekunden (29-huelle wartet deshalb bis 30 s auf den Knopf) – ein Leistungsthema der Oberfläche, kein Testfehler.
  Spieler, die Tests selbst per `chooseBase` anlegen (20-kopfgeld, 32-alles-andere, 10-befunde), liegen in der Zone ihres
  eigenen Test-Hafens, sind aber nicht eigens reserviert. Häfen beendeter Tests bleiben stehen (Reservierung gilt nur für
  laufende Tests). 35-karte-ruhe „Hafen neben einem Handelshafen“ (anderer Entwickler) überspringt sich je nach Startplatz.

## Rohstoffbalance: Chipfabrik 60 statt 45 (Balance v1.39, 30.11.2026)

Anlass: Live-Saison (Tag 4) mit Elektronik-Engpass (Lager 4 h Produktion) und Proviant-Überschuss (77 h, KI 42 % Füllgrad,
Börsenpreis unter Richtwert). Ursache in den Grundwerten: Anteil an der Produktion je Stufe Stahl 39 / Treibstoff 20 /
Elektronik 15 / Proviant 26 %, Anteil an den Baukosten aller Gebäude bis Stufe 6 aber 54 / 15 / 26 / 4 %.

Saisonlauf (`npm run sim:saison`, 42 Tage, drei KI-Spieler; Varianten per Wrapper, der `balance` vor dem Lauf ändert),
Summe der KI-Punkte an Tag 35, Lager in Stunden Produktion (Mittel Tag 21/28):

| Variante | Seed | Punkte | Ausbau | Elektronik h | Proviant h |
|---|---|---|---|---|---|
| Basis | 4242 | 74.525 | 40.357 | 44/47 | 90/88 |
| Chipfabrik 60 | 4242 | 82.843 (+11 %) | 44.785 | 33/34 | 71/68 |
| Chipfabrik 60, Unterhalt ×2,5 | 4242 | 59.500 (−20 %) | 33.600 | 56/66 | 108/129 |
| Chipfabrik 60, Versorgungshof 65 | 4242 | 73.867 (−1 %) | 39.624 | 44/47 | 76/105 |
| Basis | 777 | 77.321 | 40.616 | 44/45 | 83/109 |
| Chipfabrik 60 | 777 | 80.851 (+5 %) | 44.026 | 43/38 | 55/68 |

Entscheidung: **Chipfabrik `perHour` 45 → 60.** In beiden Seeds mehr Ausbau (+8 bis +11 %), Proviant staut sich weniger,
weil weniger Ware in Elektronik getauscht werden muss. Verworfen: höherer Unterhalt (frisst Produktion, bremst Militär
und Nester, Proviant wird dadurch nicht gebraucht) und Versorgungshof 65 (hebt den Gewinn der Chipfabrik wieder auf; die
KI verkauft Proviant für Taler). Offen: ein echter Proviant-Verbrauch (z. B. Proviant in Baukosten oder Forschung) –
erst mit Simulation entscheiden. Wächter in allen Läufen gleich (nur die bekannte Warnung „KI-Sieg über Nest 6“).

Nachtrag Proviant-Verbrauch (30.11.2026, Basis v1.39): Kein Gebäude kostet direkt Proviant, nur die Kostenverschiebung
(`building.costShift`, 3 %/Stufe bis 35 % des Stahls, davon 35 % auf Proviant). Geprüft, Seed 4242, Punkte der KI an Tag 35:
Basis 74.174 (KZ 10/10/10, 2 Warnungen) · P1 Verschiebung nur auf Proviant (Baukosten-Anteil Proviant bis Stufe 10:
8 → 20 %) 70.006 (−6 %, KZ 9/8/8, 4 Warnungen: Lager > 48 h) · P2 dazu 5 %/Stufe bis 50 % (→ 31 %) 67.853 (−9 %, KZ
9/9/9, Nest 4 erst Tag 29). Proviant-Lager sanken nicht verlässlich (P2 Tag 28: 141 h). **Verworfen.** Hinweis: Der
Saisonlauf ist trotz gleichem Seed nicht deterministisch (Basis v1.39 mit Seed 4242 einmal 82.843, einmal 74.174
Punkte), Unterschiede unter ~10 % sind Rauschen; die Richtung war in beiden Varianten aber einheitlich schlechter.
Offene Idee: Proviant an Aktivität statt an den Ausbau binden (Verpflegung je Mission nach Truppenzahl und Dauer).

## Verpflegung je Mission (Balance v1.40, 01.12.2026)

Proviant an Aktivität statt an den Ausbau gebunden: Beim Auslaufen kostet ein Verband Proviant = Unterhalt je Stunde ×
Stunden unterwegs × `rations.perUpkeepHour` (Patrouille/Feldzug: ganze Fahrt). Saisonlauf, Punkte der KI an Tag 35:

| Variante | Seed 4242 | Seed 777 |
|---|---|---|
| Basis v1.39 | 81.569 | 78.223 |
| Faktor 1, KI ohne Reserve | 66.952 (−19 %) | 68.048 (−22 %) |
| Faktor 2, KI ohne Reserve | 66.021 (−20 %) | 62.855 (−28 %) |
| Faktor 0,5, KI mit Reserve | 87.061 (+7 %) | 84.194 (+8 %) |
| Faktor 1, KI mit Reserve | 83.452 (+2 %) | 87.472 (+12 %) |

(Basis der Läufe ohne Reserve: 83.023 / 86.939.) Ohne Reserve verkaufte die KI ihren Proviant und konnte danach nicht
auslaufen (Nestsiege halbiert). Mit Reserve (Proviant für 24 h Fahrt aller Einheiten, `bots-econ.ts rationReserve`)
kein Punkteverlust, keine neuen Warnungen. **Entscheidung: Faktor 1.** Proviant bekommt einen Zweck, der Spieler
trifft, die viel und weit fahren; wer daheim bleibt, merkt nichts. Der Überschuss wird nicht abgebaut, sondern als
Reserve gebunden (KI-Lager eher höher). Beobachten: Proviant-Füllgrad und Börsenpreis in der nächsten Saison.
