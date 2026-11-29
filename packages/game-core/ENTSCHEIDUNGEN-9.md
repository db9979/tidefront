# Entscheidungen 9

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
