# Glossar – Begriffe und Benennung

Stand UX-0.43 (Paket C2, Befund N-3) mit den Nutzerentscheidungen E-5 (Marktwetter, Hafenmeisterei, Umstände),
E-6 (Post) und E-8 (Truppen bleibt). Im Spiel: Handbuch → Kapitel **Begriffe** (`apps/web/src/lib/glossary.ts` –
beide zusammen pflegen).

## Benennungsregeln

- **Ein Ding, ein Name.** Neue Texte nehmen den Begriff aus der Tabelle; die Spalte „Nicht“ nennt Namen, die nicht
  (mehr) benutzt werden.
- **Missionsziel** immer „Name · Feld x/y“ (z. B. „Piratennest · Feld 41/17“); ohne Namen nur „Feld x/y“.
- **Orte im Spiel** mit Pfeil: „Meldungen → Saison → Erfolge“, „Basis → Lage“, „Einstellungen → Benachrichtigungen“.
  Hauptreiter: Basis, Karte, Truppen, Meldungen, Börse. Unterreiter von Meldungen: Berichte, Post, Allianz, Saison
  (Wertung, Bilanz, Erfolge, Welt).
- **Lage ≠ Lagebild:** Die Lage ist die Startseite, das Lagebild das Wissen über andere (Sicht, Sensoren, Aufklärung).
- **Auftrag ≠ Tagesbefehl:** Aufträge stehen im Auftragsbuch (einmal je Saison), Tagesbefehle wechseln täglich.
- **Marktwetter ≠ Gezeit:** Das Marktwetter beschreibt die Börse, die Gezeit ist ein Ereignis der Weltpolitik.
- **Truppen** bleibt der Name des dritten Hauptreiters (E-8); „Flotte“ nur für Schiffe.
- **Uhrzeiten** im 24-Stunden-Format mit zwei Stellen und „Uhr“ („07:00 Uhr“, „00:00 Uhr“), Dauern als
  „3 h 20 min“ bzw. „in 3 h“ (ohne führende Null: „2 h 5 min“), ab einem Tag ausgeschrieben („1 Tag“, „3 Tage 22 h“).
- **Taler** werden nicht abgekürzt („289,27 Taler“); in engen Tabellen steht einheitlich das Taler-Zeichen.
- **Einzahl/Mehrzahl** bei variablen Zahlen immer über die Helfer (`nOf`, `countsText`), nie „1 Stimmen“.
- **Anrede** immer „du“, nie „man“ oder „Sie“; Spieler, nicht „Kapitän“ (Ausnahme: „Kommandant“ in der Begrüßung).
- **Neststufen** römisch („Nest der Stufe I“, „Inselfestung der Stufe VI“).
- **Auftrag** heißt nur der Schritt im Auftragsbuch. Bauschlange, Werft und Kaserne arbeiten an „Ausbauten“ bzw.
  „Ausbildungen“ (der Sammelbegriff „Bauauftrag“ ist erlaubt), Spione an „Einsätzen“.
- **Knöpfe** mit Verb im Infinitiv („Abbrechen“, „Ausbilden“, „Test-E-Mail senden“).
- **Deutsche Wörter** statt Anglizismen, wo es ein gutes gibt: Bildschirmfoto (nicht Screenshot), Umlaufbahn
  (nicht Orbit), „AW:“ (nicht „Re:“); Entwicklerwörter (Seed, Server, Modifikatoren, Median ohne Erklärung) nicht in
  Spielertexten.
- **Doppelpunkt:** Folgt ein ganzer Satz, beginnt er groß („Zeitüberschreitung: Der Dienst …“).

## Begriffe

| Begriff | Bedeutung | Steht unter | Nicht |
|---|---|---|---|
| **Lage** | Startseite „Was steht an?“: Alarm, „Seit deinem letzten Besuch“, Wartet auf dich, nächster Schritt, Unterwegs, Als Nächstes, Weltpolitik, Aufträge, Zuletzt passiert. | Basis → Lage | Lagezentrum |
| **Lagebild** | Was du über fremde Häfen, Nester, Felder und Verbände weißt (aus Sicht, Sensoren oder Aufklärung). Nicht zu verwechseln mit der Lage. | Karte → Sichtungen, Berichte | – |
| **Seit deinem letzten Besuch** | Karte oben auf der Lage nach einer Pause: Kämpfe, fertige Bauten, Rang, Post, Produktion. Verschwindet mit ✕ oder „Alle abholen“. | Basis → Lage | – |
| **Nächster lohnender Besuch** | Wann sich das Wiederkommen lohnt (Bauhof frei, Verband zurück, Lager voll, Seerat tagt …). „Erinnern“ schickt dir zu dieser Zeit einen Push oder legt einen Kalendertermin an. | Basis → Lage | – |
| **Erste Schritte** | Für Neue: der jeweils nächste Auftrag aus dem Auftragsbuch mit „Los“ – bis zum ersten gewonnenen Nestüberfall. | Basis → Lage | – |
| **Auftragsbuch** | Zwölf Grundaufträge, die durch die ersten Tage führen, je mit einem Ressourcenpaket; nach allen das Abzeichen „Hafenmeister“. Ein einzelner Schritt heißt Auftrag. | Basis → Lage → Aufträge | Leitfaden |
| **Auftrag** | Ein Schritt im Auftragsbuch (z. B. „Kraftwerk bauen“). Sein Ziel (etwa das Start-Nest) heißt Auftragsziel. | Aufträge | – |
| **Tagesbefehl** | Drei kleine Aufgaben je Spieltag mit Belohnung; Serie für mehrere Tage am Stück. Ein angenommenes Gesuch belegt einen Platz. | Basis → Lage → Aufträge | Tagesauftrag, Daily |
| **Wochenziel** | Größere Aufgabe für die laufende Woche mit Belohnung. | Basis → Lage → Aufträge | – |
| **Erfolg** | Dauerhaftes Abzeichen in drei Stufen (Bronze, Silber, Gold); bleibt über alle Saisons. | Meldungen → Saison → Erfolge | – |
| **Hafenmeisterei** | Absender der Systemnachrichten (Seerat-Ergebnis, Paktangebote, Hinweise). | Meldungen → Post | Lagezentrum, System |
| **Post** | Briefe von Mitspielern und Mitteilungen der Hafenmeisterei. Ungelesene Post von Mitspielern steht mit „Antworten“ auch auf der Lage. | Meldungen → Post | Nachrichten |
| **Umstände** | Abschnitt der E-Mails zu Kampfbericht, Radarwarnung und Morgenbericht: die Begleitumstände wie Wetter, Phasen, Landung, Bunkerschutz oder Wrackfeld. | E-Mails | Lage (im Bericht) |
| **Saison** | Eine Spielrunde (meist 42 Tage) mit Wertung, Finale und Neubeginn des Auftragsbuchs. | Meldungen → Saison | – |
| **Marktwetter** | Kurzlage der Börse: wie viel gekämpft wird und was die Kurse bewegt. Hat nichts mit der Gezeit zu tun. | Börse | Marktstimmung |
| **Gezeit** | Dreimal je Saison verschiebt für 72 Stunden ein Ereignis Regeln (Handelskrise, Rohstoffboom, Kartellfehde, Sturmzeit). | Lage (Weltpolitik), Saison → Welt | – |
| **Seerat** | Abstimmung aller Spieler über Beschlüsse (vor jeder Gezeit und wöchentlich). Das Ergebnis kommt als Post der Hafenmeisterei und auf Wunsch als Push. | Lage (Weltpolitik), Saison → Welt | – |
| **Sturmzeit** | Eine der Gezeiten: Sturm schon bei weniger Wind, stürmischere Tiefs (Schiffe langsamer, Flugzeuge schwächer); dafür fängt das Kartell Konvois seltener ab, und Schatzschiffe kommen doppelt so oft. | Lage (Weltpolitik), Saison → Welt | – |
| **Ansehen** | Wie ein KI-Spieler dich sieht (misstraut, bekannt, vertraut): wirkt auf Lieferverträge, Gesuche und den Nichtangriffspakt. | Börse → Verträge | – |
| **Ruf** | Dein Ansehen in der ganzen Welt (berüchtigt, unbescholten, angesehen): wirkt bei den KI-Spielern und beim Kopfgeld, nie auf Börsenpreise oder den Rang. | Saison → Welt, Rangliste | – |
| **Ächtung** | Seerat-Beschluss gegen alle Berüchtigten: 72 Stunden keine KI-Verträge und Gesuche, mehr Kopfgeld. | Lage (Weltpolitik), Saison → Welt | – |
| **Gesuch** | Lieferbitte eines KI-Spielers an dich (höchstens eine am Tag). Annehmen belegt einen der drei Plätze der Tagesbefehle, erfüllen bringt Lohn und Ansehen. | Aufträge → Tagesbefehle | – |
| **Liefervertrag** | Vereinbarte Lieferung einer Ware zu einem Termin, mit KI-Spielern oder Mitspielern; mit Nachfrist und Vertragsstrafe. | Börse → Verträge | – |
| **Spieler** | Jeder Mensch im Spiel; Mitspieler sind die anderen. Computergesteuerte Gegner heißen KI-Spieler. | Meldungen → Saison | Kapitän, Kommandant (außer in der Begrüßung) |
| **Außenposten** | Jeder weitere eigene Hafen nach dem Heimathafen; gegründet mit einem Kolonieschiff. | Kopfleiste (Hafenwahl) | Kolonie |
| **Hafenwahl** | Wechsel zwischen deinen eigenen Häfen über die Kopfleiste. | Kopfleiste | – |
| **Kommandopunkte** | Obergrenze für die Größe eines Verbands je Mission; mehr gibt die Kommandozentrale. | Missionsplanung | – |
| **Missionsplatz** | Wie viele Missionen ein Hafen gleichzeitig unterwegs haben kann; mehr gibt die Hafenkommandantur. | Truppen → Einsatz | – |
| **Verband** | Die Einheiten einer Mission. Das Missionsziel heißt immer „Name · Feld x/y“. | Missionsplanung, Lage → Unterwegs | – |
| **Probekampf** | Rechnet einen geplanten Kampf vorher durch (Siegchance, Verluste, Beute). „Planen“ von einem Ziel schlägt den kleinsten Verband mit 9 von 10 Siegen vor. | Missionsplanung | – |
| **Siegchance** | Anteil gewonnener Probekämpfe, z. B. „Siegchance 90 %“. | Missionsplanung, Kampfsimulator | % Sieg |
| **Einsatz (Spionage)** | Was Spione für dich tun: Erkunden, Desinformation, Sabotage, Kartell-Aufklärung. | Mission planen → Spionage | Spionageauftrag |
| **Bauhof** | Wo Ausbauten laufen; ist er leer, schlägt die Lage den nächsten Ausbau vor. Die Reihe wartender Ausbauten heißt Bauschlange. | Basis → Hafen | Bauschlange (als Ort) |
| **Lagergrenze** | Bis hierhin füllt die Produktion das Lager (Lagerkomplex); Beute und Lieferungen dürfen darüber liegen. | Kopfleiste | Lagerkapazität |
| **Nachtschild** | Täglicher Schutz für einige Stunden in der Nacht, Startzeit selbst gewählt. | Einstellungen → Spiel | – |
| **Ruhezeit** | Zeitraum ohne Routine-Pushes; sie kommen gesammelt danach. Angriffe kommen immer sofort. | Einstellungen → Benachrichtigungen | – |
| **Kartell** | Die computergesteuerten Piraten des Spiels: Nester an den Küsten, Überfälle auf Häfen, Weltereignisse und das Saisonfinale. | Karte | – |
| **Taler** | Die Währung des Spiels. Du bekommst Taler vor allem durch Verkäufe an der Börse, Verträge und Wochenziele. | Börse | – |
