'use client';

import { create } from 'zustand';

/**
 * Low-latency sound effects through Web Audio (AudioBuffers can overlap and be retriggered
 * rapidly, which the roulette ticks need). Files live in /public/sounds.
 */
export type SoundName =
  | 'tick'
  | 'bet'
  | 'betOther'
  | 'spin'
  | 'count'
  | 'locked'
  | 'land'
  | 'win'
  | 'bigwin'
  | 'deposit'
  | 'click'
  | 'ui'
  | 'chat'
  | 'send'
  | 'error'
  | 'lose'
  | 'card'
  | 'gem'
  | 'explode'
  | 'flip'
  | 'deal'
  | 'cardflip'
  | 'chipstack'
  | 'blackjack'
  | 'peg'
  | 'drop'
  | 'bucket'
  | 'diceroll'
  | 'dicewin'
  | 'dicelose';

const SOUNDS: Record<SoundName, { file: string; volume: number }> = {
  tick: { file: 'tick', volume: 0.35 },
  bet: { file: 'bet', volume: 0.8 },
  betOther: { file: 'bet', volume: 0.3 },
  spin: { file: 'spin', volume: 0.55 },
  count: { file: 'count', volume: 0.4 },
  locked: { file: 'locked', volume: 0.5 },
  land: { file: 'land', volume: 0.6 },
  win: { file: 'win', volume: 0.8 },
  bigwin: { file: 'bigwin', volume: 0.85 },
  deposit: { file: 'deposit', volume: 0.8 },
  /** Amount controls: a light chip tap. */
  click: { file: 'chip', volume: 0.45 },
  /** Generic UI: navigation, toggles, presets. */
  ui: { file: 'click', volume: 0.3 },
  chat: { file: 'chat', volume: 0.4 },
  send: { file: 'send', volume: 0.4 },
  error: { file: 'error', volume: 0.45 },
  lose: { file: 'lose', volume: 0.3 },
  card: { file: 'card', volume: 0.6 },
  gem: { file: 'gem', volume: 0.6 },
  explode: { file: 'explode', volume: 0.7 },
  flip: { file: 'flip', volume: 0.35 },
  deal: { file: 'deal', volume: 0.55 },
  cardflip: { file: 'cardflip', volume: 0.45 },
  chipstack: { file: 'chipstack', volume: 0.55 },
  blackjack: { file: 'blackjack', volume: 0.85 },
  peg: { file: 'peg', volume: 0.22 },
  drop: { file: 'drop', volume: 0.35 },
  bucket: { file: 'bucket', volume: 0.5 },
  diceroll: { file: 'diceroll', volume: 0.55 },
  dicewin: { file: 'dicewin', volume: 0.5 },
  dicelose: { file: 'dicelose', volume: 0.45 },
};

const STORAGE_KEY = 'mb:sound';

interface SoundState {
  muted: boolean;
  volume: number;
  setMuted: (m: boolean) => void;
  setVolume: (v: number) => void;
}

function readPrefs(): { muted: boolean; volume: number } {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) return { muted: false, volume: 0.7, ...JSON.parse(raw) };
  } catch {}
  return { muted: false, volume: 0.7 };
}

export const useSound = create<SoundState>((set, get) => ({
  muted: false,
  volume: 0.7,
  setMuted: (muted) => {
    set({ muted });
    persist(get());
  },
  setVolume: (volume) => {
    set({ volume, muted: volume === 0 });
    persist(get());
  },
}));

function persist(s: { muted: boolean; volume: number }) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ muted: s.muted, volume: s.volume }));
  } catch {}
  if (master) master.gain.value = s.muted ? 0 : s.volume;
}

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
const buffers = new Map<string, AudioBuffer>();
let loading: Promise<void> | null = null;

async function load() {
  if (!ctx) return;
  const files = [...new Set(Object.values(SOUNDS).map((s) => s.file))];
  await Promise.all(
    files.map(async (f) => {
      try {
        const res = await fetch(`/sounds/${f}.mp3`);
        if (!res.ok) return;
        buffers.set(f, await ctx!.decodeAudioData(await res.arrayBuffer()));
      } catch {
        // A missing sound is never fatal.
      }
    }),
  );
}

/** Browsers only allow audio after a user gesture; call once on mount. */
export function initSound() {
  if (typeof window === 'undefined' || ctx) return;
  useSound.setState(readPrefs());
  const unlock = () => {
    if (!ctx) {
      const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      ctx = new AC();
      master = ctx.createGain();
      const { muted, volume } = useSound.getState();
      master.gain.value = muted ? 0 : volume;
      master.connect(ctx.destination);
      loading = load();
    }
    if (ctx.state === 'suspended') void ctx.resume();
  };
  window.addEventListener('pointerdown', unlock, { capture: true });
  window.addEventListener('keydown', unlock, { capture: true });
}

export function play(name: SoundName, opts: { rate?: number; volume?: number } = {}) {
  if (!ctx || !master || useSound.getState().muted) return;
  const def = SOUNDS[name];
  const buf = buffers.get(def.file);
  if (!buf) {
    // Not loaded yet (first gesture just happened) – try again once loading finishes.
    void loading?.then(() => buffers.has(def.file) && play(name, opts));
    return;
  }
  const src = ctx.createBufferSource();
  src.buffer = buf;
  src.playbackRate.value = opts.rate ?? 1;
  const gain = ctx.createGain();
  gain.gain.value = def.volume * (opts.volume ?? 1);
  src.connect(gain).connect(master);
  src.start();
}
