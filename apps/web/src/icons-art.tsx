// Symbolsatz „Seekarte“: Kupferstich – Tintenkontur, Schraffur als Schatten, Papier als Licht.
// Schiffe und Panzer im Seitenriss, Flugzeuge in Draufsicht, Gebäude im Aufriss. Raster 64×64.
import type { ReactNode, SVGAttributes } from "react";
import { mv } from "./icons-motion.tsx";

// Farben als CSS-Variablen (theme.css --tf-art-*): im dunklen Modus Lichtlinien auf Nachtpapier, in der Kopfleiste hell.
export const INK = "var(--tf-art-ink)";
export const PAPER = "var(--tf-art-paper)";
export const SIEGEL = "var(--tf-art-siegel)";
export const SEE = "var(--tf-art-see)";
export const MOOS = "var(--tf-art-moos)";
export const MESSING = "var(--tf-art-messing)";

type P = SVGAttributes<SVGElement>;
const K = { stroke: INK, strokeWidth: 2.4, strokeLinejoin: "round", strokeLinecap: "round" } as const;
const h: P = { fill: "url(#tf-h)", ...K };
const hd: P = { fill: "url(#tf-hd)", ...K };
const p: P = { fill: PAPER, ...K };
const ln: P = { fill: "none", ...K };
const red: P = { fill: SIEGEL, ...K, strokeWidth: 1.6 };
const WATER = <path d="M2 55 q5 -3 10 0 t10 0 t10 0 t10 0 t10 0 t10 0" fill="none" stroke={SEE} strokeWidth={1.8} strokeLinecap="round" />;
const GROUND = <path d="M2 56 H62" {...ln} strokeWidth={1.8} />;
const nav = (d: string, extra?: ReactNode) => (
  <>
    <path d={d} fill="none" stroke="currentColor" strokeWidth={3.4} strokeLinejoin="round" strokeLinecap="round" />
    {extra}
  </>
);

export const ART: Record<string, ReactNode> = {
  // ---------------------------------------------------------------- Ressourcen
  stahl: (<><path d="M7 45 L17 27 H47 L57 45 Z" {...h} /><path d="M17 27 L24 17 H40 L47 27 Z" {...p} /><path d="M7 45 H57" {...ln} /></>),
  treibstoff: (<><rect x="15" y="9" width="34" height="47" rx="4" {...h} /><path d="M15 23 H49 M15 42 H49" {...ln} /><rect x="35" y="5" width="8" height="5" {...p} /></>),
  elektronik: (<><path d="M24 10 V18 M32 10 V18 M40 10 V18 M24 46 V54 M32 46 V54 M40 46 V54 M10 24 H18 M10 32 H18 M10 40 H18 M46 24 H54 M46 32 H54 M46 40 H54" {...ln} /><rect x="18" y="18" width="28" height="28" {...p} /><rect x="26" y="26" width="12" height="12" {...h} /></>),
  proviant: (<><path d="M9 25 H55 V53 H9 Z" {...h} /><path d="M7 15 H57 V25 H7 Z" {...p} /><path d="M26 35 H38" {...ln} strokeWidth={3} /></>),
  // Taler (Id bleibt „credits“): Münze mit Rändelung und großem T.
  credits: (<><circle cx="32" cy="32" r="22" {...p} /><circle cx="32" cy="32" r="19.5" fill="none" stroke={MESSING} strokeWidth={2} strokeDasharray="1.4 2.2" /><circle cx="32" cy="32" r="15" fill="none" stroke={MESSING} strokeWidth={1.6} /><path d="M24.5 24 H39.5 M32 24 V41" fill="none" stroke={MESSING} strokeWidth={3.2} strokeLinecap="round" /></>),
  strom: <path d="M37 5 L16 36 H30 L25 59 L48 25 H34 Z" {...h} />,

  // ---------------------------------------------------------------- Gebäude (Aufriss)
  kommandozentrale: (<><path d="M6 56 V34 H58 V56 Z" {...h} /><path d="M23 56 V18 H41 V56 Z" {...p} /><path d="M28 25 H36 M28 32 H36 M28 39 H36 M28 46 H36" {...ln} strokeWidth={1.8} /><path d="M32 18 V5" {...ln} /><path d="M32 5 L44 8.5 L32 12 Z" {...red} />{GROUND}</>),
  stahlwerk: (<><path d="M5 56 V33 L17 26 V33 L29 26 V33 L41 26 V56 Z" {...h} /><path d="M45 56 V10 H52 V56 Z" {...p} /><path d="M11 40 H17 V48 H11 Z M22 40 H28 V48 H22 Z M33 40 H38 V48 H33 Z" {...p} strokeWidth={1.6} /><path d="M48.5 7 C47 3 51 2 54 -1" {...mv("steam", 49, 7)} {...ln} strokeWidth={1.6} strokeDasharray="2 3" />{GROUND}</>),
  raffinerie: (<><path d="M5 56 V36 A9 4 0 0 1 23 36 V56 Z" {...h} /><path d="M26 56 V30 A8 3.5 0 0 1 42 30 V56 Z" {...p} /><path d="M47 56 V12 H53 V56 Z" {...h} /><path d="M45 20 H55 M45 30 H55 M45 40 H55" {...ln} strokeWidth={1.6} /><path d="M58 56 V8" {...ln} strokeWidth={1.8} /><path d="M58 7 C55 3 59 1 58 -2 C61 1 62 4 58 7 Z" {...red} />{GROUND}</>),
  chipfabrik: (<><path d="M4 56 V28 H60 V56 Z" {...p} /><path d="M13 28 V20 H26 V28 M38 28 V22 H51 V28" {...h} /><path d="M9 35 H55 M9 41 H55 M9 47 H55" {...ln} strokeWidth={1.6} />{GROUND}</>),
  versorgungshof: (<><path d="M4 56 V34 L20 21 L36 34 V56 Z" {...p} /><path d="M4 34 L20 21 L36 34 L32 36 L20 26 L8 36 Z" {...h} /><path d="M15 56 V44 H25 V56 M15 44 L25 56 M25 44 L15 56" {...ln} strokeWidth={1.6} /><path d="M42 56 V18 A7 5 0 0 1 56 18 V56 Z" {...h} /><path d="M42 30 H56 M42 42 H56" {...ln} strokeWidth={1.6} />{GROUND}</>),
  kraftwerk: (<><path d="M7 56 C11 44 11 30 8 16 H32 C29 30 29 44 33 56 Z" {...h} /><path d="M36 56 V34 H58 V56 Z" {...p} /><path d="M40 40 H45 M49 40 H54 M40 47 H45 M49 47 H54" {...ln} strokeWidth={1.6} /><path d="M13 13 C11 8 17 7 19 4 C21 7 27 6 28 10" {...ln} strokeWidth={1.6} strokeDasharray="2 3" />{GROUND}</>),
  lagerkomplex: (<><path d="M3 56 V32 L32 22 L61 32 V56 Z" {...p} /><path d="M3 32 L32 22 L61 32" {...ln} /><path d="M9 56 V40 H21 V56 Z M26 56 V40 H38 V56 Z M43 56 V40 H55 V56 Z" {...mv("glow")} {...h} />{GROUND}</>),
  tiefbunker: (<><path d="M3 56 Q32 14 61 56 Z" {...h} /><path d="M24 56 V42 Q32 34 40 42 V56 Z" {...mv("glow")} {...p} /><path d="M32 36 V56" {...ln} strokeWidth={1.6} />{GROUND}</>),
  werft: (<><path d="M10 56 V10 H44 M10 18 L18 10 M38 10 V24" {...ln} /><path d="M36 24 h4 v4 h-4 Z" {...p} strokeWidth={1.6} /><path d="M20 44 H60 L55 53 H25 Z" {...h} /><path d="M32 44 V36 H44 V44" {...p} strokeWidth={1.8} />{WATER}</>),
  kaserne: (<><path d="M4 56 V34 L32 20 L60 34 V56 Z" {...p} /><path d="M4 34 L32 20 L60 34 L56 37 L32 25 L8 37 Z" {...h} /><path d="M27 56 V44 H37 V56 M11 42 H19 V48 H11 Z M45 42 H53 V48 H45 Z" {...mv("glow")} {...ln} strokeWidth={1.8} />{GROUND}</>),
  flugfeld: (<><path d="M6 48 Q6 22 30 22 Q54 22 54 48 Z" {...h} /><path d="M18 48 V36 H42 V48 Z" {...p} /><path d="M2 56 H62" {...ln} /><path d="M8 56 H16 M24 56 H32 M40 56 H48" stroke={PAPER} strokeWidth={1.4} /></>),
  radarstation: (<><path d="M32 56 V30 M22 56 L32 38 L42 56" {...ln} /><g {...mv("scan", 32, 30)}><path d="M12 14 Q28 42 52 24 Z" {...p} /><path d="M18 18 Q28 34 46 25" {...ln} strokeWidth={1.4} /><path d="M32 22 L40 12" {...ln} strokeWidth={1.8} /></g><path d="M48 6 a10 10 0 0 1 8 10 M50 1 a16 16 0 0 1 11 15" {...mv("glow", 52, 10)} fill="none" stroke={SEE} strokeWidth={1.8} strokeLinecap="round" />{GROUND}</>),
  hafenkommandantur: (<><path d="M8 56 V30 H44 V56 Z" {...p} /><path d="M4 30 L26 16 L48 30 Z" {...h} /><path d="M48 56 V14 H56 V56 Z" {...p} /><path d="M48.5 24 H55.5 M48.5 34 H55.5" stroke={SIEGEL} strokeWidth={3} /><path d="M46 14 H58 L56 9 H48 Z" {...hd} strokeWidth={1.6} /><path d="M20 56 V42 H32 V56 M14 36 H20 M32 36 H38" {...ln} strokeWidth={1.8} />{WATER}</>),

  // Strom (v1.6): Windpark, Solarfeld, Speicherwerk.
  windpark: (<><path d="M20 56 L22 23 L24 56 Z M44 56 L46 33 L48 56 Z" {...p} strokeWidth={1.8} /><path d="M22 22 L23 5 Q19 14 22 22 Z M22 22 L37 29 Q28 21 22 22 Z M22 22 L7 30 Q16 30 22 22 Z" {...h} strokeWidth={1.6} /><path d="M46 32 L47 20 Q43 26 46 32 Z M46 32 L56 37 Q51 31 46 32 Z M46 32 L36 38 Q42 37 46 32 Z" {...h} strokeWidth={1.4} /><circle cx="22" cy="22" r="2.2" fill={INK} /><circle cx="46" cy="32" r="1.8" fill={INK} />{GROUND}</>),
  solarfeld: (<><circle cx="50" cy="12" r="6" {...p} strokeWidth={1.8} /><path d="M50 2 V0 M60 12 H62 M57 5 L59 3 M41 5 L39 3" {...ln} strokeWidth={1.6} /><path d="M4 48 L13 33 H39 L30 48 Z" {...h} /><path d="M8.5 40.5 H34.5 M22 33 L17 48" {...ln} strokeWidth={1.4} /><path d="M27 56 L35 44 H60 L52 56 Z" {...p} /><path d="M31 50 H56 M47 44 L40 56" {...ln} strokeWidth={1.4} /><path d="M14 48 V56 M26 48 V56" {...ln} strokeWidth={1.8} />{GROUND}</>),
  speicherwerk: (<><path d="M6 56 V26 H58 V56 Z" {...p} /><path d="M12 32 H22 V50 H12 Z M27 32 H37 V50 H27 Z M42 32 H52 V50 H42 Z" {...h} strokeWidth={1.8} /><path d="M15 26 V21 H19 V26 M45 26 V21 H49 V26" {...ln} strokeWidth={1.8} /><path d="M34 4 L26 16 H32 L28 25 L38 12 H32 Z" {...red} />{GROUND}</>),
  // Ökostrom (v1.21): Elektrolyse (Zellenhalle mit Tank und Blasen), Seekabel (Trommel, Kabel ins Wasser).
  elektrolyse: (<><path d="M4 56 V34 L12 28 L20 34 L28 28 L36 34 V56 Z" {...p} /><path d="M9 56 V44 H15 V56 Z M21 56 V44 H27 V56 Z" {...h} strokeWidth={1.6} /><path d="M40 56 V24 A8 4 0 0 1 56 24 V56 Z" {...h} /><path d="M36 46 H40" {...ln} strokeWidth={1.8} /><path d="M12 40 a1.6 1.6 0 1 0 0.1 0 M24 38 a1.6 1.6 0 1 0 0.1 0" {...ln} strokeWidth={1.2} /><path d="M48 18 C45 13 50 11 48 6" {...ln} strokeWidth={1.4} strokeDasharray="2 2" />{GROUND}</>),
  seekabel: (<><path d="M4 50 V30 L14 22 L24 30 V50 Z" {...p} /><circle cx="34" cy="40" r="9" {...h} /><circle cx="34" cy="40" r="3" {...p} strokeWidth={1.4} /><path d="M43 40 C52 40 54 50 62 52" {...ln} strokeWidth={2.2} /><path d="M2 50 H40" {...ln} strokeWidth={1.8} />{WATER}</>),

  forschungsamt: (<><path d="M6 56 V32 H58 V56 Z" {...p} /><path d="M18 32 A14 14 0 0 1 46 32 Z" {...h} /><path d="M33 22 L52 8" {...ln} strokeWidth={3.4} /><path d="M50 4 L56 12" {...ln} strokeWidth={1.8} /><path d="M13 40 H21 V48 H13 Z M43 40 H51 V48 H43 Z M28 56 V42 H36 V56" {...ln} strokeWidth={1.8} />{GROUND}</>),
  // Nachrichtendienst: unscheinbares Kontor mit Funkmast und verhängtem Fenster, Antenne mit Wellen.
  nachrichtendienst: (<><path d="M8 56 V30 L26 20 L44 30 V56 Z" {...p} /><path d="M8 30 L26 20 L44 30" {...ln} /><path d="M15 36 H23 V46 H15 Z" {...h} strokeWidth={1.8} /><path d="M29 56 V42 H37 V56" {...ln} strokeWidth={1.8} /><path d="M52 56 V12 M46 56 L52 30 L58 56" {...ln} strokeWidth={1.8} />{["M45 9 a8 8 0 0 1 14 0", "M41 5 a13 13 0 0 1 22 0"].map((d, i) => <path key={i} d={d} {...mv("ping", 52, 12, i * 0.9 - 3)} fill="none" stroke={SEE} strokeWidth={1.6} strokeLinecap="round" />)}<circle cx="52" cy="12" r="2.4" {...mv("blink", 52, 12)} {...red} />{GROUND}</>),

  // ---------------------------------------------------------------- Forschung (Techniken und Würfel)
  wuerfel: (<g {...mv("tilt", 32, 58)}><path d="M32 6 L56 18 V46 L32 58 L8 46 V18 Z" {...p} /><path d="M32 30 L56 18 V46 L32 58 Z" {...h} /><path d="M8 18 L32 30 L56 18 M32 30 V58" {...ln} /><ellipse cx="32" cy="18" rx="4" ry="2.4" fill={SIEGEL} /><circle cx="15" cy="30" r="2.6" fill={INK} /><circle cx="25" cy="44" r="2.6" fill={INK} /></g>),
  turbine: (<><circle cx="32" cy="32" r="25" {...p} /><g {...mv("spin")}><path d="M32 32 L32 9 Q43 13 41 24 Z M32 32 L55 32 Q51 43 40 41 Z M32 32 L32 55 Q21 51 23 40 Z M32 32 L9 32 Q13 21 24 23 Z" {...h} strokeWidth={1.8} /></g><circle cx="32" cy="32" r="4.5" fill={INK} /></>),
  sonar: (<><path d="M6 20 H58 L51 29 H13 Z" {...h} /><path d="M24 20 V12 H38 V20" {...p} strokeWidth={1.8} />{["M20 38 Q32 46 44 38", "M13 45 Q32 57 51 45", "M6 52 Q32 68 58 52"].map((d, i) => <path key={i} d={d} {...mv("ping", 32, 32, i * 0.9 - 3)} fill="none" stroke={SEE} strokeWidth={2.2} strokeLinecap="round" />)}<circle cx="32" cy="33" r="2.6" {...mv("blink", 32, 33)} fill={SIEGEL} /></>),
  torpedo: (<><g {...mv("drift")}><path d="M12 30 Q12 23 20 23 H50 Q59 23 61 30 Q59 37 50 37 H20 Q12 37 12 30 Z" {...h} /><path d="M12 30 L4 21 M12 30 L4 39 M50 23 V37" {...ln} strokeWidth={1.8} /><path d="M54 30 h3" {...mv("blink", 55, 30)} stroke={SIEGEL} strokeWidth={3} strokeLinecap="round" /></g>{WATER}</>),
  panzerung: (<><path d="M8 10 H56 V40 Q56 52 32 58 Q8 52 8 40 Z" {...h} /><path d="M8 24 H56 M32 10 V58" {...ln} strokeWidth={1.8} />{[14, 26, 38, 50].map((x, i) => <circle key={x} {...mv("blink", x, 17, i * 0.8 - 4)} cx={x} cy={17} r={2.4} fill={PAPER} stroke={INK} strokeWidth={1.4} />)}</>),
  zahnrad: (<g {...mv("spinslow")}><path d="M28 5 H36 L37 12 L43 14 L48 9 L55 16 L50 21 L52 27 L59 28 V36 L52 37 L50 43 L55 48 L48 55 L43 50 L37 52 L36 59 H28 L27 52 L21 50 L16 55 L9 48 L14 43 L12 37 L5 36 V28 L12 27 L14 21 L9 16 L16 9 L21 14 L27 12 Z" {...h} /><circle cx="32" cy="32" r="9" {...p} /></g>),
  tarnnetz: (<><path d="M5 55 Q11 21 32 17 Q53 21 59 55 Z" {...p} /><path d="M11 40 H53 M8 48 H56 M19 25 L45 55 M45 25 L19 55 M32 17 V55" {...ln} strokeWidth={1.3} /><path d="M16 32 q5 -5 10 0 M38 32 q5 -5 10 0 M27 46 q5 -5 10 0" {...mv("drift")} stroke={MOOS} strokeWidth={3.2} fill="none" strokeLinecap="round" />{GROUND}</>),
  kran: (<><path d="M14 56 V8 M14 8 H56 M14 17 L23 8" {...ln} /><g {...mv("tilt", 48, 8)}><path d="M48 8 V28" {...ln} /><path d="M43 28 H53 V38 H43 Z" {...h} strokeWidth={1.8} /></g><path d="M6 56 H24 M30 56 V44 H46 V56" {...ln} strokeWidth={1.8} />{GROUND}</>),

  // ---------------------------------------------------------------- Schiffe (Seitenriss)
  korvette: (<><g {...mv("rock", 32, 46)}><path d="M3 40 H61 L55 50 H11 Z" {...h} /><path d="M22 40 V31 H35 V24 H44 V31 H51 V40 Z" {...p} /><path d="M40 24 V12 M36 16 H44" {...ln} strokeWidth={1.8} /><path d="M9 38 H16 V40 M4 35.5 L12 37.5" {...ln} strokeWidth={2} /></g>{WATER}</>),
  zerstoerer: (<><g {...mv("rock", 32, 47, -2)}><path d="M2 40 H62 L56 51 H10 Z" {...h} /><path d="M17 40 V30 H47 V40 Z" {...p} /><path d="M23 30 V23 H33 V30" {...p} /><path d="M37 30 V21 H43 V30 Z" {...hd} strokeWidth={1.8} /><path d="M28 23 V10 M24 14 H32" {...ln} strokeWidth={1.8} /><path d="M7 37.5 L14 38.5 M50 38.5 L57 37.5" {...ln} /></g>{WATER}</>),
  landungsschiff: (<><g {...mv("rock", 32, 46, -4)}><path d="M2 38 H62 L60 50 H9 L2 44 Z" {...h} /><path d="M46 38 V22 H58 V38 Z" {...p} /><path d="M12 32 H40 V38 H12 Z" {...p} strokeWidth={1.8} /><path d="M52 22 V12 M2 38 V32 H8" {...ln} strokeWidth={1.8} /><path d="M49 27 H55" {...ln} strokeWidth={1.6} /></g>{WATER}</>),
  uboot: (<><g {...mv("dive", 32, 44)}><path d="M3 44 Q5 37 15 37 H50 Q59 37 62 43 Q59 49 50 50 H14 Q5 50 3 44 Z" {...h} /><path d="M26 37 V28 Q26 25 29 25 H39 L43 31 V37 Z" {...p} /><path d="M34 25 V10 M30 25 V17" {...ln} strokeWidth={1.8} /><path d="M34 10 H39" {...mv("look", 34, 10)} {...ln} strokeWidth={1.8} /></g><path d="M2 45 q5 -3 10 0 t10 0 t10 0 t10 0 t10 0 t10 0" fill="none" stroke={SEE} strokeWidth={1.8} strokeLinecap="round" />{WATER}</>),
  // See: Minenleger (Seitenriss mit Minen auf den Heckschienen) und Minenräumer (Räumgeschirr mit Scherbrett).
  minenleger: (<><g {...mv("rock", 32, 46, -1)}><path d="M3 40 H61 L55 50 H11 Z" {...h} /><path d="M30 40 V30 H48 V40 Z" {...p} /><path d="M40 30 V16 M36 20 H44" {...ln} strokeWidth={1.8} />{[10, 17, 24].map((x) => <circle key={x} cx={x} cy={36} r={3} {...hd} strokeWidth={1.6} />)}</g><g {...mv("bob", 4, 57)}><path d="M4 44 V54" {...ln} strokeWidth={1.4} strokeDasharray="2 2.5" /><circle cx="4" cy="57" r="2.6" fill={SIEGEL} stroke={INK} strokeWidth={1.2} /></g>{WATER}</>),
  minenraeumer: (<><g {...mv("rock", 38, 44, -3)}><path d="M14 38 H62 L57 48 H19 Z" {...h} /><path d="M38 38 V29 H54 V38 Z" {...p} /><path d="M46 29 V15 M42 19 H50" {...ln} strokeWidth={1.8} /></g><g {...mv("tilt", 16, 40, -1)}><path d="M16 40 L3 52" {...ln} strokeWidth={1.4} /><path d="M1 49 L7 55 L4 57 Z" {...p} strokeWidth={1.4} /></g><path d="M22 40 L13 56" {...ln} strokeWidth={1.2} strokeDasharray="2 2" /><circle cx="13" cy="59" r="2.2" {...mv("bob", 13, 59)} {...hd} strokeWidth={1.2} />{WATER}</>),
  schnellboot: (<><g {...mv("rockfast", 32, 47)}><path d="M6 43 H58 L50 51 H14 Z" {...h} /><path d="M24 43 L29 35 H41 L44 43 Z" {...p} /><path d="M35 35 V25" {...ln} strokeWidth={1.8} /><path d="M35 25 L44 27.5 L35 30 Z" {...mv("flag", 35, 27.5)} {...red} /></g><path d="M1 49 H8 M2 45 H7" {...mv("blink", 4, 47)} {...ln} strokeWidth={1.6} />{WATER}</>),

  // ---------------------------------------------------------------- Landeinheiten
  schuetzen: (<><path d="M14 58 C14 47 22 42 32 42 C42 42 50 47 50 58 Z" {...h} /><path d="M25 27 H39 V32 A7 7 0 0 1 25 32 Z" {...p} /><path d="M19 28 C19 17 25 11 32 11 C39 11 45 17 45 28 Z" {...h} /><path d="M47 14 L55 58" {...mv("tilt", 55, 58)} {...ln} strokeWidth={2.8} /></>),
  pioniere: (<><path d="M14 58 C14 47 22 42 32 42 C42 42 50 47 50 58 Z" {...h} /><path d="M25 27 H39 V32 A7 7 0 0 1 25 32 Z" {...p} /><path d="M19 28 C19 17 25 11 32 11 C39 11 45 17 45 28 Z" {...p} /><path d="M24 19 H40" {...ln} strokeWidth={1.8} /><g {...mv("tilt", 52, 58, -2)}><path d="M52 12 V44" {...ln} strokeWidth={2.6} /><path d="M46 44 H58 L56 56 H48 Z" {...hd} /></g></>),
  kampfpanzer: (<><path d="M5 40 H59 L55 49 H9 Z" {...h} /><path d="M18 40 V32 L24 27 H41 L46 32 V40 Z" {...p} /><path d="M45 31 H62" {...mv("elev", 45, 31)} {...ln} strokeWidth={3.2} /><path d="M9 49 H55" {...ln} />{[14, 23, 32, 41, 50].map((x) => <circle key={x} cx={x} cy={52} r={3.5} {...p} strokeWidth={1.8} />)}{GROUND}</>),
  piratenmiliz: (<><path d="M14 58 C14 47 22 42 32 42 C42 42 50 47 50 58 Z" {...h} /><path d="M25 26 H39 V31 A7 7 0 0 1 25 31 Z" {...p} /><path d="M20 27 C20 17 25 11 32 11 C39 11 44 17 44 27 L50 32 L43 31 Z" {...red} strokeWidth={2.2} /><path d="M50 18 Q58 34 50 56" {...mv("tilt", 50, 56)} {...ln} /></>),
  // Spion: Gestalt im Mantel mit Hut, hochgeschlagener Kragen, Aktentasche.
  spion: (<><path d="M17 58 L21 34 Q32 28 43 34 L47 58 Z" {...h} /><path d="M27 31 L32 40 L37 31" {...p} strokeWidth={1.8} /><circle cx="32" cy="22" r="7" {...p} /><path d="M20 17 H44 M24 17 Q25 7 32 7 Q39 7 40 17" {...h} /><path d="M27 23 H37" {...ln} strokeWidth={2} /><g {...mv("tilt", 49, 43)}><path d="M44 46 H54 V56 H44 Z" {...p} strokeWidth={1.8} /><path d="M47 46 V43 H51 V46" {...ln} strokeWidth={1.6} /></g></>),

  // ---------------------------------------------------------------- Luft (Draufsicht)
  abfangjaeger: (<g {...mv("hover")}><path d="M32 3 L36 20 L57 44 V49 L36 43 L35 54 L41 59 H23 L29 54 L28 43 L7 49 V44 L28 20 Z" {...h} /><ellipse cx="32" cy="21" rx="2.6" ry="6" {...p} strokeWidth={1.6} /></g>),
  jagdbomber: (<g {...mv("hover", 32, 32, -3)}><path d="M6 31 L28 24 V37 L6 40 Z M58 31 L36 24 V37 L58 40 Z" {...h} /><path d="M29 4 H35 L37 14 V52 L43 59 H21 L27 52 V14 Z" {...p} /><circle cx="18" cy="38" r="2.4" fill={INK} /><circle cx="46" cy="38" r="2.4" fill={INK} /></g>),
  aufklaerungsdrohne: (<g {...mv("hover", 32, 30, -5)}><path d="M3 26 H61 V31 H3 Z" {...h} /><path d="M30 8 H34 L35 54 H29 Z" {...p} /><path d="M23 51 H41" {...ln} /><circle cx="32" cy="14" r="2.6" {...mv("blink", 32, 14)} fill={SEE} /></g>),

  // ---------------------------------------------------------------- Anlagen
  kuestenbatterie: (<><path d="M38 38 L61 27" {...mv("elev", 38, 38)} {...ln} strokeWidth={4} /><path d="M7 54 V43 Q7 34 19 34 H45 Q57 34 57 43 V54 Z" {...h} /><path d="M17 44 H38" stroke={INK} strokeWidth={3.4} strokeLinecap="round" />{WATER}</>),
  flakstellung: (<><path d="M27 40 L19 9 M37 40 L45 9" {...mv("tilt", 32, 42)} {...ln} strokeWidth={3} /><circle cx="32" cy="42" r="7" {...p} /><path d="M8 56 Q8 44 32 44 Q56 44 56 56 Z" {...h} />{GROUND}</>),
  bunkerlinie: (<><path d="M3 56 L10 38 H22 L28 56 Z M23 56 L30 38 H42 L48 56 Z M43 56 L50 38 H58 L62 56" {...h} /><path d="M13 45 H19 M33 45 H39 M51 45 H56" {...mv("glow")} stroke={INK} strokeWidth={2.6} strokeLinecap="round" /></>),
  minensperre: (<><g {...mv("bob", 32, 28)}><path d="M32 41 V55" {...ln} strokeDasharray="2 3" /><path d="M32 8 V14 M32 46 V44 M14 28 H18 M46 28 H50 M19 15 L23 19 M45 15 L41 19 M19 41 L23 37 M45 41 L41 37" {...ln} /><circle cx="32" cy="28" r="13" {...h} /></g>{WATER}</>),

  // ---------------------------------------------------------------- Missionen und Zeichen
  ueberfall: (<><circle cx="40" cy="24" r="16" {...p} /><circle cx="40" cy="24" r="8" fill="none" {...K} strokeWidth={1.6} /><path d="M6 58 L36 28" {...ln} strokeWidth={3.4} /><path d="M41 23 L27 27 L37 37 Z" {...red} /></>),
  aufklaerung: (<><path d="M4 32 Q32 8 60 32 Q32 56 4 32 Z" {...p} /><circle cx="32" cy="32" r="11" {...h} /><circle cx="32" cy="32" r="4.5" fill={INK} /></>),
  // Spionage: Lupe über einem Dokument mit Siegel.
  spionage: (<><path d="M8 8 H38 L44 14 V56 H8 Z" {...p} /><path d="M14 18 H34 M14 26 H30 M14 34 H26" {...ln} strokeWidth={1.6} /><circle cx="16" cy="47" r="5" {...red} /><circle cx="42" cy="36" r="11" {...p} /><circle cx="42" cy="36" r="6" fill="none" stroke={SEE} strokeWidth={1.6} /><path d="M50 44 L60 56" {...ln} strokeWidth={4} /></>),
  // Sabotage: Zahnrad mit eingeklemmtem Schraubenschlüssel und Funke.
  sabotage: (<><path d="M28 7 H36 L37 14 L43 16 L48 11 L54 17 L49 22 L51 28 L58 29 V37 L51 38 L49 44 L54 49 L48 55 L43 50 L37 52 L36 59 H28 L27 52 L21 50 L16 55 L10 49 L15 44 L13 38 L6 37 V29 L13 28 L15 22 L10 17 L16 11 L21 16 L27 14 Z" {...h} /><circle cx="32" cy="33" r="9" {...p} /><path d="M18 52 L44 20" {...ln} strokeWidth={5} /><path d="M44 20 L49 15 M44 20 L50 23" {...ln} strokeWidth={2.4} /><path d="M50 6 L53 12 L58 9 L55 15 L61 17" {...red} fill="none" stroke={SIEGEL} strokeWidth={2} /></>),
  transport: (<><path d="M14 14 H44 V38 H14 Z" {...h} /><path d="M14 14 L18 8 H48 L44 14 M44 38 L48 32 V8" {...p} strokeWidth={2} /><path d="M4 50 H52" {...ln} strokeWidth={3} /><path d="M50 43 L60 50 L50 57 Z" fill={INK} /></>),
  // See: Minen, Blockade und Konvois – Kupferstich-Zeichen.
  mine: (<><path d="M32 44 V58" {...ln} strokeWidth={1.8} strokeDasharray="2 2.5" /><path d="M32 9 V15 M32 41 V45 M13 27 H19 M45 27 H51 M18 13 L22 17 M46 13 L42 17 M18 41 L22 37 M46 41 L42 37" {...ln} strokeWidth={2.6} /><circle cx="32" cy="27" r="13" {...h} /><path d="M25 22 Q28 18 33 18" fill="none" stroke={PAPER} strokeWidth={2} strokeLinecap="round" />{WATER}</>),
  minen: (<><path d="M32 4 V16 M26 11 L32 17 L38 11" {...ln} strokeWidth={2.6} /><path d="M32 30 V22 M18 36 H22 M42 36 H46 M22 26 L25 29 M42 26 L39 29" {...ln} strokeWidth={2.4} /><circle cx="32" cy="36" r="10" {...h} /><path d="M32 46 V56" {...ln} strokeWidth={1.6} strokeDasharray="2 2.5" />{WATER}</>),
  raeumen: (<><circle cx="24" cy="30" r="10" {...h} /><path d="M24 15 V20 M10 30 H14 M34 30 H38 M14 20 L17 23" {...ln} strokeWidth={2.2} /><path d="M6 50 L58 12" {...ln} strokeWidth={2.2} /><path d="M50 10 L60 8 L58 18 Z" {...red} /><path d="M24 40 V50" {...ln} strokeWidth={1.6} strokeDasharray="2 2.5" /></>),
  blockade: (<><path d="M2 46 H20 L17 52 H5 Z M44 46 H62 L59 52 H47 Z" {...h} strokeWidth={1.8} /><path d="M9 46 V38 H15 V46 M51 46 V38 H57 V46" {...p} strokeWidth={1.6} />{[16, 24, 32, 40, 48].map((x, i) => <ellipse key={x} cx={x} cy={30 + (i % 2) * 0} rx={i % 2 ? 4.2 : 2.6} ry={i % 2 ? 2.6 : 4.2} fill="none" stroke={SIEGEL} strokeWidth={2.2} />)}<path d="M8 30 H12 M52 30 H56" {...ln} strokeWidth={2.2} /><path d="M32 6 V20 M26 12 H38" {...ln} strokeWidth={2.2} />{WATER}</>),
  blockadekampf: (<><path d="M4 46 H28 L24 53 H8 Z" {...h} strokeWidth={1.8} /><path d="M12 46 V38 H20 V46" {...p} strokeWidth={1.6} />{[34, 42, 50].map((x, i) => <ellipse key={x} cx={x} cy={30} rx={i % 2 ? 4 : 2.6} ry={i % 2 ? 2.6 : 4} fill="none" stroke={SIEGEL} strokeWidth={2.2} />)}<path d="M54 14 L40 40 M44 16 L58 22" {...ln} strokeWidth={2.6} /><path d="M38 6 L42 12 L47 8" fill="none" stroke={SIEGEL} strokeWidth={2} />{WATER}</>),
  konvoi: (<>{[[4, 30], [22, 40], [40, 30]].map(([x, y]) => <g key={x}><path d={`M${x} ${y} H${x + 20} L${x + 17} ${y + 6} H${x + 3} Z`} {...h} strokeWidth={1.8} /><path d={`M${x + 4} ${y} V${y - 6} H${x + 10} V${y} M${x + 12} ${y} V${y - 4} H${x + 16} V${y}`} {...p} strokeWidth={1.4} /></g>)}{WATER}</>),
  abfangen: (<><path d="M6 44 H34 L30 51 H10 Z" {...h} strokeWidth={1.8} /><path d="M12 44 V37 H20 V44 M22 44 V39 H28 V44" {...p} strokeWidth={1.4} /><circle cx="44" cy="22" r="13" {...p} /><circle cx="44" cy="22" r="6" fill="none" {...K} strokeWidth={1.6} /><path d="M44 5 V39 M27 22 H61" {...ln} strokeWidth={1.4} /><path d="M38 30 L30 40" stroke={SIEGEL} strokeWidth={3} strokeLinecap="round" />{WATER}</>),
  geleit: (<><path d="M4 44 H30 L26 51 H8 Z" {...h} strokeWidth={1.8} /><path d="M10 44 V37 H18 V44 M20 44 V39 H26 V44" {...p} strokeWidth={1.4} /><path d="M46 8 L60 13 V24 C60 33 54 39 46 42 C38 39 32 33 32 24 V13 Z" {...p} /><path d="M39 24 L44 29 L53 18" fill="none" stroke={MOOS} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />{WATER}</>),
  kartell: (<><path d="M32 4 L60 32 L32 60 L4 32 Z" fill={SIEGEL} stroke={INK} strokeWidth={2} /><path d="M32 12 L52 32 L32 52 L12 32 Z" fill="none" stroke={PAPER} strokeWidth={1.4} /><path d="M23 23 L41 41 M41 23 L23 41" stroke={PAPER} strokeWidth={3.4} strokeLinecap="round" /></>),
  schild: (<><path d="M32 5 L54 13 V30 C54 45 44 54 32 59 C20 54 10 45 10 30 V13 Z" {...p} /><path d="M32 5 L54 13 V30 C54 45 44 54 32 59 Z" fill="url(#tf-h)" stroke="none" /><path d="M32 5 L54 13 V30 C54 45 44 54 32 59 C20 54 10 45 10 30 V13 Z" {...ln} /><path d="M21 32 L29 40 L44 23" fill="none" stroke={MOOS} strokeWidth={4} strokeLinecap="round" strokeLinejoin="round" /></>),
  uhr: (<><circle cx="32" cy="32" r="24" {...p} /><path d="M32 12 V15 M32 49 V52 M12 32 H15 M49 32 H52" {...ln} strokeWidth={1.8} /><path d="M32 32 L43 38" {...ln} strokeWidth={3} /><g className="tf-mv tf-clock"><path d="M32 18 V32" {...ln} strokeWidth={3} /></g><circle cx="32" cy="32" r="2" fill={INK} /></>),
  // Abzeichen aus dem Auftragsbuch: Medaille mit Anker an zwei Bändern.
  hafenmeister: (<g className="tf-mv tf-medal"><path d="M20 4 L30 26 L24 30 L12 8 Z M44 4 L34 26 L40 30 L52 8 Z" {...hd} strokeWidth={1.8} /><circle cx="32" cy="41" r="18" {...h} /><circle cx="32" cy="41" r="12.5" {...p} strokeWidth={1.6} /><path d="M32 33 V50 M27 37 H37 M25 44 Q26 50 32 50 Q38 50 39 44" fill="none" stroke={MESSING} strokeWidth={2.4} strokeLinecap="round" /><circle cx="32" cy="31.5" r="1.8" fill={MESSING} /></g>),
  anker: (<g {...mv("tilt", 32, 6)}><circle cx="32" cy="11" r="5" {...p} /><path d="M32 16 V55 M21 25 H43 M11 38 Q15 55 32 55 Q49 55 53 38" {...ln} strokeWidth={3.6} /><path d="M7 41 L11 35 L15 41 M49 41 L53 35 L57 41" {...ln} strokeWidth={2.6} /></g>),
  // Admirale: Schirmmütze mit weißem Bezug, dunklem Band, Kokarde mit Anker und Eichenlaub auf dem Schirm.
  admiral: (<><path d="M6 31 Q8 13 32 12 Q58 13 59 27 L54 34 H11 Z" {...p} /><path d="M17 20 Q32 15 50 19" {...ln} strokeWidth={1.4} /><path d="M11 34 H54 V42 H11 Z" {...hd} /><path d="M8 42 H56 Q54 51 32 53 Q12 52 8 42 Z" {...h} /><circle cx="32" cy="27" r="6" fill={PAPER} stroke={MESSING} strokeWidth={1.8} /><path d="M32 23 V31 M29 25.5 H35 M28.5 29 Q32 32.5 35.5 29" fill="none" stroke={INK} strokeWidth={1.4} strokeLinecap="round" /><path d="M16 46 q4 -3 8 0 q4 -3 8 0 q4 -3 8 0 q4 -3 8 0" fill="none" stroke={MESSING} strokeWidth={1.8} strokeLinecap="round" /></>),

  // Allianz-Ops – Sammelangriff: drei Kurslinien laufen auf einer Zielscheibe zusammen (Siegel im Zentrum).
  sammelangriff: (<><circle cx="42" cy="22" r="16" {...p} /><circle cx="42" cy="22" r="9" fill="url(#tf-h)" {...K} strokeWidth={1.6} /><circle cx="42" cy="22" r="4" {...red} /><path d="M4 60 L31 33 M4 30 L28 24 M28 62 L37 36" {...ln} strokeWidth={3} /><path d="M33 31 L25 33 L31 39 Z M30 23 L23 19 L23 28 Z M38 34 L31 38 L38 42 Z" fill={INK} /></>),
  // Allianz-Ops – Stationierung: Schild mit Anker, dahinter ein Wimpel der Verbündeten.
  stationierung: (<><path d="M46 4 V30" {...ln} strokeWidth={2} /><path d="M46 5 L60 9 L46 13 Z" {...red} /><path d="M28 10 L48 17 V33 C48 46 39 54 28 59 C17 54 8 46 8 33 V17 Z" {...p} /><path d="M28 10 L48 17 V33 C48 46 39 54 28 59 Z" fill="url(#tf-h)" stroke="none" /><path d="M28 10 L48 17 V33 C48 46 39 54 28 59 C17 54 8 46 8 33 V17 Z" {...ln} /><circle cx="28" cy="22" r="3.2" fill={PAPER} stroke={INK} strokeWidth={2} /><path d="M28 25 V49 M21 31 H35 M17 39 Q19 49 28 49 Q37 49 39 39" fill="none" stroke={INK} strokeWidth={3} strokeLinecap="round" /></>),

  // ---------------------------------------------------------------- Wetter (v1.6)
  wind: (<path d="M6 22 H40 Q50 22 50 14 Q50 7 43 8 M6 33 H52 Q60 33 60 41 Q60 48 53 47 M6 44 H30 Q37 44 37 50 Q37 56 31 55" {...ln} strokeWidth={3} />),
  sonne: (<><circle cx="32" cy="32" r="12" {...h} /><path d="M32 6 V13 M32 51 V58 M6 32 H13 M51 32 H58 M14 14 L19 19 M45 45 L50 50 M50 14 L45 19 M19 45 L14 50" {...ln} strokeWidth={2.6} /></>),
  wolke: (<path d="M15 47 Q4 47 6 38 Q8 30 17 32 Q19 19 32 20 Q45 21 46 31 Q58 30 59 39 Q59 47 49 47 Z" {...h} />),
  nebel: (<path d="M6 20 H40 M46 20 H58 M6 30 H22 M28 30 H58 M6 40 H48 M54 40 H58 M12 50 H34 M40 50 H52" {...ln} strokeWidth={2.8} strokeDasharray="0" />),
  // Sturm: Signalmast mit zwei Sturmwimpeln über bewegter See (Sturmwarnung), statt Blitz.
  sturm: (<><path d="M22 6 V54" {...ln} strokeWidth={2.8} /><path d="M23 8 L52 15 L23 22 Z M23 26 L52 33 L23 40 Z" {...red} /><path d="M4 50 q7 -6 14 0 t14 0 t14 0 t14 0 M4 59 q7 -6 14 0 t14 0 t14 0 t14 0" fill="none" stroke={SEE} strokeWidth={2.2} strokeLinecap="round" /></>),
  // Klare Nacht: Mondsichel mit Schraffur und zwei Sternen.
  mond: (<><path d="M38 8 A24 24 0 1 0 56 44 A19 19 0 1 1 38 8 Z" {...h} /><path d="M50 10 L52 15 L57 16 L52 18 L50 23 L48 18 L43 16 L48 15 Z M12 14 L13 17 L16 18 L13 19 L12 22 L11 19 L8 18 L11 17 Z" fill={INK} /></>),

  // ---------------------------------------------------------------- Navigation (Linie in Textfarbe)
  "nav-basis": nav("M32 17 V56 M22 26 H42 M10 38 Q14 56 32 56 Q50 56 54 38", <circle cx="32" cy="12" r="5" fill="none" stroke="currentColor" strokeWidth={3.4} />),
  "nav-karte": nav("M6 14 L22 8 L42 14 L58 8 V50 L42 56 L22 50 L6 56 Z M22 8 V50 M42 14 V56"),
  "nav-truppen": nav("M6 44 H58 L52 52 H12 Z M18 44 V36 H40 V44 M24 36 V29 H34 V36 M30 29 V12 M26 16 H34"),
  "nav-bericht": nav("M14 6 H42 L52 16 V58 H14 Z M42 6 V16 H52 M22 28 H44 M22 37 H44 M22 46 H36"),
  "nav-boerse": nav("M6 56 H58 M10 46 L24 30 L34 38 L54 14 M44 14 H54 V24"),
  // Kartenleiste (gleiche Linie wie die Navigation): Zoom, Mein Hafen (Anker im Peilkreis), Sichtungen (Fernglas), Ebenen.
  "karte-plus": nav("M32 12 V52 M12 32 H52"),
  "karte-minus": nav("M12 32 H52"),
  "karte-hafen": nav("M32 4 V13 M32 51 V60 M4 32 H13 M51 32 H60 M32 29 V45 M26 33 H38 M23 38 Q25 45 32 45 Q39 45 41 38",
    <><circle cx="32" cy="32" r="19" fill="none" stroke="currentColor" strokeWidth={3.4} /><circle cx="32" cy="25" r="3.6" fill="none" stroke="currentColor" strokeWidth={3} /></>),
  "karte-fernglas": nav("M8 42 L15 14 H26 L28 34 M56 42 L49 14 H38 L36 34 M28 28 H36 M18 14 V9 H24 V14 M40 14 V9 H46 V14",
    <><circle cx="17" cy="44" r="11" fill="none" stroke="currentColor" strokeWidth={3.4} /><circle cx="47" cy="44" r="11" fill="none" stroke="currentColor" strokeWidth={3.4} /></>),
  "karte-ebenen": nav("M32 8 L58 21 L32 34 L6 21 Z M6 32 L32 45 L58 32 M6 43 L32 56 L58 43"),
  // ---------------------------------------------------------------- Felder: Rohstofffelder und „Besetzen“
  oelfeld: (<><path d="M16 54 L20 34 M48 54 L44 34 M27 54 L28 34 M37 54 L36 34 M18 46 H46" {...ln} strokeWidth={2} /><rect x="12" y="28" width="40" height="7" {...h} /><path d="M24 28 L32 6 L40 28 M27 20 H37 M29.5 13 H34.5" {...ln} strokeWidth={2} /><path d="M44 28 V20 H50 V28" {...p} strokeWidth={1.8} />{WATER}</>),
  erzbucht: (<><path d="M4 50 C10 30 20 22 32 22 C44 22 54 30 60 50" {...ln} /><path d="M12 50 L18 40 L26 44 L22 50 Z M36 50 L40 38 L50 42 L48 50 Z" {...h} /><path d="M26 34 L30 30 L35 33 L32 38 Z" fill={SIEGEL} stroke={INK} strokeWidth={1.6} /><path d="M30 6 L40 16 M28 12 Q34 4 42 10" {...ln} strokeWidth={2.2} />{WATER}</>),
  fischgrund: (<><path d="M10 30 Q24 16 40 30 Q24 44 10 30 Z M40 30 L52 22 V38 Z" {...h} /><circle cx="18" cy="28" r="1.8" fill={INK} /><path d="M4 12 L60 12 M8 6 V18 M20 6 V18 M32 6 V18 M44 6 V18 M56 6 V18" {...ln} strokeWidth={1.2} />{WATER}</>),
  elektronikwrack: (<><path d="M6 44 L48 34 L58 46 L12 54 Z" {...h} /><path d="M22 41 V30 H30 V39" {...p} strokeWidth={2} /><path d="M40 6 L32 18 H40 L34 30" fill="none" stroke={SIEGEL} strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round" />{WATER}</>),
  besetzen: (<><path d="M30 6 V44" {...ln} /><path d="M31 7 L54 13 L31 20 Z" {...red} /><path d="M16 44 H44 L40 52 H20 Z" {...h} /><circle cx="30" cy="40" r="3" {...p} strokeWidth={1.8} />{WATER}</>),
  // ---------------------------------------------------------------- Lagebild Stufe 2: Patrouille, Kampagne, Radarposten
  // Patrouille: Kreisroute aus Strichen mit zwei Wegpunkten, kleines Schiff darauf.
  patrouille: (<><path d="M12 30 A20 14 0 1 0 52 30 A20 14 0 1 0 12 30" fill="none" stroke={INK} strokeWidth={2} strokeDasharray="5 4" /><circle cx="12" cy="30" r="4" {...red} /><circle cx="52" cy="30" r="4" {...red} /><path d="M24 44 H40 L37 49 H27 Z" {...h} strokeWidth={1.8} /><path d="M30 44 V39 H35 V44" {...p} strokeWidth={1.4} />{WATER}</>),
  // Kampagne: Auge mit drei nummerierten Zielpunkten auf einer Linie.
  kampagne: (<><path d="M8 26 Q32 6 56 26 Q32 46 8 26 Z" {...p} /><circle cx="32" cy="26" r="7" {...h} /><path d="M8 52 L24 46 L40 52 L56 46" {...ln} strokeWidth={1.8} />{[8, 24, 40, 56].map((x, i) => <circle key={x} cx={x} cy={i % 2 ? 46 : 52} r="3.2" {...red} />)}</>),
  // Radarposten: Mast mit Schirm auf einer Küste, Funkbögen.
  radarposten: (<><path d="M4 52 L22 44 H60 V56 H4 Z" {...h} /><path d="M32 44 V22" {...ln} /><path d="M20 22 Q32 34 44 22 Z" {...p} /><path d="M46 12 Q52 18 46 24 M50 8 Q60 18 50 28" {...ln} strokeWidth={1.8} stroke={SIEGEL} /></>),
  posten: (<><path d="M4 52 L22 44 H60 V56 H4 Z" {...h} /><path d="M32 44 V22" {...ln} /><path d="M20 22 Q32 34 44 22 Z" {...p} /></>),
  postenangriff: (<><path d="M4 52 L22 44 H60 V56 H4 Z" {...h} /><path d="M32 44 V22" {...ln} /><path d="M20 22 Q32 34 44 22 Z" {...p} /><path d="M44 6 L58 20 M58 6 L44 20" {...ln} stroke={SIEGEL} strokeWidth={3} /></>),
  // Lagebild Stufe 3 (v1.23): Startrampe, Störsender, Satellit
  startrampe: (<><path d="M24 50 V22 L29 12 L34 22 V50 Z" {...p} /><path d="M24 40 L18 50 H24 M34 40 L40 50 H34" {...h} strokeWidth={1.8} /><path d="M44 56 V14 M44 18 L34 24 M44 30 L34 32 M40 14 H50" {...ln} strokeWidth={1.8} /><circle cx="50" cy="14" r="2.2" {...red} /><path d="M12 56 V48 H52 V56" {...hd} strokeWidth={1.6} />{GROUND}</>),
  stoersender: (<><path d="M14 56 V38 H34 V56 Z" {...h} /><path d="M24 38 V14" {...ln} /><path d="M18 20 H30 M20 26 H28" {...ln} strokeWidth={1.6} /><path d="M38 16 l4 4 l-4 4 l4 4 l-4 4 M46 12 l5 6 l-5 6 l5 6 l-5 6" fill="none" stroke={SIEGEL} strokeWidth={1.8} strokeLinejoin="round" />{GROUND}</>),
  satellit: (<><path d="M26 26 L38 26 L38 38 L26 38 Z" {...p} /><path d="M4 22 H22 V42 H4 Z M42 22 H60 V42 H42 Z" {...h} strokeWidth={1.8} /><path d="M22 32 H26 M38 32 H42 M10 22 V42 M16 22 V42 M48 22 V42 M54 22 V42" {...ln} strokeWidth={1.2} /><path d="M32 38 V46 M26 50 Q32 44 38 50" {...ln} strokeWidth={1.8} /><circle cx="32" cy="32" r="2.4" {...red} /></>),
  sichtung: (<><circle cx="26" cy="28" r="14" {...p} /><path d="M36 38 L54 56" {...ln} strokeWidth={4} /><path d="M20 28 Q26 20 32 28 Q26 36 20 28 Z" {...h} strokeWidth={1.6} /></>),
  // ---------------------------------------------------------------- Mehrere Häfen: Kolonieschiff, Gründung, Verlegung
  // Kolonieschiff: bauchiger Frachter mit Kisten und zwei Hausgiebeln an Deck (Siedler), Wimpel am Mast.
  kolonieschiff: (<><g {...mv("rock", 32, 46, -5)}><path d="M3 38 H61 L56 50 H9 Z" {...h} /><path d="M10 38 V30 H20 V38 M22 38 V32 H30 V38" {...p} strokeWidth={1.8} /><path d="M34 38 V29 L40 24 L46 29 V38 Z M46 38 V31 L51 27 L56 31 V38 Z" {...p} strokeWidth={1.8} /><path d="M40 38 V33 H43 V38" {...ln} strokeWidth={1.4} /><path d="M27 32 V10" {...ln} strokeWidth={1.8} /><path d="M27 11 L39 14 L27 17 Z" {...mv("flag", 27, 14)} {...red} /></g>{WATER}</>),
  // Gründung: Flagge mit Anker auf einer Küstenlinie, darunter ein neuer Kai.
  gruendung: (<><path d="M4 50 C14 44 22 46 30 40 C38 34 48 36 60 30" {...ln} strokeWidth={1.8} /><path d="M24 44 V8" {...ln} /><path d="M25 9 L50 15 L25 22 Z" {...red} /><path d="M10 52 H40 L37 58 H13 Z" {...h} strokeWidth={1.8} /><circle cx="44" cy="44" r="2.6" {...p} strokeWidth={1.6} /><path d="M44 47 V58 M40 51 H48 M38 54 Q40 58 44 58 Q48 58 50 54" {...ln} strokeWidth={1.8} /></>),
  // Verlegung: zwei Kais, dazwischen ein gestrichelter Kurs mit Pfeil (dauerhaft in den anderen Hafen).
  verlegung: (<><path d="M3 48 H19 V56 H3 Z M45 48 H61 V56 H45 Z" {...h} strokeWidth={1.8} /><path d="M7 48 V40 H15 V48 M49 48 V40 H57 V48" {...p} strokeWidth={1.6} /><path d="M11 36 Q32 6 52 32" fill="none" stroke={INK} strokeWidth={2.2} strokeDasharray="3 3.5" strokeLinecap="round" /><path d="M46 30 L54 35 L55 26 Z" fill={SIEGEL} stroke={INK} strokeWidth={1.4} /><path d="M24 26 H34 L32 30 H26 Z" {...p} strokeWidth={1.4} /></>),
  // Heimathafen: Anker im Ring mit kleiner Krone (Siegel).
  heimathafen: (<><circle cx="32" cy="34" r="24" {...p} /><circle cx="32" cy="22" r="3.6" fill={PAPER} stroke={INK} strokeWidth={2} /><path d="M32 26 V50 M24 32 H40 M18 40 Q20 50 32 50 Q44 50 46 40" fill="none" stroke={INK} strokeWidth={3} strokeLinecap="round" /><path d="M22 10 L26 4 L32 9 L38 4 L42 10 Z" {...red} /></>),
};
