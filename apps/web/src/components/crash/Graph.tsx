'use client';

import { useEffect, useRef } from 'react';
import clsx from 'clsx';
import { CRASH_TIMING, crashMsFor, crashMultiplierAt, formatCrash, type CrashRoundView } from '@martinbet/shared';
import { useCrash } from '@/lib/game/crash';
import { serverNow, useGame } from '@/lib/game/store';
import { useServerNow } from '@/lib/game/useNow';
import { play } from '@/lib/sound';
import { Amount } from '@/components/ui/Coin';

const GOLD = '#f5b82e';
const GOLD_HI = '#ffd76e';
const RED = '#f0646b';
const GREEN = '#3fd185';
const GRID = 'rgba(255,255,255,0.06)';
const LABEL = 'rgba(236,236,238,0.42)';

const PAD = { l: 52, r: 18, t: 18, b: 28 };

function niceStep(raw: number) {
  const pow = 10 ** Math.floor(Math.log10(raw));
  for (const f of [1, 2, 2.5, 5, 10]) if (f * pow >= raw) return f * pow;
  return 10 * pow;
}

const fmtX = (m: number) => `${m.toLocaleString('cs-CZ', { maximumFractionDigits: m < 10 ? 2 : 0 })}×`;

/** Elapsed flight time and multiplier to draw for the round at server time `now`. */
function flight(r: CrashRoundView | null, now: number) {
  if (r?.phase === 'running' && r.startAt) {
    const t = Math.max(0, now - r.startAt);
    return { t, m: crashMultiplierAt(t), crashed: false };
  }
  if (r?.phase === 'crashed' && r.crash) return { t: crashMsFor(r.crash), m: r.crash / 100, crashed: true };
  return { t: 0, m: 1, crashed: false };
}

function draw(ctx: CanvasRenderingContext2D, w: number, h: number, now: number, font: string, meId: string | undefined) {
  const { round: r, crashedAt } = useCrash.getState();
  const { t, m, crashed } = flight(r, now);
  const pw = w - PAD.l - PAD.r;
  const ph = h - PAD.t - PAD.b;
  const xMax = Math.max(10_000, t * 1.15);
  const yMax = Math.max(2, 1 + (m - 1) * 1.2);
  const X = (ms: number) => PAD.l + (ms / xMax) * pw;
  const Y = (mult: number) => PAD.t + ph - ((mult - 1) / (yMax - 1)) * ph;

  ctx.clearRect(0, 0, w, h);
  ctx.font = `600 11px ${font}`;
  ctx.lineWidth = 1;

  // Horizontal grid: multipliers.
  const yStep = niceStep((yMax - 1) / 4);
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  for (let v = 1; v <= yMax + 1e-9; v += yStep) {
    const y = Math.round(Y(v)) + 0.5;
    ctx.strokeStyle = GRID;
    ctx.beginPath();
    ctx.moveTo(PAD.l, y);
    ctx.lineTo(w - PAD.r, y);
    ctx.stroke();
    ctx.fillStyle = LABEL;
    ctx.fillText(fmtX(v), PAD.l - 14, y);
  }
  // Vertical grid: seconds.
  const xStep = niceStep(xMax / 1000 / 5) * 1000;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let s = xStep; s <= xMax + 1e-9; s += xStep) {
    const x = Math.round(X(s)) + 0.5;
    ctx.strokeStyle = GRID;
    ctx.beginPath();
    ctx.moveTo(x, PAD.t);
    ctx.lineTo(x, PAD.t + ph);
    ctx.stroke();
    ctx.fillStyle = LABEL;
    ctx.fillText(`${Math.round(s / 1000)} s`, x, PAD.t + ph + 8);
  }

  const color = crashed ? RED : GOLD;
  const tipX = X(t);
  const tipY = Y(m);

  if (t > 0) {
    const N = 90;
    const pts: [number, number][] = [];
    for (let i = 0; i <= N; i++) {
      const ti = (t * i) / N;
      pts.push([X(ti), Y(crashMultiplierAt(ti))]);
    }
    pts[N] = [tipX, tipY];

    // Area under the curve.
    const fill = ctx.createLinearGradient(0, tipY, 0, Y(1));
    fill.addColorStop(0, crashed ? 'rgba(240,100,107,0.28)' : 'rgba(245,184,46,0.30)');
    fill.addColorStop(1, crashed ? 'rgba(240,100,107,0.02)' : 'rgba(245,184,46,0.02)');
    ctx.beginPath();
    ctx.moveTo(X(0), Y(1));
    for (const [x, y] of pts) ctx.lineTo(x, y);
    ctx.lineTo(tipX, Y(1));
    ctx.closePath();
    ctx.fillStyle = fill;
    ctx.fill();

    // The curve.
    const stroke = ctx.createLinearGradient(X(0), 0, tipX, 0);
    stroke.addColorStop(0, crashed ? 'rgba(240,100,107,0.55)' : 'rgba(255,215,110,0.55)');
    stroke.addColorStop(1, color);
    ctx.save();
    ctx.shadowColor = color;
    ctx.shadowBlur = 14;
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = stroke;
    ctx.beginPath();
    pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    ctx.stroke();
    ctx.restore();
  }

  // Cash-outs of the players, on the curve.
  if (r && (r.phase === 'running' || r.phase === 'crashed')) {
    const placed: number[] = [];
    const outs = r.bets.filter((b) => b.cashout !== null).sort((a, b) => (a.user.id === meId ? -1 : b.user.id === meId ? 1 : 0));
    ctx.textAlign = 'right';
    ctx.textBaseline = 'bottom';
    for (const b of outs) {
      const x = X(crashMsFor(b.cashout!));
      const y = Y(b.cashout! / 100);
      const mine = b.user.id === meId;
      ctx.beginPath();
      ctx.arc(x, y, mine ? 5 : 4, 0, Math.PI * 2);
      ctx.fillStyle = mine ? GREEN : '#ececee';
      ctx.fill();
      ctx.lineWidth = 2;
      ctx.strokeStyle = '#17181b';
      ctx.stroke();
      if (placed.some((py) => Math.abs(py - y) < 15) || placed.length >= 8) continue;
      placed.push(y);
      const name = b.user.name.length > 12 ? `${b.user.name.slice(0, 11)}…` : b.user.name;
      ctx.font = `700 11px ${font}`;
      ctx.fillStyle = mine ? GREEN : 'rgba(236,236,238,0.8)';
      ctx.fillText(`${name} ${formatCrash(b.cashout!)}`, x - 8, y - 5);
    }
  }

  // The arrow head.
  if (r && (r.phase === 'running' || r.phase === 'crashed' || r.phase === 'betting' || r.phase === 'locked')) {
    let angle = -Math.PI / 4;
    if (t > 0) {
      const dt = Math.max(30, t * 0.02);
      const px = X(t - dt);
      const py = Y(crashMultiplierAt(t - dt));
      angle = Math.atan2(tipY - py, tipX - px);
    }
    const shake = crashed && crashedAt && now - crashedAt < 400 ? (Math.random() - 0.5) * 6 : 0;
    ctx.save();
    ctx.translate(tipX + shake, tipY + shake);
    ctx.rotate(angle);
    ctx.shadowColor = color;
    ctx.shadowBlur = 18;
    ctx.fillStyle = crashed ? RED : GOLD_HI;
    ctx.beginPath();
    ctx.moveTo(10, 0);
    ctx.lineTo(-9, -9);
    ctx.lineTo(-4, 0);
    ctx.lineTo(-9, 9);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Explosion at the crash.
  if (crashed && crashedAt) {
    const p = (now - crashedAt) / 900;
    if (p >= 0 && p < 1) {
      const ease = 1 - (1 - p) ** 3;
      for (let i = 0; i < 26; i++) {
        const a = i * 2.39996;
        const speed = 0.55 + ((i * 37) % 11) / 11;
        const d = ease * 70 * speed;
        ctx.globalAlpha = 1 - p;
        ctx.fillStyle = i % 3 === 0 ? GOLD_HI : RED;
        ctx.beginPath();
        ctx.arc(tipX + Math.cos(a) * d, tipY + Math.sin(a) * d, 2.6 * (1 - p) + 0.8, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }
  }

  return { m, crashed };
}

export function Graph() {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const big = useRef<HTMLSpanElement>(null);
  const round = useCrash((s) => s.round);
  const joined = useCrash((s) => s.joined);
  const status = useGame((s) => s.status);
  const meId = useGame((s) => s.me?.id);
  const phase = round?.phase;

  useEffect(() => {
    const el = canvas.current!;
    const box = wrap.current!;
    const ctx = el.getContext('2d')!;
    const font = getComputedStyle(document.body).fontFamily;
    let w = 0;
    let h = 0;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      w = box.clientWidth;
      h = box.clientHeight;
      el.width = Math.round(w * dpr);
      el.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(box);

    let raf = 0;
    let lastWhole = 1;
    let lastRound = 0;
    const frame = () => {
      const now = serverNow();
      const { m } = draw(ctx, w, h, now, font, useGame.getState().me?.id);
      const r = useCrash.getState().round;
      if (r?.phase === 'running') {
        if (big.current) big.current.textContent = formatCrash(Math.floor(m * 100));
        // A tick on every whole multiplier.
        const whole = Math.floor(m);
        if (r.id !== lastRound) {
          lastRound = r.id;
          lastWhole = whole;
        } else if (whole > lastWhole) {
          lastWhole = whole;
          play('tick', { rate: Math.min(2, 0.9 + whole * 0.08) });
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  const mine = round?.bets.find((b) => b.user.id === meId);

  return (
    <div ref={wrap} className="relative h-[clamp(240px,48vw,420px)] w-full select-none">
      <canvas ref={canvas} className="absolute inset-0 size-full" aria-hidden />
      <div className="pointer-events-none absolute inset-0 grid place-items-center pb-6 pl-10 text-center">
        <div aria-live="polite">
          {(!round || phase === 'idle') && (
            <p className="text-sm font-bold text-muted">{status !== 'online' || !joined ? 'Připojuji…' : 'Čeká se na hráče…'}</p>
          )}
          {phase === 'betting' && <Countdown endsAt={round!.bettingEndsAt} />}
          {phase === 'locked' && <p className="text-xl font-extrabold text-muted motion-safe:animate-urgent sm:text-2xl">Startuje…</p>}
          {phase === 'running' && (
            <span ref={big} className="block text-5xl font-extrabold tabular-nums text-fg drop-shadow-[0_2px_12px_rgb(0_0_0/0.6)] sm:text-7xl">
              1,00×
            </span>
          )}
          {phase === 'crashed' && round!.crash && (
            <div className="motion-safe:animate-pop">
              <p className="text-xs font-bold uppercase tracking-[0.2em] text-red-hi">Spadlo na</p>
              <p className="text-5xl font-extrabold tabular-nums text-red-hi drop-shadow-[0_2px_16px_rgb(224_67_75/0.5)] sm:text-7xl">
                {formatCrash(round!.crash)}
              </p>
            </div>
          )}
          {mine && (phase === 'running' || phase === 'crashed') && (
            <div className="mt-2 flex justify-center">
              {mine.cashout !== null ? (
                <span className="flex items-center gap-2 rounded-full border border-green/40 bg-green/15 px-3 py-1 text-sm font-extrabold text-green-hi motion-safe:animate-pop">
                  Vybráno {formatCrash(mine.cashout)}
                  <Amount cents={mine.payout ?? 0} coinClass="size-3.5" />
                </span>
              ) : phase === 'crashed' ? (
                <span className="flex items-center gap-1 rounded-full border border-red/40 bg-red/15 px-3 py-1 text-sm font-extrabold text-red-hi">
                  −<Amount cents={mine.amount} coinClass="size-3.5" />
                </span>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Countdown({ endsAt }: { endsAt: number | null }) {
  const now = useServerNow(true, 50);
  const left = Math.max(0, (endsAt ?? now) - now);
  const urgent = left <= 3_000;
  return (
    <div className="w-56 sm:w-64">
      <p className="text-xs font-bold uppercase tracking-[0.2em] text-muted">Start za</p>
      <p className={clsx('text-5xl font-extrabold tabular-nums sm:text-6xl', urgent ? 'text-red-hi' : 'text-gold-hi')}>
        {(left / 1000).toFixed(1).replace('.', ',')}
        <span className="ml-1 text-2xl">s</span>
      </p>
      <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-raised">
        <div
          className={clsx('h-full origin-left rounded-full', urgent ? 'bg-red-hi' : 'bg-gold')}
          style={{ transform: `scaleX(${Math.min(1, left / CRASH_TIMING.bettingMs)})` }}
        />
      </div>
    </div>
  );
}
