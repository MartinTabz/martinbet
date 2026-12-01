/**
 * Where seats sit around the oval table: slot 0 is bottom center, the others follow clockwise
 * (left side, top, right side). Returns percentages of the table box.
 */
export function seatSpot(slot: number, seats: number, radius = 1): { x: number; y: number; angle: number } {
  const angle = Math.PI / 2 + (slot / seats) * Math.PI * 2;
  return { x: 50 + 50 * radius * Math.cos(angle), y: 50 + 50 * radius * Math.sin(angle), angle };
}

export interface Spot {
  /** Position in % of the table box. */
  x: number;
  y: number;
  /** Clockwise tangent of the outline (unit vector, px space). */
  tx: number;
  ty: number;
}

/**
 * Seats on the outer edge of the table's stadium outline (straight sides + half circles, like
 * `rounded-full` on a rectangle), spread evenly along it. Slot 0 is bottom centre, then clockwise
 * (left, top, right). `w`/`h` = table box in px.
 */
export function stadiumSpots(n: number, w: number, h: number): Spot[] {
  if (w <= 0 || h <= 0) return Array.from({ length: n }, (_, i) => ({ ...seatSpot(i, n), tx: 0, ty: 0 }));
  const r = Math.min(w, h) / 2;
  const a = w / 2 - r; // half of the straight part (landscape)
  const b = h / 2 - r; // (portrait)
  const cx = w / 2;
  const cy = h / 2;
  // Outline from bottom centre clockwise: the outward normal turns from down (π/2) all the way round;
  // jumps of the sign() terms are the straight sides.
  const pts: [number, number][] = [[cx, cy + b + r]];
  const steps = 720;
  for (let i = 0; i <= steps; i++) {
    const f = Math.PI / 2 + 1e-6 + (i / steps) * (Math.PI * 2 - 2e-6);
    const c = Math.cos(f);
    const sn = Math.sin(f);
    pts.push([cx + Math.sign(c) * a + r * c, cy + Math.sign(sn) * b + r * sn]);
  }
  pts.push([cx, cy + b + r]);
  const len = [0];
  for (let i = 1; i < pts.length; i++) len.push(len[i - 1]! + Math.hypot(pts[i]![0] - pts[i - 1]![0], pts[i]![1] - pts[i - 1]![1]));
  const total = len.at(-1)!;
  return Array.from({ length: n }, (_, k) => {
    const want = (k / n) * total;
    let i = 1;
    while (i < len.length - 1 && len[i]! < want) i++;
    const [x0, y0] = pts[i - 1]!;
    const [x1, y1] = pts[i]!;
    const seg = len[i]! - len[i - 1]! || 1;
    const t = (want - len[i - 1]!) / seg;
    const d = Math.hypot(x1 - x0, y1 - y0) || 1;
    return { x: ((x0 + (x1 - x0) * t) / w) * 100, y: ((y0 + (y1 - y0) * t) / h) * 100, tx: (x1 - x0) / d, ty: (y1 - y0) / d };
  });
}

/** Point `f` of the way from the table centre to a spot (bets, dealer button), in %. */
export const towards = (p: Spot, f: number) => ({ x: 50 + (p.x - 50) * f, y: 50 + (p.y - 50) * f });

/** Display slot of a seat: my seat is rotated to the bottom. */
export const slotOf = (seat: number, seats: number, mine: number | null) => (mine === null ? seat : (seat - mine + seats) % seats);

const whole = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 });
const two = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Chip amounts: "182" or "182,40" (never "182,4"). */
export const chips = (cents: number) => (cents % 100 === 0 ? whole.format(cents / 100) : two.format(cents / 100));
