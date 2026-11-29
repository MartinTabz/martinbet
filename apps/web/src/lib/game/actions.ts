'use client';

import { MAX_BET, MIN_BET, type Color } from '@martinbet/shared';
import { play } from '@/lib/sound';
import { request } from './socket';
import { useGame } from './store';

let tempId = 0;
/** Sum of bets sent but not yet acknowledged, so server balances don't "jump back up". */
let inFlight = 0;

/**
 * Optimistic bet: shows the bet and deducts the balance immediately, then reconciles
 * with the server (the server's own `round:bet` broadcast replaces the temporary row).
 */
export async function placeBet(color: Color, amount: number): Promise<boolean> {
  const s = useGame.getState();
  const round = s.round;
  if (!round || !s.me) return false;
  if (round.phase !== 'waiting' && round.phase !== 'betting') {
    s.pushToast({ kind: 'error', text: 'Sázky jsou uzavřené, počkej na další kolo.' });
    return false;
  }
  if (!Number.isSafeInteger(amount) || amount < MIN_BET || amount > MAX_BET) {
    s.pushToast({ kind: 'error', text: 'Sázka musí být od 1 do 100 000 Martinů.' });
    return false;
  }
  if (amount > s.balance) {
    s.pushToast({ kind: 'error', text: 'Nemáš dost Martinů. Dobij si je ve Vkladu.' });
    return false;
  }

  const id = --tempId;
  const me = { id: s.me.id, name: s.me.name, avatar: s.me.avatar };
  inFlight += amount;
  useGame.setState((st) => ({
    balance: st.balance - amount,
    round: st.round && st.round.id === round.id ? { ...st.round, bets: [...st.round.bets, { id, roundId: round.id, user: me, color, amount }] } : st.round,
  }));
  play('bet', { rate: 0.95 + Math.random() * 0.1 });

  try {
    const res = await request<{ balance: number }>('bet', { color, amount });
    inFlight -= amount;
    useGame.setState({ balance: res.balance - inFlight });
    return true;
  } catch (e) {
    inFlight -= amount;
    useGame.setState((st) => ({
      balance: st.balance + amount,
      round: st.round ? { ...st.round, bets: st.round.bets.filter((b) => b.id !== id) } : st.round,
    }));
    useGame.getState().pushToast({ kind: 'error', text: (e as Error).message });
    return false;
  }
}
