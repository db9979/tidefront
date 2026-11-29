// Hafenpapier: schlichte Strich-Symbole (24er Raster, Entwurf V1) für Zustandsmarken, Rubriken und Werkzeugknöpfe.
// Immer aria-hidden – die Bedeutung steht daneben als Text (Zustand nie nur über Farbe oder Symbol).
const PATHS = {
  anchor: <><circle cx="12" cy="5" r="2" /><path d="M12 7v14" /><path d="M8 11h8" /><path d="M4 14a8 8 0 0 0 16 0" /></>,
  arrow: <><path d="M5 12h14" /><path d="M13 6l6 6-6 6" /></>,
  recall: <><path d="M9 14l-5-5 5-5" /><path d="M4 9h10a6 6 0 0 1 0 12h-3" /></>,
  pin: <><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11z" /><circle cx="12" cy="10" r="2.5" /></>,
  back: <path d="M15 5l-7 7 7 7" />,
  alert: <><path d="M12 3l9.5 17h-19z" /><path d="M12 10v4.5" /><path d="M12 17.5v.5" /></>,
  shield: <path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6z" />,
  flag: <><path d="M6 21V4" /><path d="M6 4h11l-3 4 3 4H6" /></>,
  compass: <><circle cx="12" cy="12" r="8.5" /><path d="M15.5 8.5l-2 5-5 2 2-5z" /></>,
  clock: <><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></>,
  doc: <><path d="M6 3h9l4 4v14H6z" /><path d="M15 3v4h4" /><path d="M9 12h7" /><path d="M9 16h7" /></>,
} as const;

export type LineIconId = keyof typeof PATHS;

export function LineIcon({ id, size = 16, stroke = 1.8, className }: { id: LineIconId; size?: number; stroke?: number; className?: string }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke}
      strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 ${className ?? ""}`}>
      {PATHS[id]}
    </svg>
  );
}
