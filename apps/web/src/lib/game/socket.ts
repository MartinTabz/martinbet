'use client';

import { io, type Socket } from 'socket.io-client';
import { martins, type Ack, type ClientToServer, type ServerToClient } from '@martinbet/shared';
import { createClient } from '@/lib/supabase/client';
import { useGame } from './store';
import { play } from '@/lib/sound';

export type GameSocket = Socket<ServerToClient, ClientToServer>;

let socket: GameSocket | null = null;

/** Emits an event with an ack and resolves with its data, or throws its error text. */
export function request<T>(event: keyof ClientToServer, ...args: unknown[]): Promise<T> {
  const s = getSocket() as unknown as { timeout(ms: number): { emit(ev: string, ...a: unknown[]): void } };
  return new Promise((resolve, reject) => {
    s.timeout(10_000).emit(event, ...args, (err: Error | null, res: Ack<T>) => {
      if (err) reject(new Error('Server neodpovídá.'));
      else if (res.ok) resolve(res.data);
      else reject(new Error(res.error));
    });
  });
}

async function syncTime(s: GameSocket) {
  let best = { rtt: Infinity, offset: 0 };
  for (let i = 0; i < 5; i++) {
    const t0 = Date.now();
    const serverTime = await new Promise<number>((res) => s.emit('time', res));
    const t1 = Date.now();
    const rtt = t1 - t0;
    if (rtt < best.rtt) best = { rtt, offset: serverTime - (t0 + rtt / 2) };
  }
  useGame.setState({ offset: best.offset });
}

export function getSocket(): GameSocket {
  if (socket) return socket;
  const supabase = createClient();
  const set = useGame.setState;
  const get = useGame.getState;

  const s: GameSocket = io(process.env.NEXT_PUBLIC_GAME_URL!, {
    transports: ['websocket'],
    autoConnect: false,
    auth: (cb) => {
      supabase.auth.getSession().then(({ data }) => cb({ token: data.session?.access_token }));
    },
  });

  s.on('connect', () => {
    set({ status: 'online' });
    void syncTime(s);
  });
  s.on('disconnect', () => set({ status: 'offline' }));
  s.on('connect_error', async (err) => {
    set({ status: 'offline' });
    if (err.message === 'pending' || err.message === 'banned') {
      window.location.href = '/cekarna';
    } else if (err.message === 'unauthorized') {
      const { error } = await supabase.auth.refreshSession();
      if (error) window.location.href = '/login';
      else setTimeout(() => s.connect(), 500);
    }
  });

  s.on('state', (st) =>
    set({
      me: st.me,
      balance: st.me.balance,
      balanceCzk: st.me.balanceCzk ?? 0,
      round: st.round,
      history: st.history,
      online: st.online,
      chat: st.chat ?? [],
    }),
  );
  s.on('chat:message', (m) => {
    set((st) => (st.chat.some((x) => x.id === m.id) ? {} : { chat: [...st.chat, m].slice(-100) }));
    if (m.user.id !== get().me?.id) play('chat');
  });
  s.on('round:new', (r) => set({ round: r }));
  s.on('round:betting', (r) =>
    set((st) => (st.round?.id === r.id ? { round: { ...st.round, phase: 'betting', bettingEndsAt: r.bettingEndsAt, drandRound: r.drandRound } } : {})),
  );
  s.on('round:waiting', (r) =>
    set((st) => (st.round?.id === r.id ? { round: { ...st.round, phase: 'waiting', bettingEndsAt: null, drandRound: null } } : {})),
  );
  s.on('round:locked', (r) => set((st) => (st.round?.id === r.id ? { round: { ...st.round, phase: 'locked' } } : {})));
  s.on('round:bet', (b) =>
    set((st) => {
      if (st.round?.id !== b.roundId) return {};
      const bets = st.round.bets;
      if (b.user.id === st.me?.id) {
        // Replace our optimistic row (negative id) with the confirmed one.
        const i = bets.findIndex((x) => x.id < 0 && x.color === b.color && x.amount === b.amount);
        if (i >= 0) return { round: { ...st.round, bets: bets.map((x, j) => (j === i ? b : x)) } };
      } else {
        play('betOther', { rate: 1.05 + Math.random() * 0.15 });
      }
      return { round: { ...st.round, bets: [...bets, b] } };
    }),
  );
  s.on('round:rolling', (r) =>
    set((st) => (st.round?.id === r.id ? { round: { ...st.round, phase: 'rolling', roll: r.roll } } : {})),
  );
  s.on('round:finished', ({ round, winners }) => {
    set((st) => ({
      lastFinished: round,
      history: [...st.history, { id: round.id, number: round.number, color: round.color }].slice(-100),
      round: st.round?.id === round.id ? { ...st.round, phase: 'finished' } : st.round,
    }));
    const mine = winners.find((w) => w.userId === get().me?.id);
    const played = get().round?.bets.some((b) => b.user.id === get().me?.id);
    if (!mine && played) play('lose');
    if (mine) {
      get().pushToast({ kind: 'win', text: `Vyhrál jsi ${martins(mine.payout)}!` });
      play(round.color === 'green' ? 'bigwin' : 'win');
    }
  });
  s.on('balance', (balance) => set({ balance }));
  s.on('balanceCzk', (balanceCzk) => set({ balanceCzk }));
  s.on('online', (online) => set({ online }));
  s.on('notice', (text) => get().pushToast({ kind: 'info', text }));

  socket = s;
  return s;
}
