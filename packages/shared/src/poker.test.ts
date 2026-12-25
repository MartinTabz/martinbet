import { describe, expect, it } from 'vitest';
import type { Card, Suit } from './blackjack';
import {
  evaluatePoker,
  pkAct,
  pkEndRound,
  pkNextStreet,
  pkOptions,
  pkPots,
  pkRunout,
  pkSettle,
  pkStart,
  pkWonByFold,
  pokerDeal,
  pokerDeck,
  type PkHand,
} from './poker';

const R: Record<string, number> = { A: 1, K: 13, Q: 12, J: 11, T: 10 };
/** "As Kd 9h" → cards */
const cs = (s: string): Card[] =>
  s.split(' ').map((t) => ({ rank: R[t[0]!] ?? Number(t[0]), suit: t[1] as Suit }));
const ev = (s: string) => evaluatePoker(cs(s));

describe('evaluatePoker', () => {
  it('finds every category', () => {
    expect(ev('As Ks Qs Js Ts 2d 3c').name).toBe('Královská postupka');
    expect(ev('9s Ks Qs Js Ts 2d 3c').name).toBe('Čistá postupka');
    expect(ev('As 2s 3s 4s 5s Kd Kc').name).toBe('Čistá postupka');
    expect(ev('7s 7d 7h 7c 2d 3c 9h').name).toBe('Čtveřice');
    expect(ev('7s 7d 7h 2c 2d 3c 9h').name).toBe('Full house');
    expect(ev('As 9s 7s 4s 2s Kd Kc').name).toBe('Barva');
    expect(ev('9d Ks Qs Jh Ts 2d 3c').name).toBe('Postupka');
    expect(ev('Ad 2s 3h 4c 5s Kd 9c').name).toBe('Postupka');
    expect(ev('7s 7d 7h 2c 9d 3c Kh').name).toBe('Trojice');
    expect(ev('7s 7d 2h 2c 9d 3c Kh').name).toBe('Dva páry');
    expect(ev('7s 7d 2h 4c 9d 3c Kh').name).toBe('Pár');
    expect(ev('7s 8d 2h 4c 9d 3c Kh').name).toBe('Nejvyšší karta');
  });

  it('orders categories', () => {
    const order = [
      '7s 8d 2h 4c 9d 3c Kh',
      '7s 7d 2h 4c 9d 3c Kh',
      '7s 7d 2h 2c 9d 3c Kh',
      '7s 7d 7h 2c 9d 3c Kh',
      'Ad 2s 3h 4c 5s Kd 9c',
      'As 9s 7s 4s 2s Kd Kc',
      '7s 7d 7h 2c 2d 3c 9h',
      '7s 7d 7h 7c 2d 3c 9h',
      'As 2s 3s 4s 5s Kd Kc',
      'As Ks Qs Js Ts 2d 3c',
    ].map((h) => ev(h).score);
    for (let i = 1; i < order.length; i++) expect(order[i]).toBeGreaterThan(order[i - 1]!);
  });

  it('compares kickers and ties', () => {
    expect(ev('As Ad Kh 9c 4d 3c 2h').score).toBeGreaterThan(ev('As Ad Qh 9c 4d 3c 2h').score);
    expect(ev('As Ad Kh 9c 4d 3c 2h').score).toBe(ev('Ac Ah Kd 9s 4h 3d 2c').score);
    // Board plays: both use the same 5 cards.
    expect(ev('2c 3d As Ks Qs Js 9h').score).toBe(ev('2h 4d As Ks Qs Js 9h').score);
    // Wheel loses to a 6-high straight.
    expect(ev('Ad 2s 3h 4c 5s Kd 9c').score).toBeLessThan(ev('6d 2s 3h 4c 5s Kd 9c').score);
    // Two pair: third pair cannot be the kicker beyond its high card.
    expect(ev('Ks Kd Qh Qc 2d 2c Ah').best.map((c) => c.rank)).toEqual([13, 13, 12, 12, 1]);
    // Full house from two trips takes the higher trips.
    expect(ev('7s 7d 7h 9c 9d 9h 2c').best.map((c) => c.rank)).toEqual([9, 9, 9, 7, 7]);
    // Higher flush wins.
    expect(ev('Ks 9s 7s 4s 2s Qd Qc').score).toBeGreaterThan(ev('Qs Js 9s 4s 2s Kd Kc').score);
  });
});

describe('pokerDeck', () => {
  it('is a deterministic permutation of 52 cards', async () => {
    const a = await pokerDeck('seed', 'ab'.repeat(32), 7);
    const b = await pokerDeck('seed', 'ab'.repeat(32), 7);
    const c = await pokerDeck('seed', 'ab'.repeat(32), 8);
    expect(a).toEqual(b);
    expect(a).not.toEqual(c);
    expect([...a].sort((x, y) => x - y)).toEqual(Array.from({ length: 52 }, (_, i) => i));
  });

  it('deals hole cards round by round, burns before board cards', () => {
    const deck = Array.from({ length: 52 }, (_, i) => i);
    const { hole, board } = pokerDeal(deck, 3);
    expect(hole.map((h) => h.map((c) => (c.suit === 's' ? c.rank - 1 : -1)))).toEqual([
      [0, 3],
      [1, 4],
      [2, 5],
    ]);
    // 6 = burn, 7–9 flop, 10 burn, 11 turn, 12 burn, 13 river
    expect(board.map((c) => c.rank - 1 + (c.suit === 'h' ? 13 : 0))).toEqual([7, 8, 9, 11, 13]);
  });
});

/** Plays actions by seat; throws on an illegal one. */
function act(h: PkHand, seat: number, type: 'fold' | 'check' | 'call' | 'raise' | 'allin', to?: number) {
  const r = pkAct(h, seat, { type, to });
  if ('error' in r) throw new Error(`${seat} ${type}: ${r.error}`);
  return r;
}

describe('betting', () => {
  it('posts blinds and orders action (3 players)', () => {
    const h = pkStart([{ seat: 0, stack: 1000 }, { seat: 1, stack: 1000 }, { seat: 2, stack: 1000 }], 6, 0, 5, 10);
    expect([h.sbSeat, h.bbSeat, h.toAct]).toEqual([1, 2, 0]);
    act(h, 0, 'call');
    act(h, 1, 'call');
    // BB has the option.
    expect(pkOptions(h)).toMatchObject({ canCheck: true, canRaise: true });
    act(h, 2, 'check');
    expect(h.toAct).toBeNull();
    pkEndRound(h);
    pkNextStreet(h);
    expect(h.toAct).toBe(1); // first after the button
  });

  it('heads-up: button is the small blind and acts first preflop, last after', () => {
    const h = pkStart([{ seat: 3, stack: 1000 }, { seat: 5, stack: 1000 }], 6, 5, 5, 10);
    expect([h.sbSeat, h.bbSeat, h.toAct]).toEqual([5, 3, 5]);
    act(h, 5, 'call');
    act(h, 3, 'check');
    pkEndRound(h);
    pkNextStreet(h);
    expect(h.toAct).toBe(3);
  });

  it('enforces the minimum raise and lets a short all-in not reopen betting', () => {
    const h = pkStart([{ seat: 0, stack: 1000 }, { seat: 1, stack: 1000 }, { seat: 2, stack: 150 }], 3, 2, 5, 10);
    // order: 0 (sb), 1 (bb), 2 (button)
    expect(h.toAct).toBe(2);
    expect(pkAct(h, 2, { type: 'raise', to: 15 })).toEqual({ error: 'Navýšení je moc malé.' });
    act(h, 2, 'raise', 100); // raise of 90
    act(h, 0, 'call');
    act(h, 1, 'call');
    pkEndRound(h);
    pkNextStreet(h);
    act(h, 0, 'raise', 30); // bet 30
    act(h, 1, 'call');
    act(h, 2, 'allin'); // 50 all-in: raise of 20 < 30 → not a full raise
    expect(h.toAct).toBe(0);
    expect(pkOptions(h)).toMatchObject({ toCall: 20, canRaise: false });
    expect(pkAct(h, 0, { type: 'raise', to: 200 })).toEqual({ error: 'Navýšit teď nemůžeš.' });
    act(h, 0, 'call');
    act(h, 1, 'call');
    expect(h.toAct).toBeNull();
  });

  it('a full raise after a short all-in reopens betting', () => {
    const h = pkStart([{ seat: 0, stack: 1000 }, { seat: 1, stack: 1000 }, { seat: 2, stack: 1000 }, { seat: 3, stack: 45 }], 4, 3, 5, 10);
    // order: 0 sb, 1 bb, 2, 3 button
    act(h, 2, 'raise', 40);
    act(h, 3, 'allin'); // 45: short
    act(h, 0, 'raise', 200); // full raise (155 ≥ 30)
    act(h, 1, 'fold');
    expect(h.toAct).toBe(2);
    expect(pkOptions(h)?.canRaise).toBe(true);
  });

  it('heads-up: no turn for the small blind when the big blind is all-in for no more', () => {
    for (const stack of [3, 5]) {
      const h = pkStart([{ seat: 0, stack: 1000 }, { seat: 1, stack }], 2, 0, 5, 10);
      expect(h.toAct).toBeNull();
      const { returned } = pkEndRound(h);
      expect(returned?.amount ?? 0).toBe(5 - stack);
    }
    // One chip above the small blind: there is something to call.
    const h = pkStart([{ seat: 0, stack: 1000 }, { seat: 1, stack: 6 }], 2, 0, 5, 10);
    expect(h.toAct).toBe(0);
  });

  it('a short big blind does not take the turn from a third player', () => {
    const h = pkStart([{ seat: 0, stack: 1000 }, { seat: 1, stack: 1000 }, { seat: 2, stack: 3 }], 3, 0, 5, 10);
    expect(h.toAct).toBe(0);
    act(h, 0, 'fold');
    // Left alone against 3 chips, with 5 already in.
    expect(h.toAct).toBeNull();
  });

  it('returns an uncalled bet and gives the pot to the last player', () => {
    const h = pkStart([{ seat: 0, stack: 1000 }, { seat: 1, stack: 1000 }, { seat: 2, stack: 1000 }], 3, 0, 5, 10);
    act(h, 0, 'raise', 300);
    act(h, 1, 'fold');
    act(h, 2, 'fold');
    expect(pkWonByFold(h)).toBe(true);
    const { returned } = pkEndRound(h);
    expect(returned).toEqual({ seat: 0, amount: 290 });
    const res = pkSettle(h, new Map(), []);
    expect(res.won.get(0)).toBe(25);
  });

  it('builds side pots and splits with the odd chip left of the button', () => {
    const h = pkStart([{ seat: 0, stack: 101 }, { seat: 1, stack: 301 }, { seat: 2, stack: 1001 }], 3, 2, 1, 2);
    // order: 0 sb, 1 bb, 2 button
    act(h, 2, 'raise', 1001);
    act(h, 0, 'allin');
    act(h, 1, 'allin');
    expect(h.toAct).toBeNull();
    expect(pkEndRound(h).returned).toEqual({ seat: 2, amount: 700 });
    expect(pkRunout(h)).toBe(true);
    expect(pkPots(h)).toEqual([
      { amount: 303, seats: [0, 1, 2] },
      { amount: 400, seats: [1, 2] },
    ]);
    // Everyone plays the royal flush on the board: everything is split.
    const board = cs('As Ks Qs Js Ts');
    const cards = new Map([
      [0, cs('2c 3d')],
      [1, cs('2d 3c')],
      [2, cs('4d 5c')],
    ]);
    const res = pkSettle(h, cards, board);
    expect(res.won.get(0)).toBe(101);
    expect(res.won.get(1)).toBe(301);
    expect(res.won.get(2)).toBe(301);
  });

  it('gives the odd chip to the first winner left of the button', () => {
    const h = pkStart([{ seat: 0, stack: 50 }, { seat: 1, stack: 50 }, { seat: 2, stack: 50 }], 3, 2, 1, 2);
    act(h, 2, 'call');
    act(h, 0, 'fold');
    act(h, 1, 'check');
    for (let s = 1; s <= 3; s++) {
      pkEndRound(h);
      pkNextStreet(h);
      act(h, 1, 'check');
      act(h, 2, 'check');
    }
    pkEndRound(h);
    const res = pkSettle(h, new Map([[1, cs('2c 3d')], [2, cs('2d 3c')], [0, cs('4c 4d')]]), cs('As Ks Qs Js Ts'));
    expect(res.pots).toEqual([{ amount: 5, seats: [1, 2], winners: [1, 2] }]);
    expect(res.won.get(1)).toBe(3);
    expect(res.won.get(2)).toBe(2);
    expect(res.evals.get(1)?.name).toBe('Královská postupka');
  });
});

describe('random hands keep the chips', () => {
  it('never creates or loses chips', () => {
    let rnd = 12345;
    const rand = () => ((rnd = (rnd * 1103515245 + 12345) % 2 ** 31) / 2 ** 31);
    const deck = Array.from({ length: 52 }, (_, i) => i);
    for (let game = 0; game < 4000; game++) {
      const n = 2 + Math.floor(rand() * 8);
      const seatCount = 9;
      const seatIds = [...Array(seatCount).keys()].sort(() => rand() - 0.5).slice(0, n);
      const seats = seatIds.map((seat) => ({ seat, stack: 1 + Math.floor(rand() * 3000) }));
      const total = seats.reduce((s, x) => s + x.stack, 0);
      const h = pkStart(seats, seatCount, seatIds[0]!, 5, 10);
      for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [deck[i], deck[j]] = [deck[j]!, deck[i]!];
      }
      const { hole, board } = pokerDeal(deck, h.players.length);
      const cards = new Map(h.players.map((p, i) => [p.seat, hole[i]!]));
      let shown = 0;
      for (;;) {
        let guard = 0;
        while (h.toAct !== null) {
          if (guard++ > 200) throw new Error('loop');
          const o = pkOptions(h)!;
          const x = rand();
          let r;
          if (x < 0.15) r = pkAct(h, h.toAct, { type: 'fold' });
          else if (x < 0.55) r = pkAct(h, h.toAct, { type: o.canCheck ? 'check' : 'call' });
          else if (x < 0.65) r = pkAct(h, h.toAct, { type: 'allin' });
          else if (o.canRaise) r = pkAct(h, h.toAct, { type: 'raise', to: o.minTo + Math.floor(rand() * (o.maxTo - o.minTo + 1)) });
          else r = pkAct(h, h.toAct, { type: o.canCheck ? 'check' : 'call' });
          if ('error' in r) throw new Error(r.error);
        }
        pkEndRound(h);
        if (pkWonByFold(h) || h.street === 3) break;
        pkNextStreet(h);
        shown = [3, 4, 5][h.street - 1]!;
      }
      const res = pkSettle(h, cards, pkWonByFold(h) ? board.slice(0, shown) : board);
      const after = h.players.reduce((s, p) => s + p.stack + (res.won.get(p.seat) ?? 0), 0);
      expect(after).toBe(total);
      for (const p of h.players) expect(p.stack).toBeGreaterThanOrEqual(0);
    }
  });
});
