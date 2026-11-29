'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Crown } from 'lucide-react';
import { STRIP_ORDER, colorOf } from '@martinbet/shared';
import { serverNow, useGame } from '@/lib/game/store';
import { play } from '@/lib/sound';

const CYCLE = STRIP_ORDER.length;
const REPS = 12;
const REST_REP = 2;
const TARGET_REP = 9;
const GAP = 8;
const TILES = Array.from({ length: CYCLE * REPS }, (_, i) => STRIP_ORDER[i % CYCLE]!);

/** cubic-bezier(x1, y1, x2, y2) easing, solved with Newton's method. */
function bezier(x1: number, y1: number, x2: number, y2: number) {
  const a = (a1: number, a2: number) => 1 - 3 * a2 + 3 * a1;
  const b = (a1: number, a2: number) => 3 * a2 - 6 * a1;
  const c = (a1: number) => 3 * a1;
  const calc = (t: number, a1: number, a2: number) => ((a(a1, a2) * t + b(a1, a2)) * t + c(a1)) * t;
  const slope = (t: number, a1: number, a2: number) => 3 * a(a1, a2) * t * t + 2 * b(a1, a2) * t + c(a1);
  return (x: number) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let t = x;
    for (let i = 0; i < 8; i++) {
      const s = slope(t, x1, x2);
      if (s === 0) break;
      t -= (calc(t, x1, x2) - x) / s;
    }
    return calc(t, y1, y2);
  };
}
const ease = bezier(0.08, 0.6, 0.12, 1);

const indexOf = (n: number) => STRIP_ORDER.indexOf(n as (typeof STRIP_ORDER)[number]);

export function Strip() {
  const box = useRef<HTMLDivElement>(null);
  const strip = useRef<HTMLDivElement>(null);
  const [tile, setTile] = useState(88);
  const [width, setWidth] = useState(0);
  const cursor = useRef<number | null>(null);
  const [winTile, setWinTile] = useState<number | null>(null);

  const roll = useGame((s) => s.round?.roll ?? null);
  const phase = useGame((s) => s.round?.phase);
  const lastNumber = useGame((s) => s.history.at(-1)?.number ?? 0);

  const step = tile + GAP;
  /** Cursor is measured in tiles (steps), so it survives resizes. */
  const rolled = useRef(false);

  const apply = (u: number) => {
    cursor.current = u;
    if (strip.current) strip.current.style.transform = `translate3d(${width / 2 - u * step}px,0,0)`;
  };
  const normalized = (u: number) => (((u % CYCLE) + CYCLE) % CYCLE) + REST_REP * CYCLE;

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => {
      const w = e!.contentRect.width;
      setWidth(w);
      setTile(w < 520 ? 64 : 88);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Resting position (no active roll).
  useLayoutEffect(() => {
    if (!width || roll) return;
    if (!rolled.current || cursor.current === null) {
      apply(REST_REP * CYCLE + indexOf(lastNumber) + tile / 2 / step);
    } else {
      apply(normalized(cursor.current));
    }
    setWinTile(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [width, tile, roll, lastNumber]);

  // Spin animation, driven by server time so everyone sees the same thing.
  useEffect(() => {
    if (!width || !roll) return;
    rolled.current = true;
    const from = normalized(cursor.current ?? REST_REP * CYCLE);
    const targetIndex = TARGET_REP * CYCLE + indexOf(roll.number);
    const to = targetIndex + (roll.offset * tile) / step;
    let raf = 0;
    let lastTile = Math.floor(from);
    let lastTick = 0;
    const frame = () => {
      const t = (serverNow() - roll.startAt) / roll.duration;
      const u = from + (to - from) * ease(Math.max(0, t));
      apply(u);
      // A tick every time a tile passes the marker (throttled when spinning fast).
      const tileNow = Math.floor(u);
      const now = performance.now();
      if (tileNow !== lastTile && t > 0 && t < 1 && now - lastTick > 45) {
        play('tick', { rate: 0.92 + Math.random() * 0.16 });
        lastTick = now;
      }
      lastTile = tileNow;
      if (t < 1) raf = requestAnimationFrame(frame);
      else setWinTile(targetIndex);
    };
    setWinTile(null);
    frame();
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roll, width, tile]);

  const dim = phase === 'finished' && winTile !== null;

  return (
    <div
      ref={box}
      style={{ height: tile + 28 }}
      className={clsx(
        'relative overflow-hidden rounded-2xl border bg-bg shadow-[inset_0_2px_14px_rgb(0_0_0/0.55)] transition-colors duration-500',
        dim ? 'border-gold/40' : 'border-line',
      )}
    >
      <div ref={strip} className="absolute inset-y-0 left-0 flex items-center will-change-transform" style={{ gap: GAP }} aria-hidden>
        {TILES.map((n, i) => {
          const color = colorOf(n);
          const win = i === winTile;
          return (
            <div
              key={i}
              style={{ width: tile, height: tile, fontSize: tile * 0.32 }}
              className={clsx(
                'grid shrink-0 place-items-center rounded-xl font-extrabold tabular-nums transition-[opacity,filter,scale] duration-500',
                color === 'red' && 'tile-red text-white',
                color === 'black' && 'tile-black text-white/85',
                color === 'green' && 'tile-green text-white',
                win && 'relative z-10 scale-108 outline-2 outline-offset-2 outline-gold drop-shadow-[0_0_14px_rgb(245_184_46/0.7)]',
                dim && !win && 'opacity-30 saturate-50',
              )}
            >
              {color === 'green' ? <Crown style={{ width: tile * 0.38, height: tile * 0.38 }} strokeWidth={2.4} /> : n}
            </div>
          );
        })}
      </div>

      {/* edge fades */}
      <div className="pointer-events-none absolute inset-y-0 left-0 w-14 bg-gradient-to-r from-bg to-transparent sm:w-32" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-14 bg-gradient-to-l from-bg to-transparent sm:w-32" />

      {/* marker: a thin line that stays readable over the number, with a pointer at both ends */}
      <div className="pointer-events-none absolute inset-y-0 left-1/2 z-20 w-0" aria-hidden>
        <div className="absolute inset-y-0 -left-px w-0.5 bg-gradient-to-b from-gold via-gold/45 to-gold shadow-[0_0_10px_rgb(245_184_46/0.7)]" />
        <div className="absolute top-0 left-0 size-0 -translate-x-1/2 border-x-[10px] border-t-[12px] border-x-transparent border-t-gold drop-shadow-[0_2px_6px_rgb(245_184_46/0.7)]" />
        <div className="absolute bottom-0 left-0 size-0 -translate-x-1/2 border-x-[10px] border-b-[12px] border-x-transparent border-b-gold drop-shadow-[0_-2px_6px_rgb(245_184_46/0.7)]" />
      </div>
    </div>
  );
}
