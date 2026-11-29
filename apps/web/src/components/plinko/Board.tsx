'use client';

import { forwardRef, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Crown } from 'lucide-react';
import { formatPlinko, plinkoTable, type PlinkoRisk } from '@martinbet/shared';
import { play } from '@/lib/sound';

/** Time from the release to the first peg, and from one row to the next (ms). */
const SPAWN_MS = 260;
const ROW_MS = 135;
const PEG_GLOW_MS = 320;
const MAX_HEIGHT = 620;

interface Ball {
  id: number;
  start: number;
  path: number[] | null;
  /** Last segment whose start was handled (peg flash + sound). */
  seg: number;
  onLand?: () => void;
}

export interface BoardHandle {
  /** Releases a ball right away; the path follows when the server answers. */
  spawn(): number;
  resolve(id: number, path: number[], onLand: () => void): void;
  cancel(id: number): void;
}

interface Geometry {
  w: number;
  h: number;
  s: number;
  v: number;
  top: number;
  pegR: number;
  ballR: number;
}

function geometry(width: number, rows: number): Geometry {
  const w = Math.max(240, width);
  const s = Math.min(w / (rows + 2), MAX_HEIGHT / (rows + 1.6), 64);
  const v = s * 0.92;
  const top = s * 1.4;
  const h = top + (rows - 1) * v + s * 0.75;
  return { w, h, s, v, top, pegR: Math.max(2, s * 0.1), ballR: Math.max(4, s * 0.26) };
}

// --- slot colours -----------------------------------------------------------

type RGB = [number, number, number];
const hex = (h: string): RGB => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as RGB;
const mix = (a: RGB, b: RGB, t: number): RGB => a.map((x, i) => Math.round(x + (b[i]! - x) * t)) as RGB;
const rgb = (c: RGB) => `rgb(${c.join(' ')})`;
const ramp = (stops: string[], t: number) => {
  const p = Math.min(0.9999, Math.max(0, t)) * (stops.length - 1);
  const i = Math.floor(p);
  return mix(hex(stops[i]!), hex(stops[i + 1]!), p - i);
};

/** t: 0 in the middle, 1 at the edge. */
export function slotStyle(risk: PlinkoRisk, t: number): React.CSSProperties {
  if (risk === 'martin') {
    const c = ramp(['#2a2c32', '#3a3226', '#8a6519', '#d9a22a', '#ffd864'], t ** 1.15);
    const dark = t < 0.55;
    return {
      background: `linear-gradient(180deg, ${rgb(mix(c, [255, 255, 255], 0.12))}, ${rgb(c)})`,
      color: dark ? '#d9b25a' : '#231703',
      boxShadow: `inset 0 -3px 0 rgb(0 0 0 / 0.3)${t > 0.95 ? ', 0 0 18px -2px rgb(255 205 80 / 0.75)' : ''}`,
    };
  }
  const c = ramp(['#ffe14d', '#ffc23d', '#ff9433', '#f4542f', '#e0303a'], t);
  return {
    background: `linear-gradient(180deg, ${rgb(mix(c, [255, 255, 255], 0.14))}, ${rgb(c)})`,
    color: '#2a1004',
    boxShadow: 'inset 0 -3px 0 rgb(0 0 0 / 0.28)',
  };
}

/** Narrow slots drop the "×" and shorten thousands ("5,5k"). */
function slotLabel(m: number, s: number) {
  const label = m >= 1000 && s < 48 ? `${Math.floor(m / 100) / 10}k`.replace('.', ',') + '×' : formatPlinko(m);
  return s < 40 ? label.replace('×', '') : label;
}

// --- board ------------------------------------------------------------------

export const Board = forwardRef<BoardHandle, { risk: PlinkoRisk; rows: number }>(function Board({ risk, rows }, ref) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const slotRefs = useRef<(HTMLDivElement | null)[]>([]);
  const [width, setWidth] = useState(0);
  const g = geometry(width, rows);

  const balls = useRef<Ball[]>([]);
  const glow = useRef(new Map<string, number>());
  const raf = useRef(0);
  const nextId = useRef(1);
  const lastPeg = useRef(0);
  const state = useRef({ g, rows, risk });
  state.current = { g, rows, risk };

  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setWidth(Math.round(e!.contentRect.width)));
    ro.observe(el);
    setWidth(Math.round(el.getBoundingClientRect().width));
    return () => ro.disconnect();
  }, []);

  const contact = (r: number, k: number) => {
    const { g, rows } = state.current;
    if (r >= rows) return { x: g.w / 2 + (k - rows / 2) * g.s, y: g.h + g.ballR };
    return { x: g.w / 2 + (k - r / 2) * g.s, y: g.top + r * g.v - g.pegR - g.ballR * 0.9 };
  };

  function bounceSlot(slot: number) {
    const el = slotRefs.current[slot];
    el?.animate(
      [
        { transform: 'translateY(0)', filter: 'brightness(1)' },
        { transform: 'translateY(32%)', filter: 'brightness(1.45)', offset: 0.35 },
        { transform: 'translateY(0)', filter: 'brightness(1)' },
      ],
      { duration: 300, easing: 'cubic-bezier(.3,.7,.4,1)' },
    );
  }

  function draw(now: number) {
    const canvas = canvasRef.current;
    if (!canvas) return false;
    const { g, rows, risk } = state.current;
    const dpr = window.devicePixelRatio || 1;
    if (canvas.width !== Math.round(g.w * dpr) || canvas.height !== Math.round(g.h * dpr)) {
      canvas.width = Math.round(g.w * dpr);
      canvas.height = Math.round(g.h * dpr);
    }
    const ctx = canvas.getContext('2d')!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, g.w, g.h);

    // Pegs
    let glowing = false;
    const pegColor = risk === 'martin' ? '#f4e2b0' : '#eef0f4';
    for (let r = 0; r < rows; r++) {
      const y = g.top + r * g.v;
      for (let j = 0; j < r + 3; j++) {
        const x = g.w / 2 + (j - (r + 2) / 2) * g.s;
        const t0 = glow.current.get(`${r}:${j}`);
        if (t0 !== undefined) {
          const a = 1 - (now - t0) / PEG_GLOW_MS;
          if (a <= 0) glow.current.delete(`${r}:${j}`);
          else {
            glowing = true;
            ctx.beginPath();
            ctx.arc(x, y, g.pegR * (1.6 + (1 - a) * 1.8), 0, Math.PI * 2);
            ctx.fillStyle = `rgb(255 205 90 / ${0.45 * a})`;
            ctx.fill();
          }
        }
        ctx.beginPath();
        ctx.arc(x, y, g.pegR, 0, Math.PI * 2);
        ctx.fillStyle = t0 !== undefined ? '#ffe7a3' : pegColor;
        ctx.fill();
      }
    }

    // Balls
    const landed: Ball[] = [];
    for (const b of balls.current) {
      let e = now - b.start;
      let x: number;
      let y: number;
      if (e < SPAWN_MS || !b.path) {
        if (e >= SPAWN_MS) {
          // Still waiting for the server: sit on the first peg.
          b.start = now - SPAWN_MS;
          e = SPAWN_MS;
        }
        const c = contact(0, 0);
        const t = e / SPAWN_MS;
        x = c.x;
        y = c.y - g.v * 0.95 * (1 - t * t);
      } else {
        const seg = Math.floor((e - SPAWN_MS) / ROW_MS);
        if (seg >= rows) {
          landed.push(b);
          continue;
        }
        const k = b.path.slice(0, seg).reduce((a, d) => a + d, 0);
        if (seg > b.seg) {
          b.seg = seg;
          glow.current.set(`${seg}:${k + 1}`, now);
          if (now - lastPeg.current > 28) {
            lastPeg.current = now;
            play('peg', { rate: 0.92 + Math.random() * 0.28 + seg * 0.012 });
          }
        }
        const t = (e - SPAWN_MS - seg * ROW_MS) / ROW_MS;
        const a = contact(seg, k);
        const z = contact(seg + 1, k + b.path[seg]!);
        const hop = g.v * 0.32;
        x = a.x + (z.x - a.x) * t;
        y = a.y - hop * t + (z.y - a.y + hop) * t * t;
      }
      const grad = ctx.createRadialGradient(x - g.ballR * 0.35, y - g.ballR * 0.4, g.ballR * 0.1, x, y, g.ballR);
      grad.addColorStop(0, '#fff4c4');
      grad.addColorStop(0.45, '#f5b82e');
      grad.addColorStop(1, '#a8740c');
      ctx.beginPath();
      ctx.arc(x, y, g.ballR, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.shadowColor = 'rgb(245 184 46 / 0.55)';
      ctx.shadowBlur = g.ballR * 1.2;
      ctx.fill();
      ctx.shadowBlur = 0;
    }
    if (landed.length) {
      balls.current = balls.current.filter((b) => !landed.includes(b));
      for (const b of landed) {
        bounceSlot(b.path!.reduce((a, d) => a + d, 0));
        b.onLand?.();
      }
    }
    return balls.current.length > 0 || glowing;
  }

  function loop() {
    cancelAnimationFrame(raf.current);
    const tick = (now: number) => {
      raf.current = draw(now) ? requestAnimationFrame(tick) : 0;
    };
    raf.current = requestAnimationFrame(tick);
  }

  useImperativeHandle(ref, () => ({
    spawn() {
      const id = nextId.current++;
      balls.current.push({ id, start: performance.now(), path: null, seg: -1 });
      if (!raf.current) loop();
      return id;
    },
    resolve(id, path, onLand) {
      const b = balls.current.find((x) => x.id === id);
      if (!b) return onLand();
      b.path = path;
      b.onLand = onLand;
    },
    cancel(id) {
      balls.current = balls.current.filter((b) => b.id !== id);
    },
  }));

  // Redraw the static board after a resize or a settings change.
  useEffect(() => {
    if (!raf.current) draw(performance.now());
  });
  useEffect(() => () => cancelAnimationFrame(raf.current), []);

  const table = plinkoTable(risk, rows);
  const half = rows / 2;

  return (
    <div ref={wrapRef} className="relative w-full select-none">
      <canvas ref={canvasRef} style={{ width: g.w, height: g.h }} className="block" aria-hidden />
      <div className="flex justify-center" style={{ gap: Math.max(2, g.s * 0.08) }} role="list" aria-label="Násobky přihrádek">
        {table.map((m, i) => {
          const t = Math.abs(i - half) / half;
          const crown = risk === 'martin' && (i === 0 || i === rows);
          const label = slotLabel(m, g.s);
          const font = Math.max(8, Math.min(13, g.s * (g.s < 40 ? 0.32 : 0.27)));
          const crownSize = Math.max(9, Math.min(14, g.s * 0.42));
          return (
            <div
              key={`${risk}-${rows}-${i}`}
              ref={(el) => {
                slotRefs.current[i] = el;
              }}
              role="listitem"
              className="relative grid place-items-center rounded-md font-extrabold tabular-nums leading-none tracking-tight"
              style={{
                width: g.s - Math.max(2, g.s * 0.08),
                height: Math.max(22, g.s * 0.72),
                fontSize: label.length >= 4 && g.s < 40 ? Math.max(7, font * 0.85) : font,
                ...slotStyle(risk, t),
              }}
            >
              {crown && (
                <Crown
                  className="absolute text-gold-hi drop-shadow-[0_0_6px_rgb(245_184_46/0.8)]"
                  style={{ width: crownSize, height: crownSize, top: -crownSize - 1 }}
                  aria-hidden
                />
              )}
              {label}
            </div>
          );
        })}
      </div>
    </div>
  );
});
