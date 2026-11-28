// Karte 2: Höhen-/Tiefenlinien aus einem Rasterfeld (Marching Squares), zu Linienzügen verbunden und vereinfacht.
// Daraus werden die Tiefenlinien (Isobathen) als Vektor gezeichnet statt als gerasterte Pixeltreppe.

export type Poly = { x: number; y: number }[];

/**
 * Linien gleichen Werts `th` im Feld f (Breite w, Höhe h, Zeile für Zeile). Ergebnis in Rasterkoordinaten
 * (Pixelmitte = ganzzahlig). Kanten werden über ihre Kennung verbunden.
 */
export function contourLines(f: Float32Array, w: number, h: number, th: number): Poly[] {
  // Kanten-ID: waagerechte Kante (x,y)-(x+1,y) = 2*(y*w+x), senkrechte (x,y)-(x,y+1) = 2*(y*w+x)+1
  const pt = (id: number) => {
    const i = id >> 1, x = i % w, y = (i / w) | 0;
    if ((id & 1) === 0) { const a = f[i], b = f[i + 1]; return { x: x + (th - a) / (b - a), y }; }
    const a = f[i], b = f[i + w];
    return { x, y: y + (th - a) / (b - a) };
  };
  const next = new Map<number, number[]>();
  const link = (a: number, b: number) => {
    (next.get(a) ?? next.set(a, []).get(a)!).push(b);
    (next.get(b) ?? next.set(b, []).get(b)!).push(a);
  };
  for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) {
    const i = y * w + x;
    const c = (f[i] > th ? 8 : 0) | (f[i + 1] > th ? 4 : 0) | (f[i + w + 1] > th ? 2 : 0) | (f[i + w] > th ? 1 : 0);
    if (c === 0 || c === 15) continue;
    const top = 2 * i, left = 2 * i + 1, right = 2 * (i + 1) + 1, bottom = 2 * (i + w);
    switch (c) {
      case 1: case 14: link(left, bottom); break;
      case 2: case 13: link(bottom, right); break;
      case 3: case 12: link(left, right); break;
      case 4: case 11: link(top, right); break;
      case 6: case 9: link(top, bottom); break;
      case 7: case 8: link(left, top); break;
      case 5: link(left, top); link(bottom, right); break;
      case 10: link(top, right); link(left, bottom); break;
    }
  }
  const used = new Set<string>();
  const out: Poly[] = [];
  const walk = (start: number) => {
    const ids = [start];
    let prev = -1, cur = start;
    for (;;) {
      const n = (next.get(cur) ?? []).find((x) => x !== prev && !used.has(edge(cur, x)));
      if (n === undefined) break;
      used.add(edge(cur, n));
      ids.push(n);
      prev = cur;
      cur = n;
      if (n === start) break;
    }
    if (ids.length > 2) out.push(ids.map(pt));
  };
  // Erst offene Enden (Rand), dann geschlossene Ringe.
  for (const [id, l] of next) if (l.length === 1 && !used.has(edge(id, l[0]))) walk(id);
  for (const [id, l] of next) for (const n of l) if (!used.has(edge(id, n))) walk(id);
  return out;
}

const edge = (a: number, b: number) => (a < b ? `${a}-${b}` : `${b}-${a}`);

/** Douglas-Peucker: Punkte mit Abweichung unter tol weglassen (geschlossene Züge am fernsten Punkt geteilt). */
export function simplify(p: Poly, tol: number): Poly {
  if (p.length < 3) return p;
  const a = p[0], z = p[p.length - 1];
  if (a.x === z.x && a.y === z.y) {
    let m = 1, md = -1;
    for (let i = 1; i < p.length - 1; i++) { const d = Math.hypot(p[i].x - a.x, p[i].y - a.y); if (d > md) { md = d; m = i; } }
    if (md <= 0) return p;
    return [...simplify(p.slice(0, m + 1), tol), ...simplify(p.slice(m), tol).slice(1)];
  }
  const keep = new Uint8Array(p.length);
  keep[0] = keep[p.length - 1] = 1;
  const stack: [number, number][] = [[0, p.length - 1]];
  while (stack.length) {
    const [a, b] = stack.pop()!;
    let md = 0, mi = -1;
    const ax = p[a].x, ay = p[a].y, dx = p[b].x - ax, dy = p[b].y - ay, l = Math.hypot(dx, dy) || 1;
    for (let i = a + 1; i < b; i++) {
      const d = Math.abs((p[i].x - ax) * dy - (p[i].y - ay) * dx) / l;
      if (d > md) { md = d; mi = i; }
    }
    if (md > tol && mi > 0) { keep[mi] = 1; stack.push([a, mi], [mi, b]); }
  }
  return p.filter((_, i) => keep[i]);
}

/** Offener Linienzug, einmal Chaikin-geglättet (Endpunkte bleiben). */
export function smoothOpen(p: Poly): Poly {
  if (p.length < 3) return p;
  const out: Poly = [p[0]];
  for (let i = 0; i < p.length - 1; i++) {
    const a = p[i], b = p[i + 1];
    out.push({ x: a.x * 0.75 + b.x * 0.25, y: a.y * 0.75 + b.y * 0.25 }, { x: a.x * 0.25 + b.x * 0.75, y: a.y * 0.25 + b.y * 0.75 });
  }
  out.push(p[p.length - 1]);
  return out;
}
