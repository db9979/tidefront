# Karte 2 – Analyse und Plan (kr2, Stand 0.50.0)

Aufnahmen: `/tmp/tf-karte2/vorher-*.png` und `nachher-*.png` (Handy 390 × 844 @3, Desktop 1440 × 900 @2), je 16 Ansichten:
Übersicht, Nordsee (fern/nah), Ärmelkanal, Dover (Höchstzoom), Ostsee-Eingang, Öresund (Höchstzoom), Mittelmeer,
Ägäis, Bosporus, Gibraltar (mittel/Höchstzoom), Azoren, Korsika/Sardinien, Färöer/Shetland, Neufundland.
Erzeugt mit `TF_KARTE2_SHOTS=<präfix> E2E_SLOT=4 npm run e2e -- 32-karte` (Hilfsfunktion `window.__tfMapView` nur im
Entwicklungsserver).

## 1. Unscharf – Ursachen

| Befund | Ursache | Wirkung |
|---|---|---|
| Ganze Karte weich am iPhone | `resolution: Math.min(2, devicePixelRatio)` in HexMap.tsx | Zeichenfläche in 2×, vom Browser auf 3× hochskaliert |
| Schriften weich | alle `Text` mit fester `resolution = 2` (symbols, graticule, naval, intel, world-events) | bei DPR 3 und bei 1,3-fach wachsenden Zeichen hochskaliert |
| Küste, Relief, Tiefenlinien „pixelig“ beim Hineinzoomen | Gelände als EIN Rasterbild, 5 km/Pixel; bei Zoom 2,5 px/km ⇒ 12,5 CSS-px (37 Gerätepixel) je Rasterpixel | Treppen in Tiefenlinien, verwaschene Küstenschraffur, Bergstriche als grobe Streifen |
| Küstenlinie eckig | handgezeichnete Ringe mit ~50 km Punktabstand | bei Zoom > 1 sichtbare Geraden und Spitzen |
| Linienbreiten springen | Küste als Weltbreite 1,8 km bzw. Haarlinie, Hexraster 1,2 km | dick und unscharf in der Nähe, grau in der Übersicht |

## 2. Falsch – Befunde

- **Küstenlinien grob bis falsch**: Peloponnes als Spitze, Chalkidiki/Euböa/Golf von Korinth fehlten, Kreta als Trapez,
  Britannien/Irland stark vereinfacht, Ostsee als ausgeschnittenes Loch mit **Hilfskanten quer über das Wasser**
  (Linie Schonen → Rügen und Kattegat-Querlinien, im Vorher-Bild „Nordsee“ sichtbar), Weißes und Schwarzes Meer
  ebenso als Löcher, Marmarameer/Bosporus nur als Bild.
- **Inseln**: Mallorca, Rhodos, Lesbos, Gotland usw. nur als Rasterklecks ohne Küstenlinie; Seeland/Fünen fehlten.
- **Handelshäfen nicht auf Küste** (Feld = `hexAtLonLat` der echten Lage): Rotterdam (See), Halifax (See),
  Reykjavík (See), Gibraltar (See), Hamburg (Binnenland). Der Anker stand teils im Meer, teils 50 km im Land.
- **Häfen/Nester in der Feldmitte**: ein Küstenfeld hat seine Mitte bis ~50 km landeinwärts – Zeichen wirkten wie
  im Binnenland.
- **Beschriftung**: „Britische Inseln“ lag in der Irischen See (−3,5 / 53,3). Nebenmeere ohne Namen (Adria,
  Ärmelkanal, Irische See, Skagerrak …).
- **Seewege**: mit den genaueren Küsten ist Italien vielerorts nur ein Feld breit; die alte Regel ließ Verbände über
  eine Kette von Küstenfeldern quer über den Stiefel fahren (Genua → Venedig 1 166 km statt um Italien).
- Golf von Suez: nach genauerem Roten Meer brauchte die Suez-Passage weitere Passagenfelder.

## 3. Umsetzung

**Schärfe**: Zeichenfläche in voller Gerätedichte (bis 3), Schrift in Dichte × 1,3 (map/density.ts). Gelände neu
(map/terrain.ts, terrain-raster.ts, coastline.ts, linework.ts, contours.ts): Raster nur noch für weiche Flächen
(Tiefentönung stetig, Relief als Schummerung), alles Scharfe als Vektor in fester Bildschirmbreite (bei Zoomänderung
≥ 25 % neu aufgebaut): Küste 1,25 px Tinte, Küstensaum auf der Seeseite, drei Tiefenlinien aus Marching Squares
(äußere gestrichelt), kleine Inseln als Vektorpunkte (nie unter 1,6 px), Hexraster als Haarlinie. Landbild mit der
Vektor-Landfläche maskiert ⇒ scharfe Küstenkante bei jedem Zoom.

**Geografie** (packages/world): neue Küstenlinien mit ~10–25 km Auflösung (coast-europe.ts ein Ring inkl. Ostsee,
Weißem Meer, Marmarameer, Schwarzem und Asowschem Meer; coast-islands.ts Nordamerika ohne Hudson-Loch, Britische Inseln,
Island, Grönland, rund 40 Inseln), Rotes Meer mit Golf von Suez/Akaba. Handelshäfen auf dem nächsten Küstenfeld zur
echten Lage (`tradePortHexes`), Anker an der echten Lage gezeichnet. Hafen-/Nestzeichen am nächsten Ufer des Felds
(`markerXY`, Tippen auf das Zeichen wählt sein Feld). Seewege: Küste→Küste nur am Ufer (echte Küstenlinie,
searoute-geo.ts), keine Kehrt- oder Eckwende im Küstenfeld ohne Wasser, Abkürzung nicht quer über Halbinseln; drei
Passagen im Golf von Suez. Neue Meeresnamen, „Britische Inseln“ auf Land.

**Stabilität**: Gelände bis 0.50 eingefroren (legacy-terrain.ts). Nest- und Feldplätze werden weiter daraus
gewürfelt (gleiche Reihenfolge, Stufen, Indizes) und nur auf das neue Gelände nachgeführt (site-remap.ts):
11 von 75 Nestern und 14 von 169 Feldplätzen rücken 1–2 Felder. `ensureNests` legt gerückte Plätze nicht doppelt an.

**Versetzen** (packages/engine/scripts/relocate-bases.ts, Logik src/relocate.ts): Trockenlauf (Standard) /
`--apply`; Häfen auf Nicht-Küste oder Handelshafen, Nester und Felder auf gerückten Plätzen → nächstes freies
passendes Feld (Gründungsabstand bis 150 km, sonst wenigstens nicht direkt neben einem Hafen); Missionen,
Sammelangriffe, Konvois, Blockaden und Radarposten zum neuen Feld mitgeführt (Ankunftszeiten bleiben); Nachricht der
Hafenmeisterei; Bericht (Markdown); idempotent.

## 4. Für den Integrator

1. Sicherung, dann `DATABASE_URL=… node packages/engine/scripts/relocate-bases.ts` (Trockenlauf) und Bericht lesen.
2. `--apply` nach Rücksprache. Bis dahin: Nester auf alten Plätzen bleiben gültig spielbar (keine Doppelten);
   Häfen auf jetzt ungültigen Feldern funktionieren weiter, wirken aber auf der Karte im Land/See.
3. Mögliche Betroffene: 106 Felder waren bis 0.50 Küste und sind jetzt See (67) oder Binnenland (39); dazu 5 neue
   Handelshafenfelder. Testwelt (Kopie der E2E-Datenbank, 8 Häfen): 1 Hafen, 11 Nester, 1 Feld.

## 5. Leistung (Hinweis 29-huelle) – Messung

Test `32-karte-darstellung.spec.ts` › „Leistung Desktop 1440 × 900 @2“ (150 Wracks, alle Nester, 8 Ansichten,
Schwenken, 6× Mausrad; Long-Task-Observer). Kopfloses Chromium zeichnet WebGL ohne Grafikkarte (SwiftShader).

| Stand | Bild beim Zoomen/Schwenken | im Stillstand | längste Blockade beim Aufbau |
|---|---|---|---|
| vorher (40 Bilder/s dauernd, Masken, Dichte 2) | 300–900 ms | 300–500 ms je Bild, dauernd | 1,6 s |
| nachher, Dichte 2 erzwungen | 130–210 ms | 2 Bilder/s | ~1,0–1,3 s (Grafiktreiber) |
| nachher, Standard (ohne Grafikkarte Dichte 1) | 50–85 ms | 2 Bilder/s | ~0,9–1,0 s (Grafiktreiber) |

Maßnahmen: Zeichnen nach Bedarf (render-loop.ts), keine Masken (Land als Vektorfläche mit Textur, Linien zugeschnitten),
Linienkacheln mit Ausblenden und Vereinfachung je Zoom, abgeschrägte Ecken, Geländebild in Schritten, Dichte 1 ohne
Grafikkarte. CPU-Profil des Aufbaus: JS-Anteil klein (Gelände ~0,2 s verteilt), der Rest ist natives Zeichnen.

## 6. „Seekarte 2.0“ hell/dunkel

Farben aus `lib/theme-map.ts` (map/palette.ts → symbols.ts, terrain-raster.ts); Moduswechsel baut die Karte neu
(LazyHexMap `key`). Fotos: `/tmp/tf-karte2/nachher-hell-*` und `nachher-dunkel-*` (Handy 390 @3, Desktop 1440 @2).
