// Ruhige Karte: Auswahlliste eines Stapels (mehrere Zeichen dicht beieinander, Konvoibündel „×n“). Erscheint am
// Stapel; ein Eintrag wählt das Feld (Infoblatt) oder öffnet das Missionsblatt. Esc oder ✕ schließt.
import { useEffect, useRef } from "react";
import type { StackEntry } from "./stack-layer.ts";

/** Geöffnete Liste: Einträge und Lage des Stapels (CSS-Pixel im Kartenrahmen). */
export interface StackPick {
  entries: StackEntry[];
  x: number;
  y: number;
  /** Größe des Kartenrahmens (CSS-Pixel). */
  w: number;
  h: number;
}

const W = 248;

export function StackList({ pick, onPick, onClose }: { pick: StackPick | null; onPick: (e: StackEntry) => void; onClose: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!pick) return;
    const onKey = (ev: KeyboardEvent) => { if (ev.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    box.current?.querySelector("button")?.focus();
    return () => window.removeEventListener("keydown", onKey);
  }, [pick, onClose]);
  if (!pick) return null;
  // Rechts neben dem Stapel, im Kartenrahmen gehalten (rechts liegt die Knopfleiste: 56 px frei).
  const left = Math.max(8, Math.min(pick.w - W - 56, pick.x + 22));
  const top = Math.max(8, Math.min(pick.h - 60 - pick.entries.length * 40, pick.y - 24));
  return (
    <div ref={box} role="dialog" aria-label="Zeichen an dieser Stelle" data-testid="map-stapel"
      className="absolute z-20 rounded-[3px] bg-card border border-ink shadow-[0_6px_18px_rgba(24,39,58,0.25)] text-sm"
      style={{ left, top, width: W }}>
      <div className="flex items-center justify-between pl-3 pr-1 py-1 border-b border-rule">
        <span className="text-[11px] mono uppercase tracking-wider text-ink2">{pick.entries.length} an dieser Stelle</span>
        <button type="button" className="tap px-2 text-ink2" onClick={onClose} aria-label="Liste schließen">✕</button>
      </div>
      <ul className="max-h-[50vh] overflow-y-auto">
        {pick.entries.map((e, i) => {
          const h = e.missionId === undefined && e.hex ? e.hex() : null;
          return (
            <li key={i}>
              <button type="button" className="tap w-full text-left px-3 py-2 border-b border-rule last:border-b-0"
                data-hex={h ? `${h.col},${h.row}` : undefined} data-stack-mission={e.missionId}
                onClick={() => onPick(e)}>
                {e.label}
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
