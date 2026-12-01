import { CENTS } from './constants';

const fmt2 = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const fmtShort = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
const plural = new Intl.PluralRules('cs-CZ');

/** 34756 → "347,56" */
export function formatMartin(cents: number): string {
  return fmt2.format(cents / CENTS);
}

/** 34700 → "347", 34756 → "347,56" */
export function formatMartinShort(cents: number): string {
  return fmtShort.format(cents / CENTS);
}

/** Czech form of the word for the amount: 1 Martin, 2–4 Martinové, 5+ Martinů, 1,5 Martinu. */
export function martinWord(cents: number): string {
  if (cents % CENTS !== 0) return 'Martinu';
  switch (plural.select(Math.abs(cents / CENTS))) {
    case 'one':
      return 'Martin';
    case 'few':
      return 'Martinové';
    default:
      return 'Martinů';
  }
}

/** 34700 → "347 Martinů" */
export function martins(cents: number): string {
  return `${formatMartinShort(cents)} ${martinWord(cents)}`;
}

/** Parses user input like "12", "12,5", "1 000.25" into cents. Returns null when invalid. */
export function parseMartin(input: string): number | null {
  const s = input.replace(/[\s ]/g, '').replace(',', '.');
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const [whole = '0', frac = ''] = s.split('.');
  const cents = Number(whole) * CENTS + Number(frac.padEnd(2, '0'));
  return Number.isSafeInteger(cents) ? cents : null;
}

/** cents → string suitable for an input field ("12,50"). */
export function toInput(cents: number): string {
  const whole = Math.floor(cents / CENTS);
  const frac = cents % CENTS;
  return frac === 0 ? String(whole) : `${whole},${String(frac).padStart(2, '0')}`;
}

export type Currency = 'martin' | 'czk';

/** 34700 → "347 Kč", 34756 → "347,56 Kč" */
export function czk(cents: number): string {
  return `${formatMartinShort(cents)} Kč`;
}

/** Amount with the word of its currency. */
export function money(cents: number, currency: Currency): string {
  return currency === 'czk' ? czk(cents) : martins(cents);
}

/** "Martinů" / "Kč" – for messages like "Nemáš dost …". */
export const currencyName = (currency: Currency) => (currency === 'czk' ? 'Kč' : 'Martinů');
