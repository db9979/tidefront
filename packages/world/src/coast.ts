// Küstenlinien des Schauplatzes (Längengrad, Breitengrad). Karte 2 (nach 0.50): genauere Linien mit etwa 10–25 km
// Auflösung in coast-europe.ts und coast-islands.ts statt der früheren handgezeichneten 50-km-Ringe. Reihenfolge: Land,
// dann Wasser (Rotes Meer als Loch), dann kleine Inseln als Punkte (machen ihr Feld immer zu Land).
// Das Gelände der Felder folgt diesen Linien; die festen Nest- und Feldplätze bleiben trotzdem stabil
// (legacy-terrain.ts, site-remap.ts).
import { EURASIA_AFRICA } from "./coast-europe.ts";
import { ISLAND_RINGS, NORTH_AMERICA, type Ring } from "./coast-islands.ts";

export type { Ring };

export const LAND: readonly Ring[] = [EURASIA_AFRICA, NORTH_AMERICA, ...ISLAND_RINGS];

export const WATER: readonly Ring[] = [
  // Rotes Meer (Nordteil) mit Golf von Suez und Golf von Akaba
  [[32.55, 29.95], [33.3, 28.3], [33.9, 27.5], [34.3, 26.3], [35.4, 24], [38.4, 24], [37.2, 25.9], [35.6, 27.8], [34.95, 29.5],
   [34.6, 28.0], [34.3, 27.9], [33.6, 28.3], [32.7, 29.7]],
];

/**
 * Wasserwege nur für die Darstellung (Kanäle, Fortsetzung über den Kartenrand). Sie ändern das Gelände der Felder NICHT.
 * Missionen rechnen ohnehin über PASSAGES (searoute.ts).
 */
export const WATER_DRAW: readonly Ring[] = [
  // Rotes Meer: Fortsetzung nach Süden über den Kartenrand (Richtung Bab al-Mandab)
  [[35.0, 24.6], [35.9, 22.0], [39.2, 22.0], [38.0, 24.6]],
  // Suezkanal (Port Said – Suez)
  [[32.24, 31.32], [32.34, 31.32], [32.40, 30.55], [32.60, 29.95], [32.50, 29.92], [32.30, 30.55]],
];

/** Kleine Inseln und Inselgruppen: ihr Feld ist immer Land. */
export const ISLANDS: readonly (readonly [number, number, string])[] = [
  [-25.6, 37.8, "Azoren"], [-28.0, 38.6, "Azoren"], [-31.1, 39.4, "Azoren"], [-16.9, 32.7, "Madeira"],
  [-15.5, 28.0, "Kanaren"], [-13.7, 28.6, "Kanaren"], [-17.9, 27.8, "Kanaren"], [-64.8, 32.3, "Bermuda"],
  [-77.3, 25.0, "Bahamas"], [-77.5, 26.6, "Bahamas"], [-75.8, 24.2, "Bahamas"], [-7.0, 62.0, "Färöer"],
  [-1.3, 60.3, "Shetland"], [-3.0, 59.0, "Orkney"], [-8.5, 71.0, "Jan Mayen"], [3.0, 39.6, "Balearen"],
  [1.4, 38.9, "Balearen"], [14.4, 35.9, "Malta"], [28.0, 36.2, "Rhodos"], [26.3, 39.2, "Lesbos"],
  [25.1, 37.0, "Kykladen"], [11.9, 55.5, "Seeland"], [15.0, 55.1, "Bornholm"], [18.5, 57.4, "Gotland"],
  [9.4, 39.6, "Sardinien"], [-60.0, 43.9, "Sable"], [-63.3, 46.4, "Prince Edward"], [-6.3, 57.4, "Hebriden"], [-7.3, 57.6, "Hebriden"],
];

/**
 * Nur gezeichnet (kein Einfluss auf das Gelände): kleine Inseln als Punkte, damit Inselgruppen auf der Karte nicht
 * fehlen (Kykladen, Dodekanes, nordägäische Inseln, Elba, Azoren, Kanaren, Bahamas, Jan Mayen, Bermuda).
 */
export const ISLETS: readonly (readonly [number, number])[] = [
  [-28.0, 38.6], [-28.4, 38.5], [-27.2, 38.7], [-31.1, 39.4], [-25.1, 36.95], [-17.85, 28.65], [-17.2, 28.1], [-17.9, 27.75],
  [-64.75, 32.3], [-77.4, 25.05], [-77.6, 26.6], [-77.1, 26.4], [-75.8, 24.2], [-76.2, 25.4], [-8.4, 71.0], [-8.0, 71.1],
  [10.3, 42.78], [25.45, 37.05], [25.1, 37.05], [25.4, 36.4], [24.9, 37.4], [24.4, 37.65], [25.3, 37.45], [26.95, 36.85],
  [27.25, 36.85], [26.85, 37.7], [25.4, 39.9], [24.65, 40.65], [25.55, 40.47], [26.0, 39.8], [22.95, 36.25], [14.3, 36.05],
  [12.45, 35.5], [11.95, 36.8], [14.95, 38.5], [13.9, 40.73], [9.83, 43.05], [-2.2, 49.2], [-2.5, 49.45], [-6.35, 49.93],
  [-1.25, 50.67], [5.2, 53.4], [5.9, 53.47], [7.9, 54.18], [8.35, 54.9], [11.2, 54.45],
  [-60.0, 43.95], [-61.8, 47.4], [-6.0, 56.4], [-6.2, 55.8], [-1.6, 59.5],
];

/** Handelshäfen der Börse: gekaufte Ware kommt vom nächstgelegenen. Feld: tradePortHex() (nächstes Küstenfeld). */
export const TRADE_PORTS: readonly (readonly [number, number, string])[] = [
  [4.3, 51.9, "Rotterdam"], [-9.1, 38.7, "Lissabon"], [8.9, 44.4, "Genua"], [23.6, 37.9, "Piräus"],
  [-7.6, 33.6, "Casablanca"], [-74.0, 40.7, "New York"], [-63.6, 44.6, "Halifax"], [-21.9, 64.1, "Reykjavík"],
  [10.0, 53.5, "Hamburg"], [-5.4, 36.1, "Gibraltar"],
];
