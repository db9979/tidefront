import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { countLabel, errorText, failText, fmtNum, label } from "./lib/names.ts";
import { retryFailed, useThrottled } from "./lib/throttle.ts";
import { Icon } from "./icons.tsx";
import { useBackLayer } from "./lib/back.ts";
import { HScroll } from "./components/HScroll.tsx";
export { FilterChips, type ChipItem } from "./components/FilterChips.tsx"; // Ebene 2 der Umschalter (B7)
import { ReasonLine } from "./components/Remedy.tsx";
import type { RemedyDetail } from "./lib/remedies/types.ts";

/** Auf-/Zu-Zustand, auf Wunsch in localStorage gemerkt (Schlüssel „tf-open:…“). */
export function useStoredOpen(storageKey: string | undefined, defaultOpen: boolean): [boolean, (v: boolean) => void] {
  const [open, setOpenState] = useState(() => {
    if (!storageKey) return defaultOpen;
    const v = localStorage.getItem(`tf-open:${storageKey}`);
    return v === null ? defaultOpen : v === "1";
  });
  const setOpen = (v: boolean) => {
    setOpenState(v);
    if (storageKey) localStorage.setItem(`tf-open:${storageKey}`, v ? "1" : "0");
  };
  // Von außen aufklappen (openCard), auch wenn die Karte schon steht.
  useEffect(() => {
    if (!storageKey) return;
    const on = (e: Event) => { if ((e as CustomEvent<string>).detail === storageKey) setOpenState(true); };
    window.addEventListener("tf-open", on);
    return () => window.removeEventListener("tf-open", on);
  }, [storageKey]);
  return [open, setOpen];
}

/**
 * Einklappbare Karte von außen öffnen und hineinrollen (z. B. Stromfeld der Kopfleiste → „Versorgung“):
 * merkt „offen“, benachrichtigt eine stehende Karte und rollt, sobald das Element mit id da ist
 * (nach einem Reiterwechsel etwas später, damit die gemerkte Rollposition des Reiters es nicht überschreibt).
 */
export function openCard(storageKey: string, id: string) {
  localStorage.setItem(`tf-open:${storageKey}`, "1");
  window.dispatchEvent(new CustomEvent("tf-open", { detail: storageKey }));
  const until = performance.now() + 2500;
  let hits = 0;
  const tick = () => {
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ block: "start", behavior: hits === 0 ? "auto" : "smooth" });
      hits++;
    }
    // Mehrmals: Inhalt wächst beim Aufklappen, die Rollposition des Reiters wird bis zu ~1,2 s wiederhergestellt.
    if (performance.now() < until && hits < 4) setTimeout(tick, el ? 450 : 60);
  };
  setTimeout(tick, 30);
}

/**
 * Karte mit Kopfzeile. collapsible: Kopf wird zum Knopf (▾/▴), zugeklappt steht nur summary unter dem Titel;
 * storageKey merkt den Zustand geräteweit, defaultOpen gilt ohne gemerkten Zustand.
 */
export function Card({ title, children, right, collapsible, summary, storageKey, defaultOpen = true, id }: {
  title?: ReactNode; children: ReactNode; right?: ReactNode;
  collapsible?: boolean; summary?: ReactNode; storageKey?: string; defaultOpen?: boolean; id?: string;
}) {
  const [stored, setOpen] = useStoredOpen(collapsible ? storageKey : undefined, defaultOpen);
  const open = !collapsible || stored;
  // Hafenpapier: Rubrik statt Kasten – Newsreader-Titel (21 px) über einer 2-px-Tintenlinie, Inhalt offen auf dem Papier.
  const h2 = "tf-h2 flex items-center gap-2 min-w-0";
  return (
    <section id={id} className={`tf-card ${title === undefined ? "tf-card-plain" : ""}`}>
      {title !== undefined && (collapsible ? (
        <div className={`tf-rubric flex items-start justify-between gap-2 ${open ? "" : "!mb-0"}`}>
          <button type="button" aria-expanded={open} onClick={() => setOpen(!open)} className="tap -my-2 py-2 flex-1 min-w-0 text-left">
            <h2 className={h2}>{title}<span aria-hidden className="ml-auto text-ink2 text-[13px] leading-none font-sans">{open ? "▴" : "▾"}</span></h2>
            {!open && summary !== undefined && <div className="mt-1 text-sm text-ink normal-case tracking-normal font-sans">{summary}</div>}
          </button>
          {right}
        </div>
      ) : (
        <div className="tf-rubric flex items-end justify-between gap-2">
          <h2 className={h2}>{title}</h2>
          {right}
        </div>
      ))}
      {open && children}
    </section>
  );
}

type BtnKind = "primary" | "secondary" | "danger" | "ghost";
const KIND: Record<BtnKind, string> = {
  primary: "btn-primary",
  secondary: "btn-secondary",
  danger: "btn-danger",
  ghost: "btn-quiet",
};

/** Zurück-Knopf der Kopfzeilen: bricht nie um, mit Pfeil. */
export function BackButton({ onClick, label = "Zurück" }: { onClick: () => void; label?: string }) {
  return (
    <button type="button" onClick={onClick} className="tap shrink-0 whitespace-nowrap inline-flex items-center gap-1 rounded-lg pl-1 pr-3 text-ink font-medium text-[15px]">
      <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>{label}
    </button>
  );
}

/** Kleiner leiser Knopf für Kartenköpfe und Nebenaktionen in einer Zeile (44 px Tippfläche, schmal). */
export function SmallButton(props: { children: ReactNode; onClick?: () => void; disabled?: boolean; className?: string; expanded?: boolean }) {
  return (
    <button
      type="button"
      onClick={props.onClick}
      disabled={props.disabled}
      aria-expanded={props.expanded}
      className={`tap inline-flex items-center justify-center rounded-lg px-3 btn-quiet text-[12px] font-semibold disabled:opacity-45 ${props.className ?? ""}`}
    >
      {props.children}
    </button>
  );
}

/**
 * Knopf. onBlocked: grauer Knopf mit bekanntem Grund bleibt antippbar und ruft onBlocked (z. B. „Was hilft?“
 * aufklappen) statt nichts zu tun; er sieht weiter gesperrt aus (aria-disabled).
 */
export function Button(props: { children: ReactNode; onClick?: () => void; disabled?: boolean; kind?: BtnKind; className?: string; type?: "button" | "submit"; onBlocked?: () => void }) {
  const soft = !!props.disabled && !!props.onBlocked;
  return (
    <button
      type={props.type ?? "button"}
      onClick={soft ? props.onBlocked : props.onClick}
      disabled={props.disabled && !soft}
      aria-disabled={soft || undefined}
      className={`tap rounded-lg px-4 py-2 text-[14px] tracking-[0.02em] disabled:opacity-45 ${soft ? "opacity-45" : ""} ${KIND[props.kind ?? "primary"]} ${props.className ?? ""}`}
    >
      {props.children}
    </button>
  );
}

/**
 * Fehlermeldung am auslösenden Element; rollt bei neuer Meldung in den sichtbaren Bereich.
 * Mit code (Ablehnungscode des Servers) bietet sie „Was hilft?“ an (components/Remedy.tsx); detail liefert Zahlen.
 */
export function ErrorLine({ text, code, detail }: { text: string | null | undefined; code?: string | null; detail?: RemedyDetail }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (text) ref.current?.scrollIntoView?.({ block: "nearest", behavior: "smooth" });
  }, [text]);
  if (!text) return null;
  return (
    <div ref={ref} className="mt-2 scroll-mb-24">
      <ReasonLine code={code} text={text} detail={detail} className="text-red-300 text-sm" role="alert" />
    </div>
  );
}

export function Cost({ cost, have }: { cost: Record<string, number> | null | undefined; have?: Record<string, number> }) {
  if (!cost) return null;
  const parts = Object.entries(cost).filter(([, v]) => v > 0);
  if (parts.length === 0) return <span className="text-xs text-slate-400">kostenlos</span>;
  return (
    <span className="text-xs flex flex-wrap gap-x-2">
      {parts.map(([r, v]) => (
        <span key={r} className={`mono ${have && (have[r] ?? 0) < v ? "text-siegel font-semibold" : "text-slate-300"}`}>
          <Icon id={r} size={14} className="inline -mt-0.5" /> {fmtNum(v)}
        </span>
      ))}
    </span>
  );
}

/** Ganzzahl-Eingabe; max zeigt „alle“, limit begrenzt nur (z. B. auf das Bezahlbare); compact: schmales Feld für Listenzeilen. */
export function Stepper({ value, onChange, max, limit, compact = false }: { value: number; onChange: (v: number) => void; max?: number; limit?: number; compact?: boolean }) {
  const clamp = (v: number) => Math.max(0, Math.min(max ?? Infinity, limit ?? Infinity, Math.floor(v || 0)));
  return (
    <div className={`flex items-center ${compact ? "gap-0.5 shrink-0" : "gap-1"}`}>
      <button type="button" className={`${compact ? "h-11 w-11" : "tap"} rounded-lg btn-secondary text-lg`} onClick={() => onChange(clamp(value - 1))} aria-label="weniger">−</button>
      <input
        inputMode="numeric"
        aria-label="Anzahl"
        className={`${compact ? "w-9" : "w-16"} h-11 rounded-lg field text-center mono`}
        maxLength={8}
        value={value}
        // Nur der ganzzahlige Teil zählt: „1.5“ wird 1, nicht 15.
        onChange={(e) => onChange(clamp(Number(e.target.value.split(/[.,]/)[0].replace(/\D/g, ""))))}
      />
      <button type="button" className={`${compact ? "h-11 w-11" : "tap"} rounded-lg btn-secondary text-lg`} onClick={() => onChange(clamp(value + 1))} aria-label="mehr">+</button>
      {max !== undefined && (
        <button type="button" className="tap rounded-lg btn-secondary text-xs px-2" onClick={() => onChange(max)}>alle</button>
      )}
    </div>
  );
}

export function CountsLine({ counts }: { counts: Record<string, number> | null | undefined }) {
  const parts = Object.entries(counts ?? {}).filter(([, n]) => n > 0);
  if (parts.length === 0) return <span className="text-slate-400">–</span>;
  return <span>{parts.map(([id, n]) => `${fmtNum(n)} ${countLabel(id, n)}`).join(", ")}</span>;
}

/**
 * Ladezustand. cards: Skelett aus n Kartenumrissen (Inhalte innerhalb einer Ansicht) statt des Ankers.
 * Drosselt der Server (429) oder liegt ein Fehler vor (error), erscheint ein Hinweis mit „Erneut versuchen“.
 */
export function Loading({ cards, error, onRetry }: { cards?: number; error?: unknown; onRetry?: () => void } = {}) {
  const throttled = useThrottled();
  const failed = !!error || throttled > 0;
  if (failed) {
    const text = error ? failText(error) : errorText("rate");
    return (
      <div className="h-full grid place-items-center p-8" data-loading role="status">
        <div className="flex flex-col items-center gap-3 text-center max-w-xs">
          <Icon id="anker" size={40} />
          <span className="font-serif text-base text-ink">{text}</span>
          <Button kind="secondary" onClick={onRetry ?? retryFailed}>Erneut versuchen</Button>
        </div>
      </div>
    );
  }
  if (cards) {
    return (
      <div data-loading aria-busy="true" aria-label="Lädt …" role="status">
        {Array.from({ length: cards }, (_, i) => (
          <div key={i} className="panel rounded-xl p-3.5 mb-3 animate-pulse" aria-hidden="true">
            <div className="h-2.5 w-28 bg-rule rounded-full mb-3" />
            <div className="h-3 w-full bg-inset rounded-full mb-2" />
            <div className="h-3 w-4/5 bg-inset rounded-full mb-2" />
            <div className="h-3 w-3/5 bg-inset rounded-full" />
          </div>
        ))}
      </div>
    );
  }
  return (
    <div className="h-full grid place-items-center p-8 text-slate-400" data-loading>
      <div className="flex flex-col items-center gap-3">
        <Icon id="anker" size={48} className="animate-pulse" />
        <span className="font-serif italic text-base text-ink2">Lädt …</span>
      </div>
    </div>
  );
}

/** Blatt von unten (Info und Aktionen); Schließen per Hintergrund, Knopf, Escape oder Zurück-Taste. */
export function Sheet({ open, onClose, title, icon, children }: { open: boolean; onClose: () => void; title: ReactNode; icon?: ReactNode; children: ReactNode }) {
  const panel = useRef<HTMLDivElement>(null);
  const drag = useRef<{ startY: number; dy: number; grip: boolean } | null>(null);
  useBackLayer(open, onClose, 5);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [open, onClose]);
  if (!open) return null;

  // Griff und Kopfzeile: nach unten ziehen schließt das Blatt (ab 80 px), Antippen des Griffs ohne Bewegung ebenso.
  const setOffset = (dy: number, animate: boolean) => {
    const el = panel.current;
    if (!el) return;
    el.style.transition = animate ? "transform 160ms ease-out" : "none";
    el.style.transform = dy > 0 ? `translateY(${dy}px)` : "";
  };
  const onDown = (e: React.PointerEvent) => {
    const t = e.target as HTMLElement;
    if (t.closest("button[data-close]")) return;
    drag.current = { startY: e.clientY, dy: 0, grip: !!t.closest("[data-grip]") };
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!drag.current) return;
    drag.current.dy = Math.max(0, e.clientY - drag.current.startY);
    setOffset(drag.current.dy, false);
  };
  const onUp = (e: React.PointerEvent) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    if (d.dy > 80 || (d.grip && d.dy < 6 && e.type === "pointerup")) onClose();
    else setOffset(0, true);
  };

  // Am <body> zeichnen: so erben Blätter aus der dunklen Kopfleiste (.tf-head) deren Farben nicht.
  return createPortal(
    // Desktop (ab 1024 px, Navigationsumbau): rechte Schublade über der Seitenleiste statt mittig unten.
    <div className="fixed inset-0 z-50 flex items-end justify-center lg:items-stretch lg:justify-end text-ink font-sans" role="dialog" aria-modal="true">
      <button type="button" aria-label="Schließen" className="absolute inset-0 bg-[var(--tf-scrim)]" onClick={onClose} />
      <div ref={panel} className="sheet-in relative w-full max-w-xl max-h-[88vh] overflow-y-auto rounded-t-[12px] bg-card border-t-2 border-ink shadow-[0_-10px_30px_var(--tf-shadow)] px-4 pb-4 lg:max-w-[540px] lg:max-h-none lg:h-full lg:rounded-none lg:border-t-0 lg:border-l-2 lg:pt-[var(--tf-safe-top)]" style={{ paddingBottom: "calc(1rem + env(safe-area-inset-bottom))" }}>
        <div className="sticky top-0 z-10 bg-card -mx-4 px-4 touch-none select-none" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}>
          {/* Zeigertippen erledigt onUp (Zeiger ist eingefangen); onClick nur für Tastatur (detail 0). */}
          <button type="button" data-grip aria-label="Blatt schließen (oder nach unten ziehen)" onClick={(e) => e.detail === 0 && onClose()} className="flex items-center justify-center mx-auto h-11 w-28 cursor-grab">
            <span className="block h-1 w-10 rounded-full bg-rule" />
          </button>
          <div className="flex items-center gap-3 mb-3 pb-2 border-b border-rule">
            {icon}
            <h2 className="font-serif font-semibold text-[24px] leading-[1.15] tracking-[-0.01em] flex-1 min-w-0">{title}</h2>
            <button type="button" data-close className="tap rounded-[2px] text-ink text-base" onClick={onClose} aria-label="Schließen">✕</button>
          </div>
        </div>
        {children}
      </div>
    </div>,
    document.body,
  );
}

export function StatTable({ rows }: { rows: [string, string][] }) {
  return (
    <dl className="grid grid-cols-[1fr_auto] gap-x-3 text-sm">
      {rows.map(([k, v]) => (
        <div key={k} className="contents">
          <dt className="text-ink2 py-1 border-b border-dotted border-rule">{k}</dt>
          <dd className="text-right mono py-1 border-b border-dotted border-rule">{v}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Fortschrittsbalken (Hafenpapier: 3 px, Tinte auf Bahn; Farbe nur, wo sie etwas bedeutet). */
export function Bar({ value, tone = "sea" }: { value: number; tone?: "sea" | "brass" | "red" | "green" }) {
  const color = { sea: "bg-ink", brass: "bg-accent", red: "bg-siegel", green: "bg-moos" }[tone];
  const v = Math.max(0, Math.min(1, value));
  return (
    <div className="h-[3px] w-full tf-track">
      <div className={`h-full ${color}`} style={{ width: `${v * 100}%` }} />
    </div>
  );
}

export function Badge({ children, tone = "slate" }: { children: ReactNode; tone?: "slate" | "brass" | "green" | "red" | "sea" }) {
  const c = {
    slate: "border-rule text-ink2",
    brass: "border-messing text-messing",
    green: "border-moos text-moos",
    red: "border-siegel text-siegel",
    sea: "border-see text-see",
  }[tone];
  // Hafenpapier: Rubrikmarke ohne Kasten-Grund – Versalien, feine Linie in der Zustandsfarbe.
  return <span className={`inline-flex items-center border px-1.5 py-0.5 rounded-[2px] text-[11px] font-display font-bold uppercase tracking-[0.08em] ${c}`}>{children}</span>;
}

/** Ressourcen als Symbol und Zahl. */
export function ResChips({ values, empty = "–" }: { values: Record<string, number> | null | undefined; empty?: string }) {
  const parts = Object.entries(values ?? {}).filter(([, v]) => v > 0);
  if (parts.length === 0) return <span className="text-slate-400">{empty}</span>;
  return (
    <span className="inline-flex flex-wrap gap-x-3 gap-y-1">
      {parts.map(([r, v]) => (
        <span key={r} className="inline-flex items-center gap-1 mono"><Icon id={r} size={18} /> {fmtNum(v)}</span>
      ))}
    </span>
  );
}

/** Einheiten als Symbol und Anzahl. */
export function UnitChips({ counts }: { counts: Record<string, number> | null | undefined }) {
  const parts = Object.entries(counts ?? {}).filter(([, n]) => n > 0);
  if (parts.length === 0) return <span className="text-slate-400">–</span>;
  return (
    <span className="inline-flex flex-wrap gap-x-3 gap-y-1">
      {parts.map(([id, n]) => (
        <span key={id} className="inline-flex items-center gap-1" title={label(id)}><Icon id={id} size={22} /> <span className="mono">{fmtNum(n)}</span> <span className="text-ink2 text-xs">{countLabel(id, n)}</span></span>
      ))}
    </span>
  );
}

/** Kennung der Reiterleiste aus ihrem Namen („Meldungen“ → „seg-meldungen“) für aria-controls/tabpanel. */
function segId(aria: string): string {
  return `seg-${aria.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-")}`;
}

/**
 * Ebene 1 der zwei Umschalter-Bauformen (Ebene 2: FilterChips). Segment-Schalter (Unterreiter) im Muster von Meldungen: klebt oben, Newsreader, Tintenlinie unter dem gewählten.
 * Wahl wird mit storageKey geräteweit gemerkt (useSegment). Barrierefrei als Tabs: Pfeiltasten (←/→, Pos1/Ende)
 * wechseln, nur der gewählte Reiter liegt in der Tab-Reihenfolge; den Inhalt in <SegmentPanel label=…> legen.
 */
export function Segments<T extends string>({ items, value, onChange, label: aria, controls = false }: { items: { id: T; label: ReactNode; badge?: number; /** Zahl nur als Punkt zeigen (schmale Reiter); die Zahl steht im Namen für Screenreader. */ dot?: boolean }[]; value: T; onChange: (v: T) => void; label: string; /** Inhalt liegt in <SegmentPanel>. */ controls?: boolean }) {
  const id = segId(aria);
  const onKey = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    const i = items.findIndex((t) => t.id === value);
    const next = e.key === "ArrowRight" ? (i + 1) % items.length : e.key === "ArrowLeft" ? (i - 1 + items.length) % items.length
      : e.key === "Home" ? 0 : e.key === "End" ? items.length - 1 : -1;
    if (next < 0) return;
    e.preventDefault();
    onChange(items[next].id);
    const bar = e.currentTarget.parentElement;
    requestAnimationFrame(() => bar?.querySelector<HTMLElement>(`#${id}-${items[next].id}`)?.focus());
  };
  return (
    <div className="mb-3 sticky -top-3 -mx-3 z-10 bg-paper border-b border-rule">
      <HScroll className="gap-1 px-3 pt-1" role="tablist" label={aria} watch={value}>
        {items.map((t) => (
          <button key={t.id} id={`${id}-${t.id}`} type="button" role="tab" aria-selected={value === t.id} aria-controls={controls ? `${id}-panel` : undefined}
            tabIndex={value === t.id ? 0 : -1} onClick={() => onChange(t.id)} onKeyDown={onKey}
            className={`tap flex-auto shrink-0 px-3 whitespace-nowrap text-[17px] font-serif flex items-center justify-center gap-1.5 border-b-2 -mb-px ${value === t.id ? "border-ink text-ink" : "border-transparent text-ink2 !font-medium"}`}>
            <span>{t.label}</span>
            {!!t.badge && t.dot && <><span aria-hidden="true" data-testid="seg-dot" className="shrink-0 w-2 h-2 rounded-full bg-accent" /><span className="sr-only">, {t.badge} neu</span></>}
            {!!t.badge && !t.dot && <span className="shrink-0 min-w-5 h-5 px-1.5 rounded-full bg-accent text-on-accent text-[11px] mono grid place-items-center">{t.badge}</span>}
          </button>
        ))}
      </HScroll>
    </div>
  );
}

/** Inhalt zu einer Reiterleiste (gleicher label wie bei Segments). */
export function SegmentPanel({ label: aria, value, children }: { label: string; value: string; children: ReactNode }) {
  const id = segId(aria);
  return <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-${value}`}>{children}</div>;
}

/** Gewählter Unterreiter, in localStorage gemerkt („tf-seg:…“); unbekannte Werte fallen auf fallback zurück. */
export function useSegment<T extends string>(storageKey: string, ids: readonly T[], fallback: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => {
    const s = localStorage.getItem(`tf-seg:${storageKey}`) as T | null;
    return s && ids.includes(s) ? s : fallback;
  });
  return [v, (n: T) => { setV(n); localStorage.setItem(`tf-seg:${storageKey}`, n); }];
}

const ACTION_BAR_HOST = "tf-actionbar";

/**
 * Platz der Aktionsleiste: letztes Kind des gemeinsamen <main> (App.tsx), sticky am unteren Rand über der
 * Navigation. -mx-3 für volle Breite, -bottom-8 gleicht das Polster (pb-8) aus; leer unsichtbar.
 * Die Navigation darunter trägt bereits den Safe-Area-Abstand.
 */
export function ActionBarHost() {
  return <div id={ACTION_BAR_HOST} className="sticky -bottom-8 z-20 -mx-3 mt-3 empty:hidden" />;
}

/**
 * Fixierte Aktionsleiste (Auslaufen, Order, Angebot einstellen): bleibt beim Scrollen sichtbar, auch wenn die
 * Komponente tief in einer Karte steckt – sie wird per Portal in ActionBarHost gezeichnet. Je Ansicht höchstens eine.
 * Ohne Platz (z. B. außerhalb von <main>) erscheint sie an Ort und Stelle.
 */
export function ActionBar({ children }: { children: ReactNode }) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useLayoutEffect(() => setHost(document.getElementById(ACTION_BAR_HOST)), []);
  const bar = <div className="px-3 py-2 bg-card border-t border-rule">{children}</div>;
  return host ? createPortal(bar, host) : <div className="mt-3">{bar}</div>;
}

/** Einheitliches Taler-Zeichen für enge Tabellen (Münze aus icons-art, „credits“); Screenreader lesen „Taler“. */
export function TalerMark({ size = 14 }: { size?: number }) {
  return <span role="img" aria-label="Taler" className="inline-flex align-[-0.15em] ml-0.5"><Icon id="credits" size={size} /></span>;
}
