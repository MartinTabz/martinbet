'use client';

import { create } from 'zustand';
import {
  formatCrash,
  martins,
  type CrashBetView,
  type CrashHistoryItem,
  type CrashRoundView,
  type CrashState,
} from '@martinbet/shared';
import { play } from '@/lib/sound';
import { getSocket, request } from './socket';
import { useGame } from './store';

interface CrashStore {
  /** The crash page is open (we are in the crash room). */
  joined: boolean;
  round: CrashRoundView | null;
  history: CrashHistoryItem[];
  /** Automatic target of my bet in the current round. */
  myAuto: number | null;
  /** Server time (ms) of the last crash, for the explosion. */
  crashedAt: number | null;
  placing: boolean;
  cashing: boolean;
}

export const useCrash = create<CrashStore>(() => ({
  joined: false,
  round: null,
  history: [],
  myAuto: null,
  crashedAt: null,
  placing: false,
  cashing: false,
}));

const set = useCrash.setState;
const get = useCrash.getState;
const meId = () => useGame.getState().me?.id;

function updateBet(roundId: number, betId: number, fn: (b: CrashBetView) => CrashBetView | null, add?: CrashBetView) {
  set((st) => {
    if (!st.round || st.round.id !== roundId) return {};
    const exists = st.round.bets.some((b) => b.id === betId);
    if (!exists && !add) return {};
    const bets = exists ? st.round.bets.map((b) => (b.id === betId ? (fn(b) ?? b) : b)) : [...st.round.bets, add!];
    return { round: { ...st.round, bets } };
  });
}

let listening = false;

function listen() {
  if (listening) return;
  listening = true;
  const s = getSocket();

  s.on('connect', () => {
    if (get().joined) void refresh();
  });

  s.on('crash:round', (round) => set({ round, myAuto: null, crashedAt: null }));
  s.on('crash:idle', () => set({ round: null, myAuto: null }));
  s.on('crash:bet', (b) => {
    updateBet(b.roundId, b.id, () => null, b);
    if (b.user.id !== meId()) play('betOther', { rate: 1.05 + Math.random() * 0.15 });
  });
  s.on('crash:locked', (r) => {
    set((st) => (st.round?.id === r.id ? { round: { ...st.round, phase: 'locked' } } : {}));
    if (get().round?.id === r.id) play('locked');
  });
  s.on('crash:run', (r) => set((st) => (st.round?.id === r.id ? { round: { ...st.round, phase: 'running', startAt: r.startAt } } : {})));
  s.on('crash:cashout', (c) => {
    updateBet(c.roundId, c.betId, (b) => ({ ...b, cashout: c.cashout, payout: c.payout }));
    if (c.userId === meId()) {
      play(c.cashout >= 1000 ? 'bigwin' : 'win');
      useGame.getState().pushToast({ kind: 'win', text: `Vybráno na ${formatCrash(c.cashout)} – ${martins(c.payout)}!` });
    } else {
      play('click', { rate: 1.1 + Math.random() * 0.2, volume: 0.6 });
    }
  });
  s.on('crash:end', (e) => {
    const st = get();
    if (st.round?.id !== e.id) return;
    const mine = st.round.bets.find((b) => b.user.id === meId());
    set({
      round: {
        ...st.round,
        phase: 'crashed',
        crash: e.crash,
        bets: st.round.bets.map((b) => (b.cashout === null ? { ...b, payout: 0 } : b)),
      },
      crashedAt: e.at,
      history: st.history.at(-1)?.id === e.id ? st.history : [...st.history, { id: e.id, crash: e.crash }].slice(-50),
    });
    play('explode', { volume: mine && mine.cashout === null ? 1 : 0.45 });
    if (mine && mine.cashout === null) setTimeout(() => play('lose'), 250);
  });
}

async function refresh() {
  try {
    const st = await request<CrashState>('crash:join');
    if (!get().joined) return;
    set({ round: st.round, history: st.history, myAuto: st.myAuto, crashedAt: null });
  } catch {
    // The connect handler tries again after a reconnect.
  }
}

/** Enter the crash room (rounds run only while someone watches). Returns the cleanup. */
export function joinCrash() {
  listen();
  set({ joined: true });
  const s = getSocket();
  if (s.connected) void refresh();
  return () => {
    set({ joined: false });
    s.emit('crash:leave');
  };
}

export async function crashBet(amount: number, auto: number | null): Promise<boolean> {
  if (get().placing) return false;
  set({ placing: true });
  try {
    const res = await request<{ balance: number; bet: CrashBetView }>('crash:bet', { amount, auto });
    useGame.setState({ balance: res.balance });
    updateBet(res.bet.roundId, res.bet.id, () => null, res.bet);
    set({ myAuto: auto });
    play('bet', { rate: 0.95 + Math.random() * 0.1 });
    return true;
  } catch (e) {
    useGame.getState().pushToast({ kind: 'error', text: (e as Error).message });
    return false;
  } finally {
    set({ placing: false });
  }
}

export async function crashCashout() {
  if (get().cashing) return;
  set({ cashing: true });
  try {
    const res = await request<{ balance: number; cashout: number; payout: number }>('crash:cashout');
    useGame.setState({ balance: res.balance });
  } catch (e) {
    useGame.getState().pushToast({ kind: 'error', text: (e as Error).message });
  } finally {
    set({ cashing: false });
  }
}
