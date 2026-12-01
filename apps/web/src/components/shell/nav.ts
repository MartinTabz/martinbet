import { PlinkoIcon } from '@/components/plinko/PlinkoIcon';
import { CircleDot, Bomb, Spade, Wallet, ShieldCheck, User, Crown, TrendingUp, Users, Club, Dices } from 'lucide-react';

export const NAV = [
  { href: '/', label: 'Ruleta', icon: CircleDot },
  { href: '/crash', label: 'Crash', icon: TrendingUp },
  { href: '/mines', label: 'Miny', icon: Bomb },
  { href: '/blackjack', label: 'Blackjack', icon: Spade },
  { href: '/blackjack-stul', label: 'Blackjack stůl', icon: Users },
  { href: '/poker', label: 'Poker', icon: Club },
  { href: '/plinko', label: 'Plinko', icon: PlinkoIcon },
  { href: '/kostky', label: 'Kostky', icon: Dices },
] as const;

export const NAV_ACCOUNT = [
  { href: '/vklad', label: 'Vklad', icon: Wallet },
  { href: '/profil', label: 'Profil a historie', icon: User },
  { href: '/ferovost', label: 'Férovost', icon: ShieldCheck },
] as const;

export const NAV_ADMIN = { href: '/admin', label: 'Admin', icon: Crown } as const;
