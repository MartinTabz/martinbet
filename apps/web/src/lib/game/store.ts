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
