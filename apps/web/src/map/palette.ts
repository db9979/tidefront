// „Seekarte 2.0“: Farbsatz der Pixi-Karte für hell/dunkel setzen (Symbole und Gelände). Aufruf vor dem Aufbau der
// Karte; bei einem Moduswechsel baut LazyHexMap die Karte neu auf (key = Modus).
import type { Theme } from "../lib/theme.ts";
import { setMapTheme } from "./symbols.ts";
import { setTerrainTheme } from "./terrain-raster.ts";

let current: Theme | null = null;

export function applyMapTheme(theme: Theme): void {
  if (current === theme) return;
  current = theme;
  setMapTheme(theme);
  setTerrainTheme(theme);
}
