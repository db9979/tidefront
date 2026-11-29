// Kartenfarben „Hafenpapier“ (Entwurf V1, abgeleitet aus Seekarte 2.0) für hell und dunkel.
// Die Karte liest sie über setMapTheme (map/symbols.ts) und terrain-raster.ts; PixiJS erwartet Zahlen 0xRRGGBB (pixi()).
// Beschriftungen und Symbole im DOM (Legende, Feldblatt) nutzen dagegen die CSS-Tokens (theme.css) direkt.
import type { Theme } from "./theme.ts";

export interface MapColors {
  /** Meer (Grundfläche). */
  sea: string;
  /** Flachwasser-Saum an der Küste (mit ~35 % Deckkraft, 10 px breit). */
  shallow: string;
  /** Land. */
  land: string;
  /** Küstenlinie (1,4–2 px). */
  coast: string;
  /** Hex-Raster (0,6 px). */
  grid: string;
  /** Landnamen (Newsreader, Versalien, gesperrt). */
  landLabel: string;
  /** Meeresnamen (Newsreader kursiv). */
  seaLabel: string;
  /** Kurslinien / Routen (gestrichelt 6/5). */
  route: string;
  /** Symbolfläche (eigener Hafen, Konvoi, Schildchen). */
  symbolFill: string;
  /** Symbolkontur und Schrift auf Schildchen. */
  symbolInk: string;
  /** Unbekanntes / fremdes Ziel (Kontur und „?“). */
  muted: string;
  /** Feind, Nest, Angriff: Kontur/Schrift und Fläche. */
  alarm: string;
  alarmFill: string;
  /** Rohstofffelder, Bergung. */
  brass: string;
  /** Eigene Verbände, Auswahl. */
  accent: string;
  /** Gute Siegchance. */
  good: string;
  /** Bedienelemente auf der Karte (Zoom, Wetter): Fläche und Linie. */
  controlFill: string;
  controlRule: string;
}

export const MAP_THEME: Record<Theme, MapColors> = {
  // Hafenpapier (V1): kühles, gedämpftes Meer neben warmem Papierland; Nachtpapier neutral dunkel statt Marineblau.
  light: {
    sea: "#d8e2e2", shallow: "#a9c3c6", land: "#ece5d4", coast: "#5a6472", grid: "#bccbcd",
    landLabel: "#6c6250", seaLabel: "#4a6470", route: "#b3361f",
    symbolFill: "#fffdf7", symbolInk: "#1a2230", muted: "#545d6b", alarm: "#b3361f", alarmFill: "#f8e6e1",
    brass: "#8f6f2e", accent: "#1f4e79", good: "#2c6a4a", controlFill: "#fffdf7", controlRule: "#ddd5c4",
  },
  dark: {
    sea: "#131b23", shallow: "#2c4656", land: "#25272b", coast: "#8e98a4", grid: "#1f2b36",
    landLabel: "#a69f8e", seaLabel: "#7d97ac", route: "#ff8f78",
    symbolFill: "#1a1d21", symbolInk: "#ece6da", muted: "#a9a397", alarm: "#ff8f78", alarmFill: "#3a1a14",
    brass: "#d9b25c", accent: "#8db6e0", good: "#8fc9a3", controlFill: "#1a1d21", controlRule: "#30343a",
  },
};

export function mapColors(theme: Theme): MapColors {
  return MAP_THEME[theme];
}

/** „#rrggbb“ → 0xRRGGBB für PixiJS. */
export function pixi(hex: string): number {
  return Number.parseInt(hex.slice(1), 16);
}
