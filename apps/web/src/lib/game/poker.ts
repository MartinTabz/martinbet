'use client';

import { create } from 'zustand';
import {
  money,
  type ChatMessage,
  type PokerActionType,
  type PokerConfig,
  type PokerCurrency,
  type PokerHole,
  type PokerRoom,
  type PokerState,
  type PokerView,
} from '@martinbet/shared';
import { play } from '@/lib/sound';
import { NoAnswerError, getSocket, request } from './socket';
import { setBalance, useGame } from './store';

interface PokerStore {
  /** Lobby: all rooms (null until loaded). */
  rooms: PokerRoom[] | null;
  lobby: boolean;
  /** The room that is open. */
  tableId: number | null;
  table: PokerView | null;
  /** My cards in the running hand. */
  hole: PokerHole | null;
  chat: ChatMessage[];
  /** The room could not be opened (does not exist, closed). */
  error: string | null;
  /** A command is on its way to the server. */
  busy: boolean;
}

export const usePoker = create<PokerStore>(() => ({ rooms: null, lobby: false, tableId: null, table: null, hole: null, chat: [], error: null, busy: false }));

const set = usePoker.setState;
const get = usePoker.getState;
const meId = () => useGame.getState().me?.id;

/** Balance in the currency of a room. */
export const balanceIn = (currency: PokerCurrency) => (currency === 'czk' ? useGame.getState().balanceCzk : useGame.getState().balance);
export const useBalanceIn = (currency: PokerCurrency | undefined) => useGame((s) => (currency === 'czk' ? s.balanceCzk : s.balance));

function setBalanceIn(currency: PokerCurrency, balance: number) {
  if (currency === 'czk') useGame.setState({ balanceCzk: balance });
  else setBalance(balance);
}

const toast = (text: string) => useGame.getState().pushToast({ kind: 'error', text });

const cardCount = (t: PokerView) => t.board.length + t.seats.filter((s) => s.hasCards).length * 2;

/** Sounds for what changed between two table states. */
export function pokerSounds(prev: PokerView | null, next: PokerView) {
  const me = meId();
  if (!prev || prev.tableId !== next.tableId) return;
  if (prev.handId === next.handId && cardCount(next) > cardCount(prev)) play('deal', { rate: 0.95 + Math.random() * 0.1 });
  if (prev.handId !== next.handId && next.seats.some((s) => s.hasCards)) play('deal');
  next.seats.forEach((s, i) => {
    const p = prev.seats[i];
    if (!p || prev.handId !== next.handId) return;
    if (s.bet > p.bet && s.user?.id !== me) play('betOther', { rate: 1.05 + Math.random() * 0.15 });
    if (s.folded && !p.folded && s.user?.id !== me) play('flip', { volume: 0.6 });
  });
  // My turn.
  if (next.turn !== null && next.turn !== prev.turn && next.seats[next.turn]?.user?.id === me) play('ui');
  // Showdown.
  if (next.phase === 'showdown' && prev.phase !== 'showdown') {
    if (next.seats.some((s) => s.cards)) play('cardflip');
    const mine = next.seats.find((s) => s.user?.id === me && s.inHand);
    if (!mine) {
      if (next.seats.some((s) => s.won > 0)) play('chipstack', { volume: 0.5 });
      return;
    }
    if (mine.won > 0) {
      play(next.pots.reduce((s, p) => s + p.amount, 0) >= next.config.bigBlind * 50 ? 'bigwin' : 'win');
      useGame.getState().pushToast({ kind: 'win', text: `Vyhrál jsi ${money(mine.won, next.config.currency)}!` });
    } else {
      play('lose');
    }
  }
}

let listening = false;

function listen() {
  if (listening) return;
  listening = true;
  const s = getSocket();
  s.on('connect', () => {
    if (get().lobby) void refreshLobby();
    if (get().tableId !== null) void refreshRoom();
  });
  s.on('poker:rooms', (rooms) => {
    if (get().lobby) set({ rooms });
  });
  s.on('poker:table', (table) => {
    const st = get();
    if (table.tableId !== st.tableId) return;
    pokerSounds(st.table, table);
    const hole = st.hole && st.hole.handId === table.handId ? st.hole : null;
    set({ table, hole, error: null }); // the room works, whatever went wrong while joining it
  });
  s.on('poker:hole', (hole) => {
    const st = get();
    if (hole.tableId !== st.tableId) return;
    if (st.table && st.table.handId !== null && hole.handId < st.table.handId) return;
    set({ hole });
  });
  s.on('poker:chat', ({ tableId, message }) => {
    const st = get();
    if (tableId !== st.tableId || st.chat.some((m) => m.id === message.id)) return;
    set({ chat: [...st.chat, message].slice(-100) });
    if (message.user.id !== meId()) play('chat');
  });
}

async function refreshLobby() {
  try {
    const rooms = await request<PokerRoom[]>('poker:lobby');
    if (get().lobby) set({ rooms });
  } catch {
    // The connect handler tries again after a reconnect.
  }
}

async function refreshRoom() {
  const tableId = get().tableId;
  if (tableId === null) return;
  try {
    const st = await request<PokerState>('poker:join', { tableId });
    if (get().tableId === tableId) set({ table: st.table, hole: st.hole, chat: st.chat, error: null });
  } catch (e) {
    if (e instanceof NoAnswerError) return; // the connect handler tries again after a reconnect
    if (get().tableId === tableId) set({ table: null, error: (e as Error).message });
  }
}

/** Opens the lobby (live room list). Returns the cleanup. */
export function joinPokerLobby() {
  listen();
  set({ lobby: true });
  const s = getSocket();
  if (s.connected) void refreshLobby();
  return () => {
    set({ lobby: false });
    s.emit('poker:lobby:leave');
  };
}

/** Opens a room (live table + chat). Returns the cleanup. */
export function joinPokerRoom(tableId: number) {
  listen();
  set({ tableId, table: null, hole: null, chat: [], error: null });
  const s = getSocket();
  if (s.connected) void refreshRoom();
  return () => {
    if (get().tableId === tableId) set({ tableId: null, table: null, hole: null, chat: [] });
    s.emit('poker:leave', { tableId });
  };
}

/** Sends a command; `undefined` when it failed (the server answers some commands with `null`). */
async function send<T>(event: Parameters<typeof request>[0], payload: unknown): Promise<T | undefined> {
  set({ busy: true });
  try {
    return await request<T>(event, payload);
  } catch (e) {
    toast((e as Error).message);
    return undefined;
  } finally {
    set({ busy: false });
  }
}

const room = () => {
  const t = get().table;
  if (!t) throw new Error('no table');
  return t;
};

export async function sit(seat: number, buyIn: number) {
  const t = room();
  const res = await send<{ balance: number }>('poker:sit', { tableId: t.tableId, seat, buyIn });
  if (!res) return false;
  setBalanceIn(t.config.currency, res.balance);
  play('chipstack', { volume: 0.6 });
  return true;
}

export async function topUp(amount: number) {
  const t = room();
  const res = await send<{ balance: number }>('poker:topup', { tableId: t.tableId, amount });
  if (!res) return false;
  setBalanceIn(t.config.currency, res.balance);
  play('chipstack', { volume: 0.6 });
  return true;
}

export async function stand() {
  if ((await send('poker:stand', { tableId: room().tableId })) !== undefined) play('ui');
}

export async function sitOut(out: boolean) {
  if ((await send('poker:sitout', { tableId: room().tableId, out })) !== undefined) play('ui');
}

export async function act(action: PokerActionType, to?: number) {
  if (get().busy) return false;
  const t = room();
  // The deadline says which decision this is, so a late click cannot count for the next street.
  const res = await send('poker:act', { tableId: t.tableId, action, to, deadline: t.deadline });
  if (res === undefined) return false;
  play(action === 'fold' ? 'flip' : action === 'check' ? 'click' : 'bet', { rate: 0.95 + Math.random() * 0.1 });
  return true;
}

export async function sendRoomChat(body: string) {
  const tableId = get().tableId;
  if (tableId === null) return false;
  try {
    const m = await request<ChatMessage>('poker:chat', { tableId, body });
    const st = get();
    if (st.tableId === tableId && !st.chat.some((x) => x.id === m.id)) set({ chat: [...st.chat, m].slice(-100) });
    play('send');
    return true;
  } catch (e) {
    toast((e as Error).message);
    return false;
  }
}

export async function createRoom(config: PokerConfig) {
  const res = await send<PokerRoom>('poker:create', config);
  if (!res) return null;
  const rooms = get().rooms;
  if (rooms && !rooms.some((r) => r.id === res.id)) set({ rooms: [...rooms, res] });
  play('chipstack', { volume: 0.5 });
  return res;
}

export async function closeRoom(tableId: number) {
  if ((await send('poker:close', { tableId })) === undefined) return false;
  play('ui');
  return true;
}
