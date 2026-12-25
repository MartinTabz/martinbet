'use client';

import { create } from 'zustand';
import { martins, type BjtAction, type BjtState, type BjtView } from '@martinbet/shared';
import { play } from '@/lib/sound';
import { getSocket, request } from './socket';
import { setBalance, useGame } from './store';

interface TableStore {
  /** The table page is open (we are in the table room). */
  joined: boolean;
  table: BjtView | null;
  /** A command is on its way to the server. */
  busy: boolean;
}

export const useBjTable = create<TableStore>(() => ({ joined: false, table: null, busy: false }));

const set = useBjTable.setState;
const get = useBjTable.getState;
const meId = () => useGame.getState().me?.id;

const cardCount = (t: BjtView) => t.seats.reduce((s, x) => s + x.hands.reduce((a, h) => a + h.cards.length, 0), 0) + t.dealer.filter(Boolean).length;

/** Sounds for what changed between two table states. */
export function tableSounds(prev: BjtView | null, next: BjtView) {
  const me = meId();
  if (!prev || prev.roundId !== next.roundId) {
    if (next.phase === 'betting' && next.seats.some((s) => s.bet > 0 && s.user?.id !== me)) play('betOther');
    return;
  }
  if (cardCount(next) > cardCount(prev)) play('deal', { rate: 0.95 + Math.random() * 0.1 });
  if (prev.dealer[1] === null && next.dealer[1]) play('cardflip');
  next.seats.forEach((s, i) => {
    const p = prev.seats[i]!;
    if (s.bet > 0 && p.bet === 0 && s.user?.id !== me) play('betOther', { rate: 1.05 + Math.random() * 0.15 });
    if (s.hands.length > p.hands.length && p.hands.length > 0) play('chipstack');
  });
  if (next.phase === 'locked' && prev.phase === 'betting') play('locked');
  const t = next.turn;
  if (t && next.deadline && (prev.turn?.seat !== t.seat || prev.turn?.hand !== t.hand || !prev.deadline) && next.seats[t.seat]?.user?.id === me) play('ui');
  if (next.phase === 'settled' && prev.phase !== 'settled') {
    const mine = next.seats.filter((s) => s.user?.id === me && s.bet > 0);
    if (!mine.length) return;
    const paid = mine.reduce((s, x) => s + (x.payout ?? 0), 0);
    const staked = mine.reduce((s, x) => s + x.hands.reduce((a, h) => a + h.bet, 0) + x.insuranceBet, 0);
    if (mine.some((s) => s.hands.some((h) => h.result === 'blackjack'))) play('blackjack');
    else if (paid > staked) play(paid >= staked * 3 ? 'bigwin' : 'win');
    else if (paid === staked && paid > 0) play('land');
    else play('lose');
    if (paid > staked) useGame.getState().pushToast({ kind: 'win', text: `Vyhrál jsi ${martins(paid)}!` });
  }
}

let listening = false;

function listen() {
  if (listening) return;
  listening = true;
  const s = getSocket();
  s.on('connect', () => {
    if (get().joined) void refresh();
  });
  s.on('bjt:table', (table) => {
    if (!get().joined) return;
    tableSounds(get().table, table);
    set({ table });
  });
}

async function refresh() {
  try {
    const st = await request<BjtState>('bjt:join');
    if (get().joined) set({ table: st.table });
  } catch {
    // The connect handler tries again after a reconnect.
  }
}

/** Opens the table (live updates). Returns the cleanup. */
export function joinBjTable() {
  listen();
  set({ joined: true });
  const s = getSocket();
  if (s.connected) void refresh();
  return () => {
    set({ joined: false, table: null });
    s.emit('bjt:leave');
  };
}

/** Sends a command; `undefined` when it failed (the server answers some commands with `null`). */
async function send<T>(event: Parameters<typeof request>[0], payload: unknown): Promise<T | undefined> {
  set({ busy: true });
  try {
    return await request<T>(event, payload);
  } catch (e) {
    useGame.getState().pushToast({ kind: 'error', text: (e as Error).message });
    play('error');
    return undefined;
  } finally {
    set({ busy: false });
  }
}

export async function sit(seat: number) {
  if ((await send('bjt:sit', { seat })) !== undefined) play('chipstack', { volume: 0.5 });
}

export async function unseat(seat: number) {
  if ((await send('bjt:unseat', { seat })) !== undefined) play('ui');
}

export async function bet(seats: number[], amount: number) {
  for (const seat of seats) {
    if (amount > useGame.getState().balance) {
      useGame.getState().pushToast({ kind: 'error', text: 'Nemáš dost Martinů. Dobij si je ve Vkladu.' });
      return;
    }
    const res = await send<{ balance: number }>('bjt:bet', { seat, amount });
    if (!res) return;
    setBalance(res.balance);
    play('bet', { rate: 0.95 + Math.random() * 0.1 });
  }
}

export async function act(seat: number, action: BjtAction) {
  if (get().busy) return;
  // The deadline says which decision this is, so a late click cannot count for the next hand.
  const res = await send<{ balance?: number }>('bjt:action', { seat, action, deadline: get().table?.deadline });
  if (res && typeof res.balance === 'number') setBalance(res.balance);
  if (res) play(action === 'double' || action === 'split' ? 'chipstack' : 'click');
}

export async function insure(seat: number, take: boolean) {
  if (get().busy) return;
  const res = await send<{ balance?: number }>('bjt:insurance', { seat, take });
  if (res && typeof res.balance === 'number') setBalance(res.balance);
  if (res) play(take ? 'chipstack' : 'ui');
}
