'use client';

import { create } from 'zustand';
import type { ChatMessage, FinishedRound, HistoryItem, Me, RoundView } from '@martinbet/shared';

export type ConnStatus = 'connecting' | 'online' | 'offline';

export interface Toast {
  id: number;
  kind: 'win' | 'info' | 'error';
  text: string;
}

interface GameStore {
  status: ConnStatus;
  /** serverTime - localTime */
  offset: number;
  me: Me | null;
  balance: number;
  /** Kč (admin-only currency for PvP games). */
  balanceCzk: number;
  round: RoundView | null;
  history: HistoryItem[];
  online: number;
  lastFinished: FinishedRound | null;
  chat: ChatMessage[];
  toasts: Toast[];
  pushToast: (t: Omit<Toast, 'id'>) => void;
  dropToast: (id: number) => void;
}

let toastId = 0;

export const useGame = create<GameStore>((set) => ({
  status: 'connecting',
  offset: 0,
  me: null,
  balance: 0,
  balanceCzk: 0,
  round: null,
  history: [],
  online: 0,
  lastFinished: null,
  chat: [],
  toasts: [],
  pushToast: (t) => {
    const id = ++toastId;
    set((s) => ({ toasts: [...s.toasts.slice(-3), { ...t, id }] }));
    setTimeout(() => useGame.getState().dropToast(id), t.kind === 'win' ? 5000 : 4000);
  },
  dropToast: (id) => set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
}));

export const serverNow = () => Date.now() + useGame.getState().offset;

// --- balance (Martiny) ---------------------------------------------------------------------------
//
// The server's number is always right, but it can be older than another one that has arrived since (a page
// shows it only after an animation), and the player should not see everything at once: a stake is gone the
// moment he bets, a win is there only when the ball lands. So all changes go through these functions.

/** Money the player does not see on the account although the last number from the server includes it. */
let held = 0;
let arrived = 0;
let shown = 0;

/** Call it when a balance arrives. The returned function shows it, unless a newer one is already shown. */
export function incomingBalance(balance: number): () => void {
  const n = ++arrived;
  return () => {
    if (n < shown) return;
    shown = n;
    useGame.setState({ balance: balance - held });
  };
}

/** Shows a balance that has just arrived. */
export const setBalance = (balance: number) => incomingBalance(balance)();

/** Takes money off the shown balance (a stake on its way, a win still in the air) until the returned function is called. */
export function holdMoney(amount: number): () => void {
  let holding = true;
  held += amount;
  useGame.setState((s) => ({ balance: s.balance - amount }));
  return () => {
    if (!holding) return;
    holding = false;
    held -= amount;
    useGame.setState((s) => ({ balance: s.balance + amount }));
  };
}
