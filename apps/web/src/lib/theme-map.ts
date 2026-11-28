// Kartenfarben „Seekarte 2.0“ (Entwurf S5Karte/S5Desktop) für hell und dunkel – NOCH NICHT VERDRAHTET.
// Die Karte (screens/HexMap.tsx, map/*) wird parallel umgebaut; nach dem Karten-Merge liest sie die Farben hier:
//   const c = mapColors(useTheme());           // React-Teil (lib/theme.ts), bei Moduswechsel neu zeichnen
//   g.fill(pixi(c.sea)) / stroke({ color: pixi(c.coast) }) …   // PixiJS erwartet Zahlen 0xRRGGBB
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
  /** Landnamen (Fraunces, Versalien, gesperrt). */
  landLabel: string;
  /** Meeresnamen (Fraunces kursiv). */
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
  light: {
    sea: "#d6e3e6", shallow: "#9fc0c8", land: "#ebe2cc", coast: "#5b6b78", grid: "#b8cbd1",
    landLabel: "#7a6c4f", seaLabel: "#4f6f7c", route: "#a8321f",
    symbolFill: "#fffaf0", symbolInk: "#14243a", muted: "#4a5568", alarm: "#a8321f", alarmFill: "#fbe9e4",
    brass: "#a37f2c", accent: "#1e3a5f", good: "#2f6b4f", controlFill: "#fffaf0", controlRule: "#d9cfb8",
  },
  dark: {
    sea: "#0f2236", shallow: "#2f5a78", land: "#262b2f", coast: "#8aa0b4", grid: "#1b3450",
    landLabel: "#a99f86", seaLabel: "#7f9fbe", route: "#ff8f78",
    symbolFill: "#15233a", symbolInk: "#ece4d2", muted: "#a3afc2", alarm: "#ff8f78", alarmFill: "#3a1712",
    brass: "#d9b25c", accent: "#8bb8e8", good: "#86c99a", controlFill: "#15233a", controlRule: "#2a3b55",
  },
};

export function mapColors(theme: Theme): MapColors {
  return MAP_THEME[theme];
}

/** „#rrggbb“ → 0xRRGGBB für PixiJS. */
export function pixi(hex: string): number {
  return Number.parseInt(hex.slice(1), 16);
}
