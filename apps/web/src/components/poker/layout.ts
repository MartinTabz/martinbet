/**
 * Where seats sit around the oval table: slot 0 is bottom center, the others follow clockwise
 * (left side, top, right side). Returns percentages of the table box.
 */
export function seatSpot(slot: number, seats: number, radius = 1): { x: number; y: number; angle: number } {
  const angle = Math.PI / 2 + (slot / seats) * Math.PI * 2;
  return { x: 50 + 50 * radius * Math.cos(angle), y: 50 + 50 * radius * Math.sin(angle), angle };
}

/** Display slot of a seat: my seat is rotated to the bottom. */
export const slotOf = (seat: number, seats: number, mine: number | null) => (mine === null ? seat : (seat - mine + seats) % seats);

const whole = new Intl.NumberFormat('cs-CZ', { maximumFractionDigits: 0 });
const two = new Intl.NumberFormat('cs-CZ', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

/** Chip amounts: "182" or "182,40" (never "182,4"). */
export const chips = (cents: number) => (cents % 100 === 0 ? whole.format(cents / 100) : two.format(cents / 100));
