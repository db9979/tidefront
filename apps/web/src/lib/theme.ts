// Hell/Dunkel („Hafenpapier“: Hafenpapier und Nachtpapier): Wahl Hell, Dunkel oder System (Standard), geräteweit in localStorage „tf-theme“.
// index.html setzt <html data-theme> schon vor dem ersten Bild (kein Flackern); hier wird es bei einer neuen Wahl
// und bei einem Wechsel der Systemeinstellung nachgezogen, samt <meta name="theme-color"> (Statusleiste).
import { useSyncExternalStore } from "react";

export type ThemePref = "light" | "dark" | "system";
export type Theme = "light" | "dark";

const KEY = "tf-theme";
/** Farbe der Statusleiste je Modus = Statusstreifen (theme.css --tf-statusbar). */
export const THEME_COLOR: Record<Theme, string> = { light: "#1a2230", dark: "#121417" };

const listeners = new Set<() => void>();

export function readThemePref(): ThemePref {
  try {
    const v = localStorage.getItem(KEY);
    return v === "light" || v === "dark" ? v : "system";
  } catch {
    return "system";
  }
}

function systemDark(): boolean {
  return typeof window !== "undefined" && !!window.matchMedia?.("(prefers-color-scheme: dark)").matches;
}

/** Wirksamer Modus aus Wahl und Systemeinstellung. */
export function resolveTheme(pref: ThemePref, sysDark: boolean): Theme {
  return pref === "system" ? (sysDark ? "dark" : "light") : pref;
}

export function currentTheme(): Theme {
  return document.documentElement.dataset.theme === "dark" ? "dark" : "light";
}

export function applyTheme(): void {
  const t = resolveTheme(readThemePref(), systemDark());
  const root = document.documentElement;
  if (root.dataset.theme !== t) root.dataset.theme = t;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", THEME_COLOR[t]);
  listeners.forEach((l) => l());
}

export function setThemePref(p: ThemePref): void {
  try {
    if (p === "system") localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, p);
  } catch { /* privater Modus: gilt nur für diese Sitzung */ }
  applyTheme();
}

let installed = false;
/** Einmal beim Start: Systemwechsel (prefers-color-scheme) und Wahl in anderen Tabs nachziehen. */
export function installTheme(): void {
  if (installed || typeof window === "undefined") return;
  installed = true;
  applyTheme();
  window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener?.("change", applyTheme);
  window.addEventListener("storage", (e) => { if (e.key === KEY) applyTheme(); });
}

function subscribe(l: () => void) {
  listeners.add(l);
  return () => listeners.delete(l);
}

/** Gewählte Einstellung (für die Auswahl in Einstellungen → Spiel). */
export function useThemePref(): ThemePref {
  return useSyncExternalStore(subscribe, readThemePref, () => "system");
}

/** Wirksamer Modus (z. B. für Canvas-Farben der Karte, lib/theme-map.ts). */
export function useTheme(): Theme {
  return useSyncExternalStore(subscribe, currentTheme, () => "light");
}
