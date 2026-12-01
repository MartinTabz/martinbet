'use client';

import { useEffect } from 'react';
import { diceMultiplierX, dicePayout, diceRoll, diceWinCount, diceWins, sha256Hex } from '@martinbet/shared';
import { useGame } from '@/lib/game/store';
import { initSound } from '@/lib/sound';
import { Dice } from '@/components/dice/Dice';

let id = 1000;

export function Preview() {
  useEffect(() => {
    initSound();
    useGame.setState({
      status: 'online',
      me: { id: 'u0', name: 'Martin Šíl', avatar: null, role: 'admin', status: 'active', balance: 4_730_00, balanceCzk: 0 },
      balance: 4_730_00,
    });
  }, []);

  return (
    <Dice
      send={async ({ bet, side, target, clientSeed }) => {
        await new Promise((r) => setTimeout(r, 60));
        const balance = useGame.getState().balance;
        if (bet > balance) throw new Error('Nemáš dost Martinů.');
        const serverSeed = crypto.randomUUID();
        const roll = await diceRoll(serverSeed, clientSeed);
        const multiplierX = diceMultiplierX(diceWinCount(target, side));
        const win = diceWins(roll, target, side);
        const payout = win ? dicePayout(bet, multiplierX) : 0;
        return {
          bet: { id: ++id, bet, side, target, roll, win, multiplierX, payout, serverSeed, seedHash: await sha256Hex(serverSeed), clientSeed },
          balance: balance - bet + payout,
          nextSeedHash: '',
        };
      }}
    />
  );
}
