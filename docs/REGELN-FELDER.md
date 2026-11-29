# Rohstofffelder (Welle 3 „Expansion“, Teil 1)

Teil der Regeln (`docs/REGELN.md`). Werte im Balance-Block `fields`; fehlt er, gibt es keine Felder.
Begründung und Simulation: `packages/game-core/ENTSCHEIDUNGEN-2.md`, Abschnitt J, und `sim/fields.ts`.

## Felder

- Rohstofffelder liegen auf **See** (nie an Land), vor den Küsten. Arten: **Ölfeld** (Treibstoff), **Erzbucht**
  (Stahl), **Fischgrund** (Proviant), **Elektronik-Wrack** (Elektronik – kein Wrackfeld zum Bergen). Stufen 1–3.
- Ertrag je Stunde (Stufe 1/2/3): Ölfeld 42/70/105 Treibstoff, Erzbucht 75/125/190 Stahl, Fischgrund 125/210/315
  Proviant, Elektronik-Wrack 25/42/63 Elektronik (gleicher Wert zum Richtpreis).
- Verteilung deterministisch aus einer festen Kandidatenliste (Seed `siteSeed`, Abstand ≥ 230 km). Aktiv sind `count`
  (28) Felder; bevorzugt dort, wo Häfen mehrerer Spieler im Umkreis von `preferKm` (700 km) liegen, nie näher als
  `minKmFromBase` (220 km) an einem Hafen. Neutrale Felder, die durch einen neuen Hafen zu nah liegen oder seit einem
  Tag ohne Hafen in Reichweite sind (wenn es bessere Plätze gibt), ziehen um. Saisonwechsel: alle Felder neu, Besitz
  und Feldpunkte verfallen.

## Einnehmen

1. **Aufklärung** (normale Missionsart, Ziel: das Feld) zeigt Wache bzw. Besatzung und Besitzer.
2. **Besetzen** (eigene Missionsart): nur Schiffe; mindestens ein bewaffnetes, zusammen ≥ `minGarrisonCommandPoints`
   (6) Kommandopunkte. Neutrale Felder bewacht eine Kartell-Wache (4/8/14 Schnellboote, Seekampf wie bei einem Nest,
   schwächer). Besetzte Felder anderer Spieler: Kampf gegen deren Besatzung (mit deren Modifikatoren).
   Schutzregeln wie beim Überfall: nicht gegen Verbündete oder Paktpartner, nicht gegen einen geschützten Besitzer
   (Schutz seines Heimathafens); das Auslaufen hebt den eigenen Nachtschild auf.
3. Nach dem Sieg bleibt die **Mindestbesatzung** (kleinste Auswahl bewaffneter Kampfschiffe ≥ 6 KP) oder auf Wunsch
   („Ganzer Verband bleibt“) alle Schiffe als Besatzung; der Rest fährt heim. Reichen die Überlebenden nicht oder ist
   die Höchstzahl erreicht, ist das Feld danach neutral und unbewacht.
4. Die Besatzung ist eine Mission im Status „stationiert“: sie **belegt einen Missionsplatz**, ihr Unterhalt läuft
   weiter, sie verteidigt das Feld (gegen Spieler ohne die Geleitabteilung, siehe Ertrag).
   **Admiral:** Aufklärung, Besetzen und Verstärkung können einen Admiral mitnehmen (Missionsrolle wie bei jedem
   Verband: Kampf, Tempo, Treibstoff …). Nach der Einnahme bleibt er bei der Besatzung (Status „unterwegs“, kein
   Hafenkommandant, keine andere Mission) und führt sie bei jedem Angriff auf das Feld (Spieler und Kartell; Erfahrung
   und Schicksalswurf wie gewohnt), nicht die Geleitabteilung. Er kehrt mit der Besatzung heim (Rückruf, Niederlage)
   oder allein: **Admiral abziehen** (Feld bzw. Admiralsansicht, Befehl `fields.admiralRecall`) schickt ihn auf einem
   Kurierboot in den Hafen des Felds – Fahrzeit Entfernung ÷ Geschwindigkeit des schnellsten Schiffs (Korvette,
   60 km/h), ohne Treibstoff und ohne Missionsplatz. Bis zur Ankunft ist er „unterwegs“, danach bereit; die Besatzung
   hält das Feld ohne ihn, ein anderer Admiral kann sie per Verstärkung übernehmen. Ein gefangener Admiral kann nicht
   abziehen (`admiral_busy`); ohne Admiral `field_no_admiral`.
   Eine Verstärkung mit Admiral übergibt ihn der Besatzung, wenn sie keinen hat (aus einem anderen Hafen wechselt er
   dabei in den Hafen des Felds); hat sie schon einen, ist das Auslaufen gesperrt (`field_has_admiral`) bzw. die
   Verstärkung kehrt bei Ankunft um.
   **Verstärkung:** „Besetzen“ gegen ein eigenes Feld mit Besatzung schickt Schiffe ohne Kampf hin (nur Schiffe, keine
   Mindeststärke, keine Höchstzahl-Prüfung, Treibstoff für Hin- und Rückweg wie beim Besetzen). Bei Ankunft gehören
   sie zur Besatzung und kehren mit ihr heim. Kommen sie aus einem anderen eigenen Hafen, wechseln sie in den Hafen
   des Felds (Veteranen gewichtet gemischt wie bei der Verlegung). Ist das Feld bei Ankunft nicht mehr eigen, fährt
   der Verband heim. Ein Besetzen-Verband, der ein inzwischen eigenes Feld erreicht, verstärkt ebenso. **Rückruf** (Truppen → Meine Felder oder Infoblatt): das Feld wird neutral, der
   angefangene Ertrag geht noch als Konvoi heim. Ohne Wache kehrt das Kartell nach `guardRespawnHours` (6 h) zurück.
5. Felder gehören einem Spieler **und** einem Heimathafen (dem Hafen, der sie genommen hat); dorthin gehen Ertrag und
   Unterhalt.

## Ertrag und Unterhalt

- Alle `deliveryHours` (4 h) wird abgerechnet: Ertrag × Rangfaktor × Zonenbonus läuft als **Konvoi** (Art „Feld“,
  `convoySpeedKmh` 40 km/h) zum Heimathafen. Das Kartell fängt wie bei anderen Konvois gelegentlich ab,
  Kriegsgegner können ihn abfangen. Eine **Blockade** des Heimathafens hält ihn zurück. Minen wirken nicht.
- **Geleitabteilung** (Truppen → Meine Felder → Geleit einteilen): Schiffe der Besatzung, die die Ertragskonvois
  begleiten und bei Abfangversuchen (Kartell, Kriegsgegner) wie ein Geleitschutz kämpfen (mit den Modifikatoren des
  Hafens des Felds). Was bleibt, muss eine gültige Besatzung sein (bewaffnet, ≥ `escortMinRemainCommandPoints` = 6
  Kommandopunkte). Kein Treibstoff, keine eigene Mission. Gilt ab dem nächsten Konvoi.
  - **Aufteilung:** Fahren mehrere Ertragskonvois desselben Felds gleichzeitig (bei 450 km etwa drei), teilt sich die
    Abteilung im Moment des Kampfs auf alle fahrenden Konvois, die mit Geleit ausgelaufen sind und es noch haben: je
    Schiffstyp anteilig nach Warenwert, Reste nach der Größe des Bruchteils (bei Gleichstand der ältere Konvoi). Jedes
    Schiff fährt mit genau einem Konvoi; ein Konvoi allein hat die ganze Abteilung. Verluste fehlen der Besatzung und
    der Abteilung. Eine Abteilung mit weniger Schiffen als gleichzeitig fahrenden Konvois lässt also manche Konvois
    ohne Schutz.
  - **Verteidigung des Felds:** Gegen **Kartellangriffe** (eine Stunde vorher gemeldet) kämpft die ganze Besatzung
    einschließlich Abteilung – auch wenn gerade kein Konvoi fährt. Gegen **Spielerangriffe** verteidigt nur die
    Besatzung ohne Abteilung. Fällt das Feld an einen Spieler, kehrt die Abteilung heim – sie war unterwegs.
- Unterhalt je Feld: 10/15/20 Proviant je Stunde (Stufe 1/2/3), vom Heimathafen (höchstens der Bestand).
- Bei Verlust des Felds durch Angriff verfällt der angefangene Zyklus.

## Bremse

- Höchstzahl: 1 + 1 je 4 Stufen der Hafenkommandantur (Stufe 0: keines), höchstens 5.
- Abnehmender Ertrag nach Reihenfolge der Einnahme: 100 / 85 / 70 / 55 / 45 %.

## Angriffe

- **Spieler**: „Angreifen“ auf der Karte (Missionsart Besetzen). Sieger übernimmt mit seiner Besatzung; die alte
  Besatzung ist vernichtet. Hält die Besatzung, bleiben ihre Verluste.
- **Radar-Vorwarnung**: Angriffe anderer Spieler auf ein besetztes Feld meldet das Radar des Hafens, dem das Feld
  gehört, `radarWarningFactor` (50 %) seiner Vorwarnzeit vor Ankunft (Strom, Sabotage, Nebel und Tarnung wie bei
  Häfen; einmal erkannt bleibt erkannt). Push und Systemnachricht; unter Meine Felder und im Infoblatt steht die
  Ankunft. Ohne Radar keine Vorwarnung.
- **Kartell**: je Lieferzyklus und besetztem Feld Chance `cartelRaidChance` (5 %); Ankunft nach
  `cartelRaidLeadMinutes` (60 min, Push und Nachricht vorab), Verband 9/12/18 Schnellboote ± 30 %. Es kämpft die ganze Besatzung einschließlich Geleitabteilung (und ihr Admiral). Unterliegt sie, wird das Feld neutral und das Kartell bewacht es wieder.
- Berichte für beide Seiten, Push und Systemnachricht an den Besitzer.
- **Auf der Karte**: Ein bedrohtes eigenes Feld trägt den Warnring wie der Hafen (rote Raute im Kreis) mit Schild
  „Kartell · 9 Schnellboote · 21:20“ bzw. „<Spieler> · Angriff · 21:20“ (Ankunft); Feldblatt, Meine Felder und Lage
  nennen Art, Stärke und Ankunft mit Countdown. Gezeigt wird nur, was der Besitzer weiß: Kartellangriffe ab der Meldung
  (Stärke wie in der Meldung, keine Route), Spielerangriffe erst nach der Radar-Vorwarnung (Angreifer und Ankunft, keine
  Stärke). Ein erkannter Angriff erscheint wie bei Häfen als Verband (REGELN-LAGEBILD 5.2): gestrichelte Kurslinie von
  seiner aktuellen Position zum Feld.

## Allianz-Einflusszone

- Felder derselben Allianz, die über Ketten mit Abstand ≤ `zoneLinkKm` (450 km) verbunden sind, bilden eine Zone
  (auf der Karte durch Linien und Hof sichtbar). Ab `zoneMinFields` (3) Feldern: +10 % Ertrag je Feld der Zone.
- Allianzwertung: +20 Punkte je besetztem Feld und Tag (am Saisonende zur Summe der Mitglieder addiert).

## Erfolge und Wochenziele

- Zähler `felder` (je Einnahme), Erfolg **Landnahme**: 1 / 5 / 20 Felder (Bronze/Silber/Gold).
- Zähler `feldertrag` (Wert eingelaufener Ertragskonvois zum Richtpreis): Wochenziel **Felderträge**
  (`docs/REGELN-ERFOLGE.md`).
