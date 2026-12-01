'use client';

import { useEffect } from 'react';
import { colorOf } from '@martinbet/shared';
import { useGame } from '@/lib/game/store';
import { AppShell } from '@/components/shell/AppShell';
import { Roulette } from '@/components/roulette/Roulette';

const NAMES = ['Martin Šíl', 'Steven', 'Maty', 'Alex', 'Dominik', 'Vlad'];
const LINES = ['jdu all in na zelenou 🍀', 'zase černá…', 'kdo vyhrál těch 2400?', 'Pepa je borec', 'dneska to sype', 'ještě jedno kolo a jdu spát', 'GG', 'tohle je lepší než CSGOEmpire xd'];

export function ShellPreview() {
  useEffect(() => {
    const t = setTimeout(() => {
      const now = Date.now();
      useGame.setState({
        status: 'online',
        me: { id: 'u0', name: NAMES[0]!, avatar: null, role: 'admin', status: 'active', balance: 4_730_00, balanceCzk: 0 },
        balance: 4_730_00,
        online: 6,
        history: Array.from({ length: 40 }, (_, i) => ({ id: i + 1, number: (i * 7 + 3) % 15, color: colorOf((i * 7 + 3) % 15) })),
        round: { id: 41, phase: 'waiting', seedHash: 'a'.repeat(64), drandRound: null, bettingEndsAt: null, bets: [], roll: null },
        chat: LINES.map((body, i) => ({ id: i + 1, body, createdAt: now - (LINES.length - i) * 95_000, user: { id: `u${i % 6}`, name: NAMES[i % 6]!, avatar: null } })),
      });
    }, 300);
    return () => clearTimeout(t);
  }, []);
  return (
    <AppShell name="Martin Šíl" avatar={null} isAdmin>
      <Roulette />
    </AppShell>
  );
}
