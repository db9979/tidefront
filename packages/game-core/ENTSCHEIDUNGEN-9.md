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
