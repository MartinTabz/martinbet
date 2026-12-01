'use client';

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { SendHorizontal, MessageCircle, X } from 'lucide-react';
import { CHAT_MAX_LENGTH, CHAT_TTL_MS, type ChatMessage } from '@martinbet/shared';
import { request } from '@/lib/game/socket';
import { useGame } from '@/lib/game/store';
import { Avatar } from '@/components/ui/Avatar';
import { play } from '@/lib/sound';

const time = (ms: number) => new Date(ms).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });

/** Room chat. `onClose` adds a close button (the floating chat on mobile). */
export function Chat({ onClose, className }: { onClose?: () => void; className?: string }) {
  const all = useGame((s) => s.chat) ?? [];
  const meId = useGame((s) => s.me?.id);
  const online = useGame((s) => s.online);
  const status = useGame((s) => s.status);
  const pushToast = useGame((s) => s.pushToast);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [now, setNow] = useState(() => Date.now());
  const list = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  // Messages older than 12 hours disappear (the database deletes them too).
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(id);
  }, []);
  const messages = all.filter((m) => now - m.createdAt < CHAT_TTL_MS);

  // Stay at the bottom unless the user scrolled up to read.
  useLayoutEffect(() => {
    const el = list.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    try {
      await request<ChatMessage>('chat:send', { body });
      setText('');
      stick.current = true;
      play('send');
    } catch (err) {
      pushToast({ kind: 'error', text: (err as Error).message });
    } finally {
      setSending(false);
    }
  }

  return (
    <section className={clsx('flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border border-line bg-bg/60', className)} aria-label="Chat">
      <header className="flex items-center justify-between border-b border-line px-3 py-2.5">
        <h2 className="flex items-center gap-2 text-sm font-bold">
          <MessageCircle className="size-4 text-gold" /> Chat
        </h2>
        <span className="flex items-center gap-1.5 text-xs font-semibold text-muted">
          <span className={clsx('size-2 rounded-full', status === 'online' ? 'bg-green' : status === 'connecting' ? 'bg-gold' : 'bg-red')} />
          {status === 'online' ? `${online} online` : status === 'connecting' ? 'Připojuji…' : 'Odpojeno'}
          {onClose && (
            <button
              type="button"
              onClick={onClose}
              aria-label="Zavřít chat"
              className="-my-1 -mr-1.5 ml-1.5 grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-raised hover:text-fg"
            >
              <X className="size-4" />
            </button>
          )}
        </span>
      </header>

      <div
        ref={list}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
        className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 py-3"
      >
        {messages.length === 0 && (
          <p className="pt-6 text-center text-xs leading-relaxed text-dim">
            Zatím ticho. Napiš první zprávu.
            <br />
            Zprávy mizí po 12 hodinách.
          </p>
        )}
        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const grouped = prev && prev.user.id === m.user.id && m.createdAt - prev.createdAt < 120_000;
          const mine = m.user.id === meId;
          return (
            <div key={m.id} className={clsx('flex gap-2', grouped && '-mt-1.5')}>
              <div className="w-6 shrink-0">{!grouped && <Avatar src={m.user.avatar} name={m.user.name} className="size-6" />}</div>
              <div className="min-w-0 flex-1">
                {!grouped && (
                  <p className="flex items-baseline gap-2 text-xs">
                    <span className={clsx('truncate font-bold', mine ? 'text-gold-hi' : 'text-fg')}>{m.user.name}</span>
                    <span className="shrink-0 text-[10px] font-semibold text-dim">{time(m.createdAt)}</span>
                  </p>
                )}
                <p className="break-words text-[13px] leading-snug text-fg/85">{m.body}</p>
              </div>
            </div>
          );
        })}
      </div>

      <form onSubmit={send} className="flex items-center gap-1.5 border-t border-line p-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={CHAT_MAX_LENGTH}
          placeholder="Napiš zprávu…"
          aria-label="Zpráva do chatu"
          disabled={status !== 'online'}
          className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-card px-3 text-sm outline-none placeholder:text-dim focus:border-gold/60"
        />
        <button
          disabled={!text.trim() || sending || status !== 'online'}
          className="btn-gold grid size-9 shrink-0 place-items-center rounded-lg"
          aria-label="Odeslat"
        >
          <SendHorizontal className="size-4" />
        </button>
      </form>
    </section>
  );
}
