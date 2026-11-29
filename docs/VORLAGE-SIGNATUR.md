# Vorlage: Eigenständiges Spiel „Signatur“

**Status: FREIGEGEBEN** (29.11.2026) als Startwerte; Simulation darf Zahlen anpassen. Umsetzung Stufe 1 läuft. Weg A vom Nutzer gewählt: eigenständiges
Einzelspieler-Browserspiel im TIDEFRONT-Repository. Thema: Signaturen und Verwundbarkeit eines Kriegsschiffs. Angeregt
durch ein Lehrspiel aus dem Schiffbau-Studium; **eigene Regeln, eigene Karte, eigene Namen und Zahlen, nichts
übernommen.** Alle Zahlen sind Startwerte und werden vor der Umsetzung per Simulation geprüft (Abschnitt 11).

## 1. Ziel und Spielgefühl

- Ein Schiff, eine Fahrt durch feindliches Küstenwasser, **12 Züge, 10–15 Minuten**, Handy zuerst.
- Gewonnen wird nicht durch Feuerkraft, sondern indem man **nicht gefunden wird**, und wenn doch, indem man die
  **Kette vom Entdecken bis zum Treffer** unterbricht.
- Jede Entscheidung ist eine Abwägung: schnell ist laut, Radar an ist sichtbar, Radar aus ist blind.
- Nach der Fahrt zeigt die **Nachbesprechung**, wie der Gegner das Schiff gesehen hat. Das ist der Lerneffekt.

## 2. Die Karte

- Erfundener Sund („Kalvarsund“), Hexraster **13 × 9**, Start im Süden, Ausgang im Norden (Mission 1).
- Feldarten: **Tiefwasser**, **Flachwasser** (U-Boote meiden es, Minen möglich), **Engstelle**, **Land** (nicht
  befahrbar, verdeckt Sicht und Radar dahinter = Abschattung).
- Jede Fahrt erzeugt aus einem **Startwert (Seed)** Küstenverlauf-Variante, Bedrohungen und Wetter. Gleicher Seed =
  gleiche Fahrt.

## 3. Das Schiff

### 3.1 Schiffsklassen (v1: Korvette und Fregatte)

| Klasse | Rumpf | Kommando­punkte/Zug | Höchstfahrt | Radar | IR | Akustik | Magnetik | Sicht | Abstrahlung* |
|---|---|---|---|---|---|---|---|---|---|
| Korvette | 6 | 3 | 3 Hex | 3 | 3 | 3 | 3 | 2 | – |
| Fregatte | 8 | 3 | 3 Hex | 4 | 3 | 2 | 3 | 3 | – |
| Zerstörer (später) | 10 | 4 | 3 Hex | 5 | 4 | 2 | 4 | 4 | – |
| Versorger (später, Geleit) | 7 | – | 2 Hex | 5 | 3 | 4 | 4 | 5 | – |

Signaturen auf einer Skala **1 (kaum zu finden) bis 6 (leuchtet)**. *Abstrahlung hängt allein von der Haltung ab.

### 3.2 Haltung (jeden Zug wählbar)

| Einstellung | Wirkung | Kosten |
|---|---|---|
| **Fahrt** Schleich (1 Hex) | Akustik −1, IR −1 | – |
| Fahrt Marsch (2 Hex) | – | – |
| Fahrt Äußerste (3 Hex) | Akustik +2, IR +1, Sicht +1 (Bugwelle) | – |
| **Abstrahlung** Frei | Abstrahlung 5; eigenes Radar sieht Überwasser bis 4 Hex | – |
| Abstrahlung Begrenzt | Abstrahlung 3; Navigationsradar 1 Hex | – |
| Abstrahlung Still | Abstrahlung 1; nur passiv (Peilungen) | – |
| **Lage zur Bedrohung** Bug | Radar −2 gegenüber der gewählten Peilung | – |
| Lage Breitseite | Radar +1 | – |
| **IR-Unterdrückung** | IR −1 | 1 KP |
| **Entmagnetisierung** | Magnetik −2 (nur mit Ausrüstung) | 1 KP |
| **Abdunkeln** | Sicht −1 nachts, sonst wirkungslos | – |

Die Lage wird durch den Kurs bestimmt: Der Spieler wählt eine Bezugspeilung, das Spiel zeigt, welche Lage sich ergibt.

### 3.3 Signaturleiste

Immer sichtbar: sechs Balken mit Grundwert, aktuellem Wert und Wetteraufschlag. Unter jedem Balken die Sensoren,
die diese Signatur nutzen (Radar ← Küstenradar, Seefernaufklärer; Akustik ← U-Boot, Minen; …).

## 4. Umwelt

| Lage | Wirkung |
|---|---|
| Nacht | Sicht −2 für Gegner, eigene Sichtweite −1 |
| Dunst | Sicht −1, IR −1 |
| Seegang hoch | Radar −1 (Seegangsecho), Akustik −1 (Rauschen), Höchstfahrt 2 Hex |
| Überreichweite (Ducting) | Radarreichweiten +2 Hex, **für beide Seiten** |

Wetter wechselt höchstens zweimal pro Fahrt; eine Vorhersage mit Unsicherheit steht im Lagebrief.

## 5. Bedrohungen

| Bedrohung | Sensor (Signatur) | Reichweite | Ort | Waffe |
|---|---|---|---|---|
| Küstenradar | Radar | 5 Hex, Abschattung durch Land | fest | – (meldet) |
| Peilstation | Abstrahlung | 7 Hex, gibt nur Peilung | fest | – (meldet) |
| Seefernaufklärer | Radar, Sicht | 4 Hex | fliegt Streifen, ab Zug 3 | – (meldet) |
| Küstenfischer | Sicht | 2 Hex | treibt | – (meldet unzuverlässig) |
| Schnellboot | Sicht, Radar | 3 Hex | patrouilliert | Flugkörper kurz (4 Hex) |
| Flugkörperbatterie | – | – | versteckt an Land | Flugkörper (8 Hex), braucht Zielmeldung |
| U-Boot | Akustik | 3 Hex | Tiefwasser, langsam | Torpedo (2 Hex) |
| Minenfeld | Magnetik, Akustik | eigenes Feld | Flachwasser, verdeckt | Mine |

Was davon vorkommt, bestimmt die Schwierigkeit (Abschnitt 9). Der Spieler sieht Bedrohungen nur als
**Verdachtsmarke** („U-Boot?“, „Radar?“), bis er sie selbst erfasst oder eine Peilung bekommt.

## 6. Die Kette (Kern des Spiels)

Jede gegnerische Seite (nicht jeder Sensor einzeln) führt einen **Kettenstand 0–5** gegen das Schiff:

| Stand | Glied | Bedeutung | Anzeige beim Spieler |
|---|---|---|---|
| 0 | – | unbekannt | nichts |
| 1 | **Erfassen** | ein Sensor hat etwas | nur wenn eigene Peilung: „ESM: Radar auf 014 tastet“ |
| 2 | **Verfolgen** | Spur gehalten | „Radar auf 014 schaltet auf Verfolgung“ (GEFAHR) |
| 3 | **Melden** | Spur an Waffe übergeben | abgefangene Meldung (VORSICHT), nicht immer |
| 4 | **Zuweisen** | Waffe hat Feuerlösung | nur mit ESM: Feuerleitradar |
| 5 | **Wirkung** | Abschuss | „ANFLUG! 2 Flugkörper, Peilung 150“ |

### 6.1 Entdeckungswurf (jeder Zug, jeder Sensor in Reichweite)

**2W6 + Signatur − Entfernung (Hex) + Umwelt ≥ 10** → Sensor hat Kontakt.

- Kontakt in diesem Zug: Kette **+1** (höchstens bis 2 durch einen einzelnen Sensor; ab 3 braucht es eine Meldung
  an einen Schützen, Abschnitt 6.2).
- Kein Kontakt von irgendeinem Sensor: Kette **−1** (Spur reißt ab, verblasst).
- Seefernaufklärer und Küstenfischer melden immer; Küstenfischer mit 30 % Fehlmeldung (falsches Hex ±2).

### 6.2 Melden, Zuweisen, Wirkung

- Kette 2 → 3: automatisch, wenn ein Schütze (Batterie, Schnellboot) im Spiel ist. Meldungen tragen den **Ort zum
  Zeitpunkt der Meldung**.
- Kette 3 → 4: der Schütze braucht das Schiff in Waffenreichweite **und** eine Meldung, die höchstens 1 Zug alt ist.
- Kette 4 → 5: Abschuss im nächsten Zug, wenn die Spur noch steht.
- **Haken schlagen:** Wer im Zug nach einer Meldung mindestens 2 Hex mit Kursänderung ≥ 120° fährt, macht die Meldung
  ungültig (Kette fällt auf 2).

### 6.3 Eingriffe des Spielers (jedes Glied lässt sich brechen)

| Glied | Gegenmittel | Kosten |
|---|---|---|
| Erfassen | Haltung, Abschattung hinter Land, Wetter nutzen | Zeit |
| Verfolgen | **Störsender**: Kette −1 gegenüber Radarsensoren, aber Abstrahlung 6 für diesen Zug | 1 KP |
| Melden | Haken schlagen; Schnellboot/Fischer mit Bordgeschütz ausschalten (verrät Ort: Sicht +3) | 2 KP |
| Zuweisen | Abstrahlung Still + Kurswechsel | – |
| Wirkung | Abwehr (Abschnitt 7) | Munition, KP |

## 7. Abwehr

**Warnzeit** bestimmt die Zahl der Abwehrschritte gegen einen Flugkörperanflug:
- **lang** (eigenes Radar frei, Ziel ≥ 6 Hex entfernt): Flugabwehr-FK, Täuschkörper, Nahbereich
- **normal**: Täuschkörper, Nahbereich
- **kurz** (Abstrahlung still oder < 3 Hex): nur Nahbereich

| Mittel | Wirkung je Flugkörper | Vorrat (Fregatte) |
|---|---|---|
| Flugabwehr-FK | 55 % Abschuss, 2 FK je Ziel möglich | 8 |
| Täuschkörper | **35 % + 8 % je Punkt, den die passende Signatur unter 5 liegt** (Radarsuchkopf → Radar, IR-Suchkopf → IR) | 6 Salven |
| Nahbereich | 45 % Abschuss | unbegrenzt, 1× je FK |

Dies ist die zweite Lehre: **Geringe Signatur macht auch die Täuschung wirksamer.**

Torpedo: Ausweichen 30 % bei Äußerster Fahrt, Schlepptäuschkörper (Ausrüstung) +35 %. Mine: kein Wurf, Treffer
bei Einfahrt, wenn **2W6 + max(Magnetik, Akustik) ≥ 9**.

### 7.1 Schaden

| Treffer | Rumpf |
|---|---|
| Flugkörper | −3 |
| Torpedo | −5 |
| Mine | −4 |

Jeder Treffer: **Feuer an Bord** (IR +2, Sicht +1) bis zur Brandbekämpfung (2 KP). Rumpf ≤ ⅓: Höchstfahrt
Schleich. Rumpf 0: gesunken.

## 8. Vor dem Auslaufen: Lagebrief und Ausrüstung

- **Lagebrief**: Text und Karte mit vermuteten Bedrohungen. Auf Normal ist **eine** Angabe falsch (fehlt oder zuviel).
- **Ausrüstung**: 10 Punkte, frei verteilbar:

| Ausrüstung | Wirkung | Punkte |
|---|---|---|
| Radarabsorbierende Beschichtung | Radar −1 dauerhaft | 3 |
| Abgaskühlung | IR −1 dauerhaft | 3 |
| Schwingungsentkoppelte Maschinen | Akustik −1 dauerhaft | 3 |
| Entmagnetisierungsanlage | ermöglicht Entmagnetisierung | 2 |
| Zusätzliche Flugabwehr-FK | +4 | 2 |
| Zusätzliche Täuschkörper | +3 Salven | 1 |
| Störsender | ermöglicht Stören | 2 |
| Schleppsonar | erfasst U-Boote bis 3 Hex bei Schleichfahrt | 2 |
| Schlepptäuschkörper | gegen Torpedos | 1 |
| Bordhubschrauber | 1× pro Fahrt Aufklärung 4 Hex, im Startzug Radar +1, Sicht +1 | 3 |

## 9. Missionen und Schwierigkeit

| Mission | Ziel | Stufe |
|---|---|---|
| **Durchbruch** | Ausgang im Norden in 12 Zügen erreichen | v1 |
| **Lauschposten** | 3 Züge in einem Zielfeld still liegen (Abstrahlung still), dann zurück | v1 |
| Geleit | Versorger (folgt automatisch) heil durchbringen | später |
| Minenlücke | Flachwasser-Durchfahrt mit Minenfeld | später |

| Schwierigkeit | Bedrohungen | Lagebrief | Entdeckungsschwelle |
|---|---|---|---|
| Leicht | 3–4, keine Batterie | richtig | 11 |
| Normal | 5–6 | 1 Angabe falsch | 10 |
| Schwer | 7–8 | 2 Angaben falsch | 9 |

## 10. Nachbesprechung und Wertung

- **Karte aus Gegnersicht**: jede Meldung, jeder Kontakt mit Zug und Ursache („Zug 3: Küstenradar, Radar 5 bei
  Breitseite, Überreichweite“).
- **Kettenverlauf** als Linie über die 12 Züge, höchster Stand markiert.
- **Welche Signatur hat dich verraten?** Anteil je Signatur an allen Kontakten.
- Wertung: Ziel erreicht 500, je übriger Zug 30, je Rumpfpunkt 40, je Zug mit Kette 0 20, Abzug je abgefeuertem
  Abwehrmittel 5. Rang: Schatten / Lotse / Kommandant / Entdeckt / Versenkt.
- **Tagesfahrt**: täglicher Seed, gleiche Fahrt für alle; Ergebnis als kurzer Text zum Teilen
  („Signatur 29.11. · Durchbruch · 10 Züge · 0 Treffer · Kette max. 2“).
- **Lehrmodus** (standardmäßig **aus**, zuschaltbar): zeigt bei jedem Wurf die Wahrscheinlichkeit („Küstenradar findet dich mit 42 %“).

## 11. Prüfung vor der Umsetzung

Simulation mit drei Spielweisen, je 2000 Seeds pro Schwierigkeit:
- **Rennfahrer**: immer Äußerste, Radar frei → Ziel Normal: **unter 20 %** Erfolg
- **Vorsichtiger**: Marsch, begrenzt, Bug zur bekannten Bedrohung → Ziel Normal: **50–65 %**
- **Kluger**: Haltung je nach Lage, Abschattung, Haken → Ziel Normal: **75–85 %**, Schwer 45–60 %

Weichen die Werte ab, werden Schwelle (10), Reichweiten und Täuschkörperformel angepasst und hier nachgetragen.

## 12. Technik

- `packages/signatur-core`: Regeln als reine Funktionen, Zufall aus Seed (deterministisch), Tests mit `node --test`,
  Simulation `sim/`. Keine Fremdpakete, wie `game-core`.
- `apps/signatur`: Vite, React, Tailwind, Karte als SVG (kein PixiJS nötig), PWA offline, Spielstand im Browser.
  Nutzt Farben und Schrift von TIDEFRONT.
- Kein Server nötig; Auslieferung **eigenständig** als statische Dateien in eigenem Container (nginx), getrennt von TIDEFRONT.

## 13. Umsetzungsstufen

1. **Kern**: Karte, Korvette und Fregatte, Haltung, Signaturleiste, Kette, Küstenradar, Peilstation,
   Seefernaufklärer, Batterie, U-Boot; Mission Durchbruch; einfache Nachbesprechung. Simulation.
2. **Tiefe**: Ausrüstung, Lagebrief mit Fehlern, Wetter, Schnellboot, Fischer, Minen, Schwierigkeiten, Lehrmodus,
   vollständige Nachbesprechung mit Gegnersicht.
3. **Mehr**: Mission Lauschposten, Tagesfahrt mit Teilen, Zerstörer, danach Geleit und Minenlücke.

## 14. Entscheidungen (29.11.2026)

1. Name: **Signatur**.
2. Lehrmodus: **standardmäßig aus**, in den Einstellungen zuschaltbar; Wahrscheinlichkeiten immer in der Nachbesprechung.
3. Auslieferung: **eigenständig** (eigener Container, eigene Adresse), nicht unter TIDEFRONT.
4. Bestenliste: offen, v1 nur lokal und Teilen als Text.
5. Zahlen und Regeln als Startwerte **freigegeben**; Stufe 1 starten.
