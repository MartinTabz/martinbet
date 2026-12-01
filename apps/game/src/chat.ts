import { CHAT_MAX_LENGTH, type ChatMessage, type PublicUser } from '@martinbet/shared';
import { sql } from './db';
import { UserError } from './wallet';

type Row = { id: number; body: string; created_at: Date; user_id: string; username: string; avatar_url: string | null };

const toMessage = (r: Row): ChatMessage => ({
  id: r.id,
  body: r.body,
  createdAt: r.created_at.getTime(),
  user: { id: r.user_id, name: r.username, avatar: r.avatar_url },
});

/** Last 50 messages from the past 12 hours, oldest first. `room` = a poker room's chat, none = the global chat. */
export async function recentChat(room: string | null = null): Promise<ChatMessage[]> {
  const rows = await sql<Row[]>`
    select m.id, m.body, m.created_at, m.user_id, p.username, p.avatar_url
    from public.chat_messages m join public.profiles p on p.id = m.user_id
    where m.created_at > now() - interval '12 hours' and ${room === null ? sql`m.room is null` : sql`m.room = ${room}`}
    order by m.id desc limit 50`;
  return rows.reverse().map(toMessage);
}

const lastSent = new Map<string, number>();

export async function sendChat(user: PublicUser, raw: unknown, room: string | null = null): Promise<ChatMessage> {
  const body = String(raw ?? '').replace(/\s+/g, ' ').trim();
  if (!body) throw new UserError('Zpráva je prázdná.');
  if (body.length > CHAT_MAX_LENGTH) throw new UserError(`Zpráva může mít nejvýš ${CHAT_MAX_LENGTH} znaků.`);
  const now = Date.now();
  if (now - (lastSent.get(user.id) ?? 0) < 800) throw new UserError('Píšeš moc rychle.');
  lastSent.set(user.id, now);
  const [row] = await sql<{ id: number; created_at: Date }[]>`
    insert into public.chat_messages (user_id, body, room) values (${user.id}, ${body}, ${room}) returning id, created_at`;
  return { id: row!.id, body, createdAt: row!.created_at.getTime(), user };
}
