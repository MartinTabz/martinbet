import { notFound } from 'next/navigation';
import type { AdminUser } from '@martinbet/shared';
import { Admin } from '@/app/(app)/admin/Admin';

const day = (d: number) => new Date(Date.UTC(2026, 10, d)).toISOString();
// A tall, narrow image: avatars must stay round, never squeezed.
const tall = `data:image/svg+xml,${encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="40" height="120"><rect width="40" height="120" fill="#4a7"/><rect y="40" width="40" height="40" fill="#fd6"/></svg>')}`;

const USERS: AdminUser[] = [
  { id: 'p', name: 'Nový Kamarád', avatar: null, discordId: '991122334455667788', role: 'player', status: 'pending', balance: 0, balanceCzk: 0, createdAt: day(30), online: true },
  { id: 'a', name: 'Tabz', avatar: tall, discordId: '1400499245474648146', role: 'player', status: 'active', balance: 983109, balanceCzk: 0, createdAt: day(29), online: false },
  { id: 'b', name: 'STEVEN', avatar: null, discordId: '1500499245474648146', role: 'player', status: 'active', balance: 70696042, balanceCzk: 25000, createdAt: day(29), online: true },
  { id: 'c', name: 'Lex s hodně dlouhým jménem na Discordu', avatar: tall, discordId: '1382761674490118194', role: 'admin', status: 'active', balance: 9836388, balanceCzk: 0, createdAt: day(29), online: false },
  { id: 'd', name: 'Zabanovaný', avatar: null, discordId: '435862888767291402', role: 'player', status: 'banned', balance: 1200, balanceCzk: 0, createdAt: day(28), online: false },
  { id: 'me', name: 'Martin Š', avatar: null, discordId: '345521602542436352', role: 'admin', status: 'active', balance: 2033782, balanceCzk: 100000, createdAt: day(29), online: true },
];

// Development-only mock of the admin user table (no login, no game server).
export default function Page() {
  if (process.env.NODE_ENV !== 'development') notFound();
  return (
    <main className="mx-auto w-full max-w-6xl px-3 py-5 sm:px-6 sm:py-8">
      <Admin selfId="me" preview={USERS} />
    </main>
  );
}
