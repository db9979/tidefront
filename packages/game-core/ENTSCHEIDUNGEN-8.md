# game-core – Entscheidungen, Teil 8

Fortsetzung von `ENTSCHEIDUNGEN-7.md` (voll). Verbindlich bleibt `docs/REGELN.md`. Neue Abschnitte bitte hier anhängen.

## Weltpolitik Stufe 2: Sturmzeit, globaler Ruf, Ächtung; optischer Satellit sieht U-Boote (28.11.2026)

Auftrag: die bisher „nach einer Live-Saison“ verschobenen Punkte jetzt umsetzen (Grundlage `docs/VORLAGE-WELTPOLITIK.md`
mit den Nutzerentscheidungen am Ende, `docs/REGELN-WELTPOLITIK.md`; Lagebild `docs/REGELN-LAGEBILD.md` 5.6). Die
Balance-Version bleibt; im Block `politik` sind nur Werte ergänzt (`gezeit.kinds` + `sturmzeit`, `effects.sturmzeit`,
`seerat.aechtung` an, neuer Unterblock `ruf`). Wirtschaftswerte (Kosten, Produktion) unverändert.

### Sturmzeit

1. **Vierte Gezeit-Art im Plan-Würfel.** `weltlagePlan` würfelt schon eine Reihenfolge über *alle* Arten
   (gleichverteilt unter den Permutationen, deren erste Art nicht in `notFirst` steht) und nimmt die ersten drei – mit vier
   Arten kommen je Saison drei, keine doppelt, die Kartellfehde nie zuerst. Der Zufallsverbrauch bleibt gleich (ein Wurf
   für die Reihenfolge, je Fenster Streuung und Gut), die **Termine ändern sich nicht**: 200 Seeds, kleinster Abstand
   ≥ 5 Tage, frühester Beginn ≥ Tag 9,5, spätestes Ende ≤ Tag 31,5 (Test `politik-stufe2.test.ts`). Jede Art kommt in
   200 Seeds mindestens 100-mal vor. Laufende Saisons behalten ihren gespeicherten Plan.
2. **Nur Sturmschwelle und Sturmstärke, nie `systemEveryHours`.** `effects.sturmzeit`: `stormFrom` × 0,875 (0,8 → 0,7),
   `stormStrength` × 1,1 (Wind der Tiefs), dazu wie in der Vorlage Konvoi-Kartellchance × 0,5 und Schatzschiff-Gewicht × 2.
   Die Klemme 0,5 … 1,75 gilt auch hier.
3. **Wie das Wetterfeld die Sturmzeit kennt.** Das Wetter ist eine reine Funktion von Ort, Zeit und `weather`-Balance;
   33 Stellen lesen die globale Balance, der Client rechnet Karte, Vorhersage und Probekampf selbst. Statt alle Stellen auf
   `balanceAt(t)` umzustellen, trägt `setStormWindows` (`weather-storm.ts`) die Sturmzeit-Fenster des Plans ins
   Wetterfeld ein (`stormWindowsOf(base, plan)`: Zeitraum, Schwelle absolut, Stärke). `computeWeather` multipliziert im
   Fenster den Wind der Tiefs, `storm` und die Vorhersage nutzen `stormFromAt(wb, ms)`; der Zwischenspeicher je Ort und
   Minute trägt einen Schlüssel der Fenster. Damit rechnen Route bei Abfahrt, Kampf, Vorhersage und Karte zu *jedem*
   Zeitpunkt dasselbe, auch für die Zukunft (Vorhersage über das Fensterende hinaus). Eingetragen wird auf dem Server bei
   jedem `seasonPlan` (meta, Ansichten), höchstens minütlich aus `balanceNow`, in den Ereignissen politik_start/-end und
   seerat_close (Worker) und im Wartungslauf nach `ensurePolitikPlan`; im Client beim Laden von `meta`. `balanceAt` setzt
   zusätzlich `weather.stormFrom` der wirksamen Balance (Anzeige „jetzt“).
4. **Messung** (Winter, ganze Karte, 20 Tage, Stichprobe jede 7. Stunde): Felder mit Wind ≥ Sturmschwelle 0,14 % (≥ 0,7)
   bzw. praktisch 0 % (≥ 0,8) → mit Sturmzeit 0,45 %; Schiffsbremsung (Wind ≥ 0,5) 8,5 % → 10,1 %. Stärke 1,15 hätte 0,64 % /
   10,9 % ergeben. 1,1 bleibt spürbar (dreimal so viel Sturm), ohne die Fahrzeiten zu verzerren. Nebenwirkung: Windkraft
   liefert in den 72 h etwas mehr (kein Wirtschaftswert geändert).

### Globaler Ruf

5. **Gerechnet beim Lesen, kein Zähler.** Wie das Ansehen: aus Verträgen, Gesuchen, `trade_ledger` (Gebühren), Berichten
   (Schwachziel, Hilfe, Kartell-Abwehr), `blockade` und Merkern (`politik-ruf.ts`). Kein Job, keine Doppelbuchung; jede
   Buchung hat einen Beleg (`ref`). Eine Saison bringt einige Hundert Belege je Mensch – eine Abfrage je Quelle.
6. **Merker ohne neue Tabelle.** Pakt mit einem Menschen gekündigt (für den Paktbruch) und Ächtung liegen in
   `ansehen_merker` mit `ki_id = 0` (kein KI-Spieler), kinds `ruf_pakt_ende` (ref `pakt:<id>:<Erlöschen>:<Partei>`) und
   `aechtung` (ref `sitzung:<id>:<Ende>`). Das Ansehen filtert auf echte KI-IDs und sieht sie nicht. **Keine
   Schemaänderung** (eine eigene Tabelle `ruf_merker` war vorgesehen; ohne Migration lassen sich die Servertests nicht
   fahren, und die Zeilen passen in die vorhandene Form).
7. **Buchungen genau nach Vorlage 3.3**, Abweichungen:
   - *Handel* zählt die Gebühr je Geschäft mit genau einem Menschen (Börse, KI-Verträge). Geschäfte zwischen zwei Menschen
     (Spielerhandel, Spielerverträge) zählen gar nicht – einfacher und strenger als „Partner mit Absprache-Verbindung
     nicht“; Freunde können sich so keinen Ruf zuschieben. Gebühren in Waren zählen nicht.
   - *Schwachziel* liest `report.attacker.weakTarget` (nach der Kriegsprüfung gesetzt) und nur Überfälle auf Menschen;
     Sammelangriffe zählen nicht (die Schwachziel-Kürzung liegt dort nicht im Bericht je Teilnehmer).
   - *Blockade*: −3 je angefangenem Tag ab Beginn; Minen zählen nicht (nicht im Auftrag genannt, schwer einem Hafen
     zuzuordnen). Krieg wird zum Beginn der Blockade geprüft.
   - *Weltereignis-Beteiligung* (+4 in der Vorlage) ist nicht Teil der beauftragten Liste und fehlt vorerst.
   - *Anfängerschutz*: die ersten 7 Tage ab Anmeldung (nicht der Hafenschutz, der durch eigene Angriffe früher endet).
   - *Paktbruch* unter Menschen: Merker für alle Menschen der kündigenden Partei; Überfall auf ein Mitglied der
     Ex-Partei (Mitgliedschaft heute) oder Kriegserklärung der eigenen Partei an sie ≤ 48 h nach dem Erlöschen, einmal.
8. **Wirkung.** Berüchtigt ist jetzt Ruf ≤ −30 (ersetzt den Stufe-1-Ersatz „Mittel des Ansehens“, der nur ohne
   Balance-Block `ruf` gilt). Angesehen (≥ +30) hebt „Bekannt“ bei allen KI-Spielern auf „Vertraut“ (Bonus, Kontingent,
   Pakt); „Misstraut“ bleibt misstraut. Die Vorlage-Idee „Ansehen = Ruf + eigener Anteil ± 20“ ist bewusst nicht gebaut:
   sie hätte die Schwellen des laufenden Ansehens mitten in der Saison verschoben. Keine Wirkung auf Börsenpreise und
   Rang (Nutzerentscheid 7).
9. **Sichtbarkeit (Pranger-Schutz).** Eigener Ruf mit Verlauf unter Saison → Welt; in der Rangliste bei anderen nur das
   Zeichen der äußeren Stufen (Wert `null`), beim eigenen Eintrag mit Wert. Die Rangliste rechnet den Ruf aller 60 s neu.

### Ächtung

10. **Aktiviert** (`seerat.aechtung` an). Option nur in Wochensitzungen und nur, wenn es beim Öffnen Berüchtigte gibt
    (`withAechtung` beim seerat_open – so greift sie auch in der laufenden Saison, deren Sitzungen ohne die Option geplant
    wurden). Kein Name auf dem Stimmzettel: getroffen wird, wer beim Schluss berüchtigt ist (`aechtungTargets`). Normale
    Auszählung; die KI-Präferenzen enthalten die Ächtung nicht, die KI stimmt also nie dafür. Wirkung 72 h ab Schluss,
    höchstens bis zur Finale-Sperre; das Wochenfenster bleibt „Ruhige See“. Während der Ächtung lehnt auch der Freibeuter
    ab (Vorlage: „keine KI-Verträge und Gesuche“); Kopfgeld + 0,2 (Maximum, nicht Summe mit + 0,1). Ergebnis an alle ohne
    Namen („N berüchtigte Kapitäne“), die Geächteten erhalten eine eigene Nachricht. Stimmgewicht 1 je Mensch.

### Optischer Satellit sieht getauchte U-Boote

11. `liveLevelAt(…, "submarine")` nimmt den Streifen eines optischen Satelliten mit (Stufe Sichtung, nicht unter Wolken);
    Radarsatellit, Radar und Ausguck bleiben blind. `fleetsInSight` zählt die U-Boote dann bei der Größe mit und markiert
    reine U-Boot-Verbände `submerged` (Wissen, Karte, Sichtungen). Der Überflug schreibt sie wie alle Verbände ins Wissen.
    Server-Test mit einem eingefügten Verband, dessen Position zum Überflug (fast) genau auf einem klaren Feld liegt;
    die Testzeit wird wie in `lagebild3.test.ts` nach dem Wetter gewählt.

Fortsetzung von `ENTSCHEIDUNGEN-7.md`. Verbindlich bleibt `docs/REGELN.md`. Neue Abschnitte bitte hier anhängen (je Thema
ein eigener Abschnitt).

## Balance v1.38 – Welle 5 der Abschlussprüfung 0.38 („nach Live-Daten“, w5)

Grundlage: `.claude/review-0.22/ABSCHLUSS-0.38.json` (Plan Welle 5: AN-04, M-05, AN-08, M-04, ST-09, M-06, ST-14, ST-15,
M-08, ST-16, M-14, M-17), die Rollenberichte von Analyst, Mathematiker und Stratege, `ENTSCHEIDUNGEN-7.md` (v1.35–v1.37).
Ein Hebel je Problem. Gemessen mit `npm run sim` und `npm run sim:saison -- --strict` (Seed 4242, 42 Tage, 3 KI + 4 passive
Menschen). Der Saisonlauf ist trotz Seed nicht vollständig reproduzierbar (zwei Läufe desselben Stands weichen bei Kampf +
Beute um 2 Punkte und bei den Weltereignis-Wächtern ab); daher je Stand mindestens zwei Läufe.

### Neue Messung im Saisonlauf (`sim/saison-wirtschaft.ts`)

Je KI und Woche: Füllgrad (Bestand ÷ Lager), Lager in Stunden Produktion und ungenutzter Anteil (Bestand ÷ bisherige
Netto-Produktion) je Rohstoff; abgeholte Belohnungen (Tagesbefehle, Wochenziele, Erfolge) ÷ Wochenproduktion und dasselbe
für einen **aktiven Menschen** (alle Tagesbefehle 3/3, Serienbonus, drei Wochenziele und Wochenbonus bei der KZ des
Heimathafens – die KI holt nur einen Teil ab); Elektrolyse (Stufen, Treibstoff daraus in % der Treibstoffproduktion,
verfallener Strom); Forschungswert ÷ Gebäudewert; PvP-Siege. Im JSON-Bericht (`SIM_OUT`) unter `wirtschaft`.

### Befunde vorher (v1.37, Stand 0.48.3) und Hebel

1. **Rohstoffmix (AN-04).** Das Lager begrenzt nie (Füllgrad 1–29 %). Stahl bleibt der Engpass (13–32 h Lager),
   **Proviant läuft am stärksten über** (40–92 h, ungenutzt bis 28 %), Treibstoff nicht mehr (26–35 h, ungenutzt 7–22 % –
   seit 0.38 haben Börsenhandel der KI, Kolonie-Unterhalt und die Nest-6-Rücklage den Überlauf aufgezehrt). Ein erster
   Versuch mit dem Vorschlag aus 0.38 (`costShift.to` Elektronik 0,55, Proviant 0,25, **Treibstoff 0,20**) brachte
   Treibstoff nichts (Woche 1 sogar 54 h) und ließ Elektronik überlaufen (30–49 h). **Hebel:** `building.costShift.to`
   Elektronik 0,75 → **0,65**, Proviant 0,25 → **0,35** (wertgleich, Stufe 0 unverändert). Treibstoff bewusst nicht.
2. **Chipfabrik-Kosten (M-05).** Amortisation 1,88 × Stahlwerk (Raffinerie 1,38 ×). **Hebel:** Kosten 200/60/20 →
   **150/40/10** (Richtwert 368 → 252) – Amortisation ≈ 1,29 × Stahlwerk, also wie die Raffinerie. Versorgungshof bleibt,
   solange Proviant überläuft.
3. **Belohnungshöhe (AN-08).** Ein aktiver Mensch bekommt aus Befehlen, Serie und Wochenzielen **119 % / 89 % / 63 % / 49 %
   / 39 %** der Wochenproduktion einer KI (Woche 1–5; in 0.38 waren es 73–76 % in Woche 1–2). Die KI holt 14–29 % ab.
   **Hebel:** Tagesbefehle 400/1000/2500 → **200/500/1250** (Wachstum 0,3 je KZ bleibt), jetzt in der Balance
   (`achievements.daily.tierValue`, `stageGrowth`; challenge-pool.ts liest sie). Wochenziele unverändert. Punkte unverändert.
4. **Satellit (M-04, ST-09)** – erledigt in v1.35 (Entscheid 11B); nicht angefasst (paralleler Entwickler Lagebild/Satellit).
5. **Elektrolyse (M-06).** Bestätigt als Falle: Der Händler baute bis Tag 35 **26 Stufen** für **2 %** seines Treibstoffs;
   `npm run sim`: „KW 3 + Wind 4 + Sonne 2 + Speicher 2 + Elektrolyse 3“ bringt 3 Treibstoff-Wert je Tag. **Hebel (Information
   statt Zahl):** Das Gebäudeblatt der Elektrolyse rechnet aus der Stromvorhersage der Basis (Überschuss je Stunde in der
   Elektrolyse plus verfallender Ökostrom, ohne den Kabelstrom), was die nächste Stufe an Treibstoff je Tag brächte und in
   wie vielen Tagen die Baukosten zum Richtpreis zurück sind; über 14 Tage rät es ab („erst mehr Wind und Sonne“)
   (`electrolysisAdvice`, `ElectrolysisAdvice.tsx`). Die KI (Händler) baut die nächste Stufe nur noch, wenn derselbe Rat
   „lohnt“ sagt (`bots-plan.ts greenWeights`). Keine Zahl der Elektrolyse geändert.
6. **Kolonie (ST-14)** – erledigt in v1.35 (Entscheid 12 B+C).
7. **Forschung in der Wertung (ST-15).** Forschungswert = 4–24 % des Gebäudewerts der KI; ohne Wertung rechnet sich
   Forschung in 42 Tagen kaum. **Hebel:** `scoring.researchFactor` **0,5** – die Kosten aller erforschten Stufen zählen zur
   Hälfte zum **Ausbau** (`researchScoreValue`). → bitte bestätigen.
8. **Verträge (M-08, „verdichten“).** KI-Verträge waren fast immer teurer als die Börse (Bezugskurs max/min plus 4 %
   Grundaufschlag; 1-Tages-Vertrag bei ruhigem Kurs 1,045 gegen Sofortkauf 1,04). **Hebel:** `market.contracts.baseFee`
   0,04 → **0,025**: Ein kurzer Vertrag liegt bei ruhigem Kurs etwa auf Höhe des Sofortkaufs (1-Tages-Vertrag 1,03 + Mengenteil
   gegen 1,04), längere etwas darüber. Den Vorschlag „Bezugskurs E statt max/min“ verworfen: Er öffnet eine Geldmaschine
   (Sofortkauf bei gedrücktem Kurs + Terminverkauf an die KI zum erwarteten Kurs, +4–13 %) und bräche die geprüfte Garantie
   in REGELN.md. Mit 0,025 bleibt der Aufschlag a ≥ 0,025 + 0,005 − 0,02 (Charakterbonus) > 0, alle Garantie-Tests laufen.
   **Oberfläche verdichtet, keine Funktion gestrichen:** ein Satz statt Regelblock (Regeln aufklappbar), laufende eigene
   Verträge zuerst, KI-Angebote je Richtung als eine Zeile mit Ressourcen-Knöpfen statt einer Zeile je Angebot (Kontingent im
   Formular), Spielerangebote nur bei Bedarf als Liste, „Selbst einen Vertrag anbieten“ samt Regeln aufklappbar.
   **Vertragsnutzung lässt sich im Saisonlauf nicht messen** (passive Menschen schließen nichts ab, die KI schlägt nur
   Angebote vor) – Live-Daten: Verwaltung → Statistik → Nutzung je System („vertraege“).
9. **PvP-Anreiz (ST-16).** Im Saisonlauf 0 Spielerkämpfe (passive Menschen unter Schutz bzw. Schwachziel), also nicht
   messbar. **Hebel:** `scoring.pvpFactor` **1,5** auf die Kampfpunkte **beider Seiten** eines Spielerkampfs (vor Kopfgeld,
   Mutfaktor, Paarbremse; Beute unverändert) – Angriff lohnt mehr, und wer seine Flotte daheim hat, punktet bei der Abwehr.
   → bitte bestätigen.
10. **Jagdbomber gegen Zerstörer (M-14).** Verlusttausch 10 Jagdbomber gegen 10 Zerstörer 17,7 : 1 (50 Kämpfe). **Hebel:**
    Zerstörer `attack.luft` 60 → **45**: 6,4 : 1 – der Zerstörer bleibt der Konter, Bomber sind kein reiner Verlust mehr
    (35 gäbe 3,3 : 1, zu weich). Kartell, Nester und Armada haben keine Flugzeuge – keine Wirkung auf die Wächter.
11. **Kommandopunkte (M-17).** KZ 8 war die teuerste Stufe je KP (501 gegen 334/376). **Hebel:**
    `commandPointsLateFromLevel` 9 → **8** (KZ 8: 330 statt 300 KP, jede Stufe ab 8 +30 gegenüber v1.37).

### KI-Fehler, im Saisonlauf gefunden

- **Weltereignis außer Flugreichweite:** Die Festung scheiterte an einem gewinnbaren Belagerungsring in 1 190 km mit
  `out_of_range`, weil der Verband Jagdbomber und Abfangjäger enthielt; die Ausweichverbände ließen zugleich die
  Landungsschiffe weg und bestanden den Probekampf nicht. Jetzt zuerst nur die Flugzeuge außer Reichweite weglassen
  (`bots-world-events.ts`). Häufigster Grund bleibt ein voller Missionsplatz im Heimathafen (Felder, Nestfahrten).
- **Wächter „Angriffe auf Weltereignisse“ war schon vorher rot:** Beide Vorher-Läufe (0.48.3) endeten mit `--strict` auf
  Exit 1 (Festung 0 Angriffe bei 2 bzw. 4 Ereignissen in Reichweite; einmal auch der Freibeuter).

### Kennzahlen vorher (v1.37, 0.48.3) und nachher (v1.38)

`npm run sim:saison -- --strict`, je zwei Läufe (Spanne). `npm run sim` läuft fehlerfrei durch.

| Kennzahl | vorher (2 Läufe) | nachher (2 Läufe) | Ziel |
|---|---|---|---|
| Exit-Code `--strict` | 1 / 1 (Wächter Weltereignisse) | **0 / 0** | 0 |
| Kartellverlust je Tag (Median KI) | 4–5 % | 3–4 % | ≤ 10 % |
| Kampf + Beute am Gesamtrang (Median KI) | 25–27 % | 23–25 % | ≤ 50 % |
| Tagesbefehle am Gesamtrang | 1 % | 1 % | ≤ 5 % |
| KI-Sieg Nest 6 | Tag 40 | Tag 37–40 | Tag 35–41 |
| Weltereignis-Angriffe Festung / Freibeuter | 0 / 0–2 | 1–2 / 2 | ≥ 1, wenn in Reichweite |
| Belohnung aktiver Mensch ÷ KI-Produktion, Woche 1/2/3/4/5 | 119/89/63/49/39 % | 69/57/41/31/24 % | – |
| Lager in h, Stahl/Treibstoff/Elektronik/Proviant (Mittel KI, Tag 21) | 20/35/48/92 | 13–15/29–31/38–44/59–80 | – |
| Elektrolyse-Stufen Händler Tag 35 (Anteil am Treibstoff) | 26 (2,4 %) | 7–8 (1,3–1,7 %) | – |
| Forschungswert ÷ Gebäudewert (KI) | 6–13 % | 7–12 % (zählt jetzt zur Hälfte zum Ausbau) | – |
| Punkte Freibeuter / Festung / Händler am Ende | 46 649–49 219 / 32 577–33 105 / 33 788–34 168 | 41 131–47 484 / 29 824–35 048 / 35 053–35 254 | – |

Rohstoffmix: Die Verschiebung zu Proviant ist im Saisonlauf kleiner als das Rauschen zwischen zwei Läufen (die KI verkauft
Überschuss ohnehin an der Börse); sie wirkt vor allem für Menschen, die nicht handeln. Treibstoff liegt in Woche 1 höher
(50 h statt 29 h), weil die Chipfabrik weniger Treibstoff kostet; ab Woche 2 wie vorher.

### Bewusst nicht

- Kein zweiter Hebel je Punkt (Raffinerie-Produktion, Wachstum der Belohnungen, Bomber-Bonus gegen Landungsschiffe).
- Satellit und Kolonie (erledigt), Weltpolitik und Lagebild (paralleler Entwickler).
- Keine Schemaänderung, keine Migration. Neue Balance-Felder: `scoring.researchFactor`, `scoring.pvpFactor`,
  `achievements.daily` (Typen in game-core).

## „Alles andere“: Ruf-Lücken zur Vorlage, Ruf-Zwischenspeicher, Lage „einladen“, Planung, Gezeit-Zeile, Nutzerentscheide (rs2)

Nutzerauftrag „alles andere angehen“ nach Stufe 2 (oben, Punkt 7 „Abweichungen“). Code: `engine/politik-ruf-belege.ts`
(neu), `politik-ruf.ts`, `game-core/politik-ruf.ts`, `lage-invite.ts`, `politik-tide.ts`, `report-sim-view.ts`; Regelwerk
`docs/REGELN-WELTPOLITIK.md` 3a/6, `docs/REGELN.md` (Admirale, Spielerverträge).

### Ruf: Lücken zur Vorlage 3.3 geschlossen

1. **Weltereignis +4.** Gebucht zum Ende des Ereignisses (`world_event` der Saison, Status ended) für jeden Menschen mit
   Sieg (`winner_player_id`) oder mindestens `worldEventMinShare` (5 %) der Lebenspunkte (`data.initialHp`; beim Finale,
   dessen initialHp 0 bleibt, der gesamte vernichtete Schaden). Gilt auch für ein entkommenes Ereignis. **Deckel + 8 je
   Woche** (`worldEventMaxPerWeek`): Ereignisse kommen alle 48–96 h, zwei je Woche sind der Normalfall – mehr soll
   der Ruf aus Kartell-Kämpfen nicht tragen (Gleichgewicht allein daraus ≈ 1,1 Punkte je Tag, weit unter „Angesehen“).
   Das Finale fällt in die Finalwoche und ist damit praktisch nur noch Statistik.
2. **Minen −3** (`minesPerDay`), höchstens **einmal je Tag** je Minenleger, ohne Krieg (Prüfung zum Treffer), nur wenn der
   Getroffene ein Mensch ist (Verband: Angreifer des Berichts, Handelskonvoi: Verteidiger). Die Besitzer stehen dafür jetzt
   je Treffer im Bericht (`mines.hits[].ownerId`, kein Schema); ältere Berichte ohne `ownerId` zählen nicht. Die Durchfahrt
   trifft ohnehin nur „feindliche“ Felder (kein Pakt, keine Allianz). Anfängerschutz wie bei den anderen Abzügen.
3. **Sammelangriff gegen Schwächere wie ein Einzelüberfall (−8):** `fightBase` merkt sich jetzt je Teilnehmer, für wen das
   Ziel ein Schwachziel war (`report.weakBy`, Kriegsprüfung je Teilnehmer wie bisher); nur diese Teilnehmer werden belastet,
   nur gegen Menschen. Die Schwachziel-Kürzung der Beute bleibt unverändert (gilt, sobald einer schwach ist).
4. **Handel unter Menschen zählt – außer bei Absprache-Verbindung** (Vorlage statt der strengeren Abweichung 7):
   - Spielerhandel (`po-<id>:accept`): die Taler-Gebühr zahlt, wer die Taler empfängt – nur er wird gutgeschrieben, und nur,
     wenn die beiden **vor** diesem Geschäft nicht verbunden waren (`colluded(…, t − 1)`; dafür zählt `colluded` angenommene
     Angebote jetzt nur bis zum abgefragten Zeitpunkt – für Abfragen „jetzt“ ändert sich nichts). Folge: dasselbe Paar
     bekommt höchstens alle 7 Tage einmal Ruf aus Handel.
   - Spielerverträge (`mc-<id>:settle`): nur mit `counts` (beim Annehmen ohne Verbindung), die Gebühr je zur Hälfte an beide;
     die in `fees` gebuchten Vertragsstrafen werden abgezogen, Kündigungen (`:cancel`, nur Strafe) zählen nicht.
   - Andere Geschäfte mit zwei Menschen zählen weiter nicht; Gebühren in Waren nicht.
5. **Verbundene Lieferverträge zählen nicht für den Ruf** (Nutzerentscheid c): weder Gebühr noch Vertragsstrafe. Erlaubt
   bleiben sie; Erfolge zählten schon vorher nicht (`counts`).

### Ruf-Abfragen zwischengespeichert

6. `rufOf` hält je Spieler **45 s** (`RUF_CACHE_MS`): Treffer, wenn Uhr und abgefragter Zeitpunkt höchstens 45 s vom
   gespeicherten abweichen (rückwirkende Abfragen anderer Zeitpunkte rechnen neu). `forgetRuf(ids)` verwirft beim Buchen:
   jede Vertragsbuchung (`journal`, alle beteiligten Spielerkonten), Börsengeschäft, Spielerhandel. Der Speicher lebt je
   Prozess; was der Worker bucht (Berichte, Abwicklung), sieht die API spätestens nach 45 s. Kampfberichte verwerfen nicht
   (sie entstehen fast nur im Worker). `rufMap` (Ächtung) bleibt ungespeichert, die Rangliste bei 60 s; `clearRufCache`
   leert beides.

### Lage: „Spieler ohne Allianz – einladen“

7. Neuer Endpunkt `lage.invitable` (`inviteCandidates`): nur für **Führung und Offiziere** (wer einladen darf) einer
   Allianz mit **freien Plätzen**. Vorgeschlagen werden höchstens 6 Menschen mit Hafen, ohne Allianz, in 7 Tagen gesehen,
   **mindestens 24 h angemeldet** („nicht für ganz Neue“) und ohne offene Einladung/Anfrage bei dieser Allianz, zuletzt
   Gesehene zuerst. Oberfläche: Gruppe unter „Wartet auf dich“ mit „Einladen“ je Name (alliance.invite); Neulinge (unter 5
   Aufträgen) sehen sie nicht – wie den ruhigen Allianz-Hinweis. Keine Dringlichkeit, keine Zahl am Navigationszeichen.

### Missionsplanung

8. Ist das Ziel beim Öffnen schon gewählt (Karte, Bericht, Lage), startet die Art **eingeklappt** (Zeile mit „Ändern“).
   Damit der Ablauf vom Nestblatt („Mission planen“ → „Kampagne“) ohne Änderung an Karte und Kartenblättern bleibt, steht
   unter der eingeklappten Art bei Nest und fremdem Hafen eine **Schnellwahl** der üblichen Alternativen (Überfall,
   Aufklärung, Kampagne; bei Häfen Spionage; Neulinge nur Grundarten). E2E 14-lagebild2 „Kampagne“ läuft unverändert.

### Gezeit-Zeile in Morgenbericht und Rückkehrkarte

9. `pickTide` (rein, `politik-tide.ts`): laufend vor kommend (36 h voraus), die Gezeit vor einem Seerat-Beschluss, Ruhige
   See nie. Morgenbericht: Abschnitt „Weltpolitik“ mit der Zeile und dem Satz für den Spieler. Rückkehrkarte: Zeile
   „gezeit“ (Sprung zu Saison → Welt); eine seit der letzten Quittung **begonnene** Gezeit ist selbst Anlass für die Karte,
   eine nur angekündigte nicht.

### Nutzerentscheide

10. **(a) Schicksal des gegnerischen Admirals nur für den Sieger.** `hideOpponentSetup` lässt dem Sieger vom gegnerischen
    Spieler-Admiral neben Rang und Name das Schicksal (`fate`, `until`), dem Verlierer nur Rang und Name (sein eigener
    Admiral bleibt vollständig). Mail (`admiralLines`) und Simulator-Übernahme lesen dieselbe Ansicht (`report.get`).
11. **(b) Freie Missions-/Ausbildungsplätze** wie seit 0.46 geprüft: nur in `lage-wait.ts` – Ausbildung nur, wenn sie
    startbar wäre, Missionsplätze nur mit Kampfeinheiten, eine Zeile je Hafen, **nie dringend**, nicht im Navigationszeichen
    (`brief`), nicht in Push, Mail, Rückkehrkarte oder „Nächster Besuch“. Keine Änderung; Server-Test sichert es ab.
12. **(c) Lieferverträge zwischen verbundenen Spielern** bleiben erlaubt, zählen nicht für Erfolge und Ruf; das Angebot
    trägt für den Betrachter das Zeichen „zählt nicht für Erfolge“ mit Begründung (`contractsView.proposals[].counts`,
    `colluded` je Anbieter), die Nachricht beim Annehmen nennt jetzt auch den Ruf.

### Bewusst nicht

- Keine Schemaänderung (Belege aus vorhandenen Zeilen, Berichtsfelder in jsonb). Neue Balance-Felder in `politik.ruf`:
  `worldEvent` 4, `worldEventMinShare` 0,05, `worldEventMaxPerWeek` 8, `minesPerDay` −3 (im Typ optional).
- Minen vor einem Hafen (Vorlage „Blockade oder Minen vor einem Spielerhafen je Tag“) nicht als Lage-Prüfung: Minenfelder
  liegen auf offener See; gezählt wird der tatsächliche Treffer an einem Kapitän.
- Karte, Kartenblätter und `packages/world` nicht angefasst (paralleler Entwickler).

## Design „Seekarte 2.0“ mit hellem und dunklem Modus (dsg)

- **Tokens zentral:** `apps/web/src/theme.css` hält die Rohwerte `--tf-*` für hell (`:root`) und dunkel
  (`:root[data-theme="dark"]`), Werte aus den Entwürfen S5Lage/S5Karte/S5Gebaeude/S5Desktop. `styles.css` bildet per
  `@theme inline` ALLE bestehenden Farbklassen darauf ab (paper, card, inset, ink, ink2, rule, siegel, see, moos,
  messing sowie die alten Schlüssel navy-*, slate-*, sea-*, brass-*, red-*, emerald-*, amber/orange/green). Neue Klassen:
  accent, on-accent, accent-ink, track, plate, field, rule2, siegel-bg/-ink, moos-bg/-line, brass, warn, on-strong, nav-sel.
  Kein Bildschirm überschreibt Farben einzeln; feste Hexwerte in Diagrammen/Kurstafel/Zeichnungen zeigen jetzt auf Tokens.
- **Zeichnungen (Kupferstich-Symbole, Gebäudebilder):** Farben als `var(--tf-art-*)` – im Dunkeln Lichtlinien auf
  Nachtpapier statt heller „Druckplatten“ im dunklen Bild.
- **Kopfleiste und Kurszeile** sind in beiden Modi dunkel (Entwurf). Umsetzung über den Teilbaum `.tf-head`, der die
  Tokens lokal umstellt; Blätter (`Sheet`) werden deshalb per Portal am `<body>` gezeichnet.
- **Kontrast:** Schrift-Tokens ≥ 4,5:1 auf jeder Fläche, auf der sie stehen, in beiden Modi – Test
  `packages/game-core/test/theme-contrast.test.ts` (liest theme.css) und im Browser `e2e/contrast.ts` über alle
  Hauptbildschirme (`e2e/32-design-bilder.spec.ts`). Abweichung vom Entwurf: Messing als Schrift bleibt hell `#7e5a1e`
  (Entwurfs-Messing `#a37f2c` hat nur ~3,4:1, gilt nur für Linien/Balken).
- **Modus:** Standard = Systemeinstellung; Einstellungen → Spiel → „Darstellung“ (Wie System/Hell/Dunkel), gespeichert in
  `localStorage["tf-theme"]`. Ein Inline-Skript in `index.html` setzt `data-theme` und `meta theme-color` (#14243a /
  #0a111d = Kopfleiste) vor dem ersten Bild; `lib/theme.ts` zieht Systemwechsel und neue Wahl nach.
- **Schriften:** weiter über @fontsource gebündelt (kein Google-Abruf), zusätzlich Fraunces 700; woff2 liegen gehasht unter
  `/assets/` und landen beim ersten Abruf im Service-Worker-Cache. Glatte Flächen statt Papierfaser.
- **Typografie zentral:** Abschnittstitel in Fraunces 18 px (`.tf-h2`, auch `h2.font-display.uppercase`), Knöpfe in
  normaler Schreibung, Hauptknopf = Akzent, Nebenknopf = Umriss in Akzent; Radius 6 px (Karten/Knöpfe), 8 px (große
  Knöpfe, Bildfelder); Reiterlinie 2 px Akzent; Doppellinien durch feste 2-px- bzw. feine Linien ersetzt.
- **Karte:** nicht angefasst (paralleler Umbau). Farbsatz hell/dunkel liegt in `apps/web/src/lib/theme-map.ts`
  (`mapColors(useTheme())`, `pixi(hex)`), Verdrahtung durch den Integrator nach dem Karten-Merge.
## Karte 2: schärfere und richtigere Seekarte, Basen versetzen (kr2, nach 0.50)

Analyse und Bilder: `.claude/review-0.22/KARTE-PLAN.md`, `/tmp/tf-karte2/`.

- **Schärfe**: Pixi-Zeichenfläche in voller Gerätepixeldichte (bis 3 statt 2), Schrift mit Dichte × 1,3. Gelände:
  Raster nur noch für weiche Flächen (Tiefentönung, Schummerung); Küste, Küstensaum, Tiefenlinien (Marching Squares),
  kleine Inseln und Hexraster als Vektor in fester Bildschirmbreite (Neuaufbau ab 25 % Zoomänderung). Landbild mit
  der Vektor-Landfläche maskiert. Keine Bergstriche/Schraffur mehr im Raster (waren beim Hineinzoomen grobe Streifen).
- **Küstenlinien neu** (~10–25 km statt ~50 km), Ostsee/Weißes/Schwarzes Meer/Marmarameer im Hauptring statt als
  Löcher (keine Hilfskanten im Wasser mehr), Hudson Bay ohne Loch, rund 40 Inseln als eigene Ringe, Kleininseln nur
  gezeichnet (`ISLETS`, ändern das Gelände nicht). Darstellung leicht geglättet (Chaikin, ein Durchgang).
- **Gelände ändert sich** (bisher galt „das Gelände ändert sich NIE“): 241 von 5 733 Feldern wechseln die Art. Damit
  laufende Welten stabil bleiben, ist das Gelände bis 0.50 eingefroren (`legacy-terrain.ts`); `nestSites` und
  `fieldSites` würfeln weiter darauf (Reihenfolge, Stufen, Indizes gleich) und rücken nur unpassende Plätze aufs
  nächste passende freie Feld (`site-remap.ts`): 11/75 Nester, 14/169 Feldplätze. Der 350-km-Nestabstand kann bei
  gerückten Plätzen um ein Feld unterschritten werden – bewusst hingenommen.
- **Handelshäfen**: Spielfeld = nächstes Küstenfeld zur echten Lage (`tradePortHexes`; Rotterdam, Halifax, Reykjavík,
  Hamburg, Gibraltar wechseln das Feld, Lieferwege ändern sich um ≤ 1 Feld). Der Anker wird an der echten Lage gezeichnet.
- **Zeichen am Ufer**: Häfen und Nester auf Küstenfeldern stehen am nächsten Punkt der gezeichneten Küste im Feld,
  nicht in der Feldmitte; Tippen auf das Zeichen wählt dessen Feld (auch wenn es optisch im Nachbarfeld steht).
- **Seewege**: Mit genauer Küste ist Italien oft nur ein Feld breit. Küste→Küste nur, wenn die Verbindung der
  Feldmitten höchstens 30 km von der echten Küste bleibt; keine Kehrtwende im Küstenfeld; scharfe Eckwende nur mit
  Wasser an einer Seite; die Glättung kürzt nicht quer über Land ab, das weiter als 30 km von der Küste liegt.
  Passagen: drei Felder im Golf von Suez ergänzt.
- **Versetzen** (`packages/engine/scripts/relocate-bases.ts`, Trockenlauf Standard, `--apply`): Häfen auf Nicht-Küste
  oder Handelshafen → nächstes freies Küstenfeld (Gründungsabstand, wenn ≤ 150 km; sonst nur nicht direkt neben
  einem Hafen – das Versetzen soll den Hafen nicht weit tragen). Nester/Felder auf gerückten Plätzen auf ihren neuen
  Platz. Ziele laufender Missionen, Sammelangriffe, Konvois, Blockaden, Radarposten auf Feldern wandern mit (keine
  Abbrüche, keine Erstattung nötig; Ankunftszeiten bleiben, die gespeicherte Route endet am alten Feld). Nachricht
  „Hafenmeisterei: Seekarte neu vermessen“ an Besitzer und an Spieler mit Verbänden zu versetzten Zielen.
  `ensureNests` (Migration) legt gerückte Plätze nicht doppelt an, solange das alte Nest liegt.
- **Kartenblätter**: Knopf „Mission planen“ heißt „Planen“ (Nest, fremder Hafen, Weltereignis) – die Planung schlägt
  den Verband vor. Überschrift der Planung bleibt „Mission planen“ (MissionPlan.tsx, anderer Entwickler).
- **Leistung** (Integrator-Hinweis 29-huelle): gemessen mit `32-karte-darstellung.spec.ts` („Leistung“, 1440 × 900 @2,
  150 Wracks, alle Nester, kopfloses Chromium = WebGL ohne Grafikkarte). Ursache der Blockaden: Pixi zeichnete die
  ganze Karte 40-mal je Sekunde, auch im Stillstand; jedes Bild kostete ohne Grafikkarte 300–900 ms (Masken und
  Vollbildebenen in 2880 × 1800) – der Hauptthread war dauerhaft belegt. Abhilfe: Zeichnen nach Bedarf
  (map/render-loop.ts: volle Rate 1,5 s nach Eingabe/Bewegung, sonst 2 Bilder je Sekunde), keine Masken mehr (Land
  als Vektorfläche mit dem Landbild als Textur, Linien und Gradnetz auf den Kartenrahmen zugeschnitten), Linien in
  Kacheln mit Ausblenden außerhalb des Sichtbereichs und Vereinfachung auf Bildschirmauflösung, abgeschrägte statt
  runde Ecken, Geländebild in kleinen Schritten statt in einem Block, ohne Grafikkarte Zeichendichte 1
  (`localStorage tf-karte-dichte = voll` erzwingt volle Dichte). Danach: Standard – Bilder 50–85 ms, längste
  Blockade beim Aufbau ~1 s (erstes Zeichnen/Texturhochladen im Grafiktreiber, kaum JS); Dichte 2 erzwungen – Bilder
  130–210 ms. Mit Grafikkarte fällt die Last fast ganz weg; im Stillstand wird kaum noch gezeichnet (Akku).
- **„Seekarte 2.0“ hell/dunkel**: Pixi-Farben aus `mapColors(theme)` (map/palette.ts setzt Symbol- und Geländefarben;
  LazyHexMap baut die Karte bei Moduswechsel mit `key = Modus` neu auf, Geländebild je Modus zwischengespeichert).
  Meer, Flachwasser-Saum (10 px, 35 %), Land, Küste (1,5 px), Raster, Landnamen (Fraunces-Versalien) und
  Meeresnamen (Fraunces kursiv) nach Entwurf S5Karte; Tiefenstufen und Schummerung bleiben dezent im Farbsatz.
  DOM-Teile (Legende, taktische Zeichen) nutzen die `--tf-art-*`-Tokens; Feldblatt und Kartenleiste nutzen bereits
  die Farbklassen (Tokens).
- Keine Schemaänderung, keine Migration.


## Lieferverträge: feste Konvoifahrzeit 4 h

- **Problem:** Vertragskonvois fuhren mit der Seewegzeit (`market.convoySpeedKmh`). Bei einem 1-Tag-Vertrag mit einem fernen
  KI-Spieler (Fahrzeit 3 Tage 22 h) wurde die Ware schon nach einer Minute abgebucht und kam drei Tage nach der Fälligkeit an.
- **Regel:** Neuer Wert `market.contracts.convoyHours` = 4 (wie `market.deliveryHours` der Börse seit 0.36). Abwicklung und
  Abfahrt = Fälligkeit − 4 h, Ankunft = Fälligkeit – für KI- und Spielerverträge, Kauf und Verkauf. Die Ware bleibt bis zur
  Abfahrt beim Verkäufer (Mensch: im Hafen; KI: wie bisher in der Treuhand).
- **Umsetzung:** `contractTravelMs` in `engine/contracts-core.ts` (fest, sonst alte Seewegregel) für Abschluss (`contracts-ki.ts`,
  `contracts-player.ts`), Vorschau (`contracts-view.ts`) und Abwicklung (`contracts-run.ts`). Keine Schemaänderung.
- **Laufende Verträge:** behalten ihre gespeicherte Abfahrt (`settle_at`); Ankunft = max(Fälligkeit, Abfahrt + 4 h), also
  pünktlich statt Tage zu spät. Bereits abgewickelte Lieferungen behalten ihre gespeicherte Ankunft.
- **Kartellrisiko** rechnet weiter mit der echten Entfernung der Häfen (Luftlinie) – nur die Fahrzeit ist fest.
- **Vorschau:** `kiContractQuote` liefert zusätzlich `departsAtMs` (Abfahrt der ersten Tranche) und `arrivesAtMs` (Ankunft =
  Fälligkeit); `travelMs` ist 4 h. Spielerangebote (`contractsView.proposals[]`) tragen `departsAtMs`.
- **Spielerverträge** ebenso: Annahme (`contracts-player.ts`), Abwicklung und die Geleit-Strecke `buyerEscortRoute`
  (`trade-routes.ts`, Fahrzeit im Geleitkasten) nutzen `contractTravelMs`.
- **Abrechnung = Abfahrt:** Taler, Ware und Tageslimit werden bei der Abfahrt gebucht (wie bisher `settle_at`). Die Texte sagen
  das jetzt: Erinnerung („… wird abgerechnet – bei der Abfahrt des Konvois (… Uhr; Ankunft zur Fälligkeit … Uhr)“, 6 h vor
  der Abfahrt), Nachfrist („Der Konvoi für deinen Liefervertrag … soll jetzt auslaufen“), Annahme-Nachricht (Abfahrt und
  Ankunft), Abschlussmeldung an den Verkäufer (Ware hat den Hafen verlassen, Ankunft, Verlust trägt der Käufer).
- **Angebotsdauer:** `offerUntilMs(now, due)` = min(offerHours, Fälligkeit − 1 h). `contracts.band` liefert zusätzlich
  `offerUntilMs`, `offerHours` (effektiv, bei 1 Tag 23), `dueAtMs`, `convoyHours`; `contractPropose` antwortet mit
  `offerUntilMs`, `contractAccept` mit `departsAtMs`.
- **Test:** `packages/engine/test/vertrag-konvoi-4h.test.ts`.

## Lektorat „sehr gutes Deutsch“ und Design-Feinschliff (lek)

- **Lektorat:** Fundlisten ui.md, server.md, handbuch.md (/tmp/tf-lektorat) umgesetzt; Regeln in `docs/GLOSSAR.md` ergänzt
  (Uhrzeit „00:00 Uhr“, Dauer ohne führende Null und ab 1 Tag ausgeschrieben, Taler nie „T“, nOf/countsText, „du“ statt
  „man“, Spieler statt Kapitän, Neststufen römisch, Auftrag nur im Auftragsbuch, Knöpfe mit Verb, Großschreibung nach
  Doppelpunkt). Die Begriffstabelle in GLOSSAR.md wird aus `lib/glossary.ts` erzeugt (gleicher Inhalt), neu u. a.
  Sturmzeit, Spieler, Außenposten, Hafenwahl, Siegchance, Einsatz (Spionage).
- **Sachliche Widersprüche nach Code/Balance entschieden** (Text angeglichen, keine Regel geändert): Nachtschild unter
  Einstellungen → Spiel; Belagerungsring aus einem anderen eigenen Hafen brechbar (`own_siege`); Armada trifft U-Boote
  (`finale.squadronUJagd`); Sammelangriff auch auf die Armada, nur nicht aufs Schatzschiff; Finale schließt Minenleger und
  Minenräumer aus (`excludeUnits`); Sturmzeit = Schatzschiffe doppelt so oft; Sabotage auch am Seekabel; Kopfgeld als
  „+10 %“ (Rohwert 0,1); Probekampf „Nester in der Nähe“ 200, Suche 300 Würfe (Grund im Handbuch genannt).
- **Format:** `fmtDuration` „1 h 5 min“, „1 Tag“, „3 Tage 22 h“; `fmtAgo` „vor einem Tag“/„vor 3 Tagen“ (wie die Engine).
  Taler: `talerText()` („289,27 Taler“), in der engen Kurstafel das Münzzeichen `TalerMark` (Icon „credits“).
- **„Wartet auf dich“ mit Summe vor dem Abholen:** neuer Endpunkt `rewards.preview` → `claimAllPreview` (engine
  `rewards-claim.ts`): derselbe Kern wie „Alle abholen“ in einer Transaktion, die verworfen wird – Boni, Lagergrenze und
  liegen bleibende Belohnungen stimmen genau. Keine Schreibwirkung, kein Befehlsschlüssel.
- **iPhone-Statusleiste:** `black-translucent`; `#root` polstert oben um `var(--tf-safe-top)` (= env(safe-area-inset-top)),
  ein fester Streifen `.tf-statusbar` in Kopfleistenfarbe liegt darunter – so sind auch Anmeldung, Hafenwahl, Ladebild und
  Willkommen unter der Notch sicher; Blätter am Desktop polstern selbst. E2E simuliert die Notch über die Variable.
- **Gebäudeblatt:** Ertragszeilen „+69 Treibstoff/h“ werden groß „+69/h“, der Rohstoff klein darunter (kein Umbruch).
- **Verträge (Oberfläche):** Vorschau nach Richtung (Kauf: Preis · Gebühr · Gesamt; Verkauf: Erlös brutto · Gebühr · Erlös
  netto), Preis je Einheit mit Abstand zur Börse, Anzahlung/Pfand erklärt, Abfahrt und Ankunft; Rabattsatz nur bei
  `bonus ≠ 0` mit echtem Wert; Laufzeitknöpfe in einer Zeile. Server liefert dafür zusätzlich `feeCredits` im KI-Angebot.

## Anzeige gegen Server (Prüfberichte Kampf, Wirtschaft, Handel; 29.11.2026)

Grundsatz: Die Anzeige folgt dem richtigen Server-Verhalten; wo der Server selbst falsch war, wurde er korrigiert. Echte
Regelfragen wurden nicht entschieden – Texte beschreiben die heutige Regel, die Fragen stehen im Bericht.

- **Zustand bei Ankunft (K-1):** Probekampf, Einschätzung, Vorschlag und „Lohnende Ziele“ rechnen ein Nest mit Lagebild
  zum Ankunftszeitpunkt (Erholung 5 %/h, Anlagen nach 12 h, Beute +1 %/h). Der Vorschlag kennt den Verband noch nicht und
  nimmt deshalb eine Vorschau mit je einem Schiff jeder Art daheim: die langsamsten Schiffe bestimmen die späteste Ankunft
  (sicher, weil die Besatzung nur wächst); dieselbe Vorschau liefert Entfernung (Reichweite der Flugzeuge, K-5) und Wetter.
- **Server korrigiert:** Sammelangriff fährt die Route (`missionTravelKm`, K-2); Großflotte ohne Ausnahme bei `too_late`
  (K-4); Weltereignis-Beute mit Laderaum-Modifikatoren (K-12); Finale-Vorschau mit Wetter zur Ankunft (Mitte der
  Vorhersage) und Versorgungsmangel (K-13); Aufklärung auf Sicht prüft die Flugzeug-Reichweite bis zum Wendepunkt (K-9,
  REGELN-LAGEBILD 5.9); Elektrolyse-Rat kappt den Gewinn an der Treibstoff-Lagergrenze (`PowerHour.fuelRoom`, wirkt auch für
  die KI, W-1); Lage ohne „Nachtschild beginnt/endet“, wenn ein eigener Angriff ihn aufgehoben hat (W-3);
  Aufholhilfe-Mindestzufluss je Spieler, auf die Häfen verteilt (`baseMinFlow`, W-8); `whenText` über `gameTimeZone()`
  (W-11); verfallener Kabelstrom wird bei „Grünster Hafen“ wieder abgezogen (W-17); negativer KI-Bonus („Misstraut“)
  wirkt als Zuschlag (H-5); Anbieter eines Spielervertrags wird bei der Annahme gegen Vertragsgrenze und Kasse geprüft
  (Code `offer_over_limit`, H-3); Kauf per Vertrag über der Kasse mit eigenem Code `contract_credit` (H-6); Kontingent
  „Du lieferst“ endet bei den Talern der KI, Abschluss sonst `ki_funds` (H-7); Kartell-Verlust in Stunden über die
  mittlere Gebäudeproduktion eines Tages (W-10).
- **Dauer mit Strom (W-2, W-4):** Neue Abfragen `power.trainEta` und `power.researchEta` rechnen genau wie der Start
  (`startTraining`/`startResearch` → `poweredFinishMs`, game-core `power-eta.ts`). Nicht in `base.get`, weil die
  Integration je Technik zu teuer für jede Hafenansicht wäre.
- **Lager voll (W-5):** `storageFullTimes` folgt `integrateGrid` (Rate je Stück); `base.storageFullAt` (48 h) für das
  Ressourcenblatt, `firstStorageFull` für „Nächster lohnender Besuch“.
- **Zeitzonen (W-7, W-14):** Lage-Zeilen tragen Zeitpunkte als Platzhalter `{t0}` + `subAt`; die Oberfläche setzt sie in
  derselben Zeitzone wie die Uhrzeit rechts ein. Morgenbericht-Abschnitt Weltpolitik in der Zeitzone des Spielers.
- **Nur Anzeige/Text:** Vorschau-Zeilen je Missionsart (K-8), Transport als abfangbarer Konvoi (K-10), Paarbremse
  „(n + 1). Kampf“ (K-11), Probekampf gegen Spielerhäfen nennt Forschung/Hafenkommandant und Gäste (K-6), Finale im
  Simulator mit `finaleBattleBalance` (K-7), Hafenkommandant gegen Sammelangriff/Großflotte (K-3), Abbruch-Rückfrage der
  Kommandozentrale (W-6), Forschungsabbruch mit Rückfrage (W-12), Kolonie-Unterhalt getrennt (W-13), Versorgungsmangel
  sperrt nur Einheiten (W-15, auch die Sperre in der Ausbildungszeile), Kampfpunkte zählen alle Verluste (W-16),
  Seeblockade im Kurszettel und als Sperrgrund (H-8, H-9), Kasse (H-10), Tageslimit-Hilfe nach dem Heimathafen (H-11).

