'use client';

import { useEffect } from 'react';
import { colorOf } from '@martinbet/shared';
import { useGame } from '@/lib/game/store';
import { AppShell } from '@/components/shell/AppShell';
import { play } from '@/lib/sound';
import { Roulette } from '@/components/roulette/Roulette';

const NAMES = ['Martin Šíl', 'Steven', 'Maty', 'Alex', 'Dominik', 'Vlad'];
const LINES = ['jdu all in na zelenou 🍀', 'zase černá…', 'kdo vyhrál těch 2400?', 'Pepa je borec', 'dneska to sype', 'ještě jedno kolo a jdu spát', 'GG', 'tohle je lepší než CSGOEmpire xd'];

export function ShellPreview() {
  useEffect(() => {
    const t = setTimeout(() => {
      const now = Date.now();
      // ?b=123456789 sets the balance in hundredths (to try long amounts in the top bar).
      const b = Number(new URLSearchParams(window.location.search).get('b')) || 4_730_00;
      useGame.setState({
        status: 'online',
        me: { id: 'u0', name: NAMES[0]!, avatar: null, role: 'admin', status: 'active', balance: b, balanceCzk: 0 },
        balance: b,
        online: 6,
        history: Array.from({ length: 40 }, (_, i) => ({ id: i + 1, number: (i * 7 + 3) % 15, color: colorOf((i * 7 + 3) % 15) })),
        round: { id: 41, phase: 'waiting', seedHash: 'a'.repeat(64), drandRound: null, bettingEndsAt: null, bets: [], roll: null },
        chat: LINES.map((body, i) => ({ id: i + 1, body, createdAt: now - (LINES.length - i) * 95_000, user: { id: `u${i % 6}`, name: NAMES[i % 6]!, avatar: null } })),
      });
    }, 300);
    // ?zpravy=1 – a message from someone else every 4 s (to try the unread badge).
    let n = 100;
    const chatTimer = new URLSearchParams(window.location.search).get('zpravy')
      ? setInterval(() => {
          n += 1;
          const i = 1 + (n % 5);
          useGame.setState((s) => ({ chat: [...s.chat, { id: n, body: LINES[n % LINES.length]!, createdAt: Date.now(), user: { id: `u${i}`, name: NAMES[i]!, avatar: null } }] }));
          play('chat');
        }, 4000)
      : null;
    return () => {
      clearTimeout(t);
      if (chatTimer) clearInterval(chatTimer);
    };
  }, []);
  return (
    <AppShell name="Martin Šíl" avatar={null} isAdmin>
      <Roulette />
    </AppShell>
  );
}
