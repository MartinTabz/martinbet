'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { Crown } from 'lucide-react';
import { STRIP_ORDER, colorOf } from '@martinbet/shared';
import { serverNow, useGame } from '@/lib/game/store';

const CYCLE = STRIP_ORDER.length;
const REPS = 12;
const REST_REP = 2;
const TARGET_REP = 9;
const GAP = 6;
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
  const [tile, setTile] = useState(84);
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
      setTile(w < 520 ? 60 : 84);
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
    const frame = () => {
      const t = (serverNow() - roll.startAt) / roll.duration;
      apply(from + (to - from) * ease(Math.max(0, t)));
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
    <div ref={box} className="relative h-[92px] overflow-hidden rounded-xl border border-line bg-bg sm:h-[116px]">
      <div
        ref={strip}
        className="absolute inset-y-0 left-0 flex items-center will-change-transform"
        style={{ gap: GAP, paddingLeft: 0 }}
      >
        {TILES.map((n, i) => {
          const color = colorOf(n);
          const win = i === winTile;
          return (
            <div
              key={i}
              style={{ width: tile, height: tile }}
              className={clsx(
                'grid shrink-0 place-items-center rounded-lg text-lg font-extrabold transition-[opacity,filter,box-shadow] duration-500 sm:text-2xl',
                color === 'red' && 'bg-gradient-to-b from-red-hi to-red text-white/95',
                color === 'black' && 'bg-gradient-to-b from-black-hi to-black text-white/80',
                color === 'green' && 'bg-gradient-to-b from-green-hi to-green text-white',
                win && 'ring-2 ring-gold shadow-[0_0_24px] shadow-gold/60',
                dim && !win && 'opacity-35 saturate-50',
              )}
            >
              {color === 'green' ? <Crown className="size-6 sm:size-8" strokeWidth={2.4} /> : n}
            </div>
          );
        })}
      </div>

      {/* edge fades */}
      <div className="pointer-events-none absolute inset-y-0 left-0 w-16 bg-gradient-to-r from-bg to-transparent sm:w-28" />
      <div className="pointer-events-none absolute inset-y-0 right-0 w-16 bg-gradient-to-l from-bg to-transparent sm:w-28" />

      {/* marker */}
      <div className="pointer-events-none absolute inset-y-0 left-1/2 -translate-x-1/2">
        <div className="absolute left-1/2 top-0 size-0 -translate-x-1/2 border-x-[9px] border-t-[11px] border-x-transparent border-t-gold drop-shadow-[0_0_6px_rgb(245_184_46/0.8)]" />
        <div className="absolute inset-y-0 left-1/2 w-[3px] -translate-x-1/2 rounded-full bg-gold shadow-[0_0_12px] shadow-gold" />
        <div className="absolute bottom-0 left-1/2 size-0 -translate-x-1/2 border-x-[9px] border-b-[11px] border-x-transparent border-b-gold drop-shadow-[0_0_6px_rgb(245_184_46/0.8)]" />
      </div>
    </div>
  );
}
