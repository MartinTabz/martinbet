'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import clsx from 'clsx';
import { MessageCircle, SendHorizontal, X } from 'lucide-react';
import { CHAT_MAX_LENGTH } from '@martinbet/shared';
import { sendRoomChat, usePoker } from '@/lib/game/poker';
import { useGame } from '@/lib/game/store';
import { Avatar } from '@/components/ui/Avatar';

const time = (ms: number) => new Date(ms).toLocaleTimeString('cs-CZ', { hour: '2-digit', minute: '2-digit' });

/** Chat of one poker room (players and spectators). */
export function RoomChat({ onClose }: { onClose?: () => void }) {
  const messages = usePoker((s) => s.chat);
  const name = usePoker((s) => s.table?.config.name);
  const meId = useGame((s) => s.me?.id);
  const status = useGame((s) => s.status);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const stick = useRef(true);

  useLayoutEffect(() => {
    const el = list.current;
    if (el && stick.current) el.scrollTop = el.scrollHeight;
  }, [messages.length]);

  async function send(e: React.FormEvent) {
    e.preventDefault();
    const body = text.trim();
    if (!body || sending) return;
    setSending(true);
    if (await sendRoomChat(body)) {
      setText('');
      stick.current = true;
    }
    setSending(false);
  }

  return (
    <section className="flex size-full min-h-0 flex-col" aria-label="Chat místnosti">
      <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line px-3">
        <MessageCircle className="size-4 text-gold" />
        <h2 className="min-w-0 flex-1 truncate text-sm font-bold">Chat{name ? ` · ${name}` : ''}</h2>
        {onClose && (
          <button onClick={onClose} className="grid size-8 place-items-center rounded-lg text-muted hover:bg-raised hover:text-fg" aria-label="Zavřít chat">
            <X className="size-4" />
          </button>
        )}
      </header>
      <div
        ref={list}
        onScroll={(e) => {
          const el = e.currentTarget;
          stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 40;
        }}
        className="min-h-0 flex-1 space-y-2.5 overflow-y-auto px-3 py-3"
      >
        {messages.length === 0 && <p className="pt-6 text-center text-xs leading-relaxed text-dim">Tady se píše jen v téhle místnosti.</p>}
        {messages.map((m, i) => {
          const prev = messages[i - 1];
          const grouped = prev && prev.user.id === m.user.id && m.createdAt - prev.createdAt < 120_000;
          return (
            <div key={m.id} className={clsx('flex gap-2', grouped && '-mt-1.5')}>
              <div className="w-6 shrink-0">{!grouped && <Avatar src={m.user.avatar} name={m.user.name} className="size-6" />}</div>
              <div className="min-w-0 flex-1">
                {!grouped && (
                  <p className="flex items-baseline gap-2 text-xs">
                    <span className={clsx('truncate font-bold', m.user.id === meId ? 'text-gold-hi' : 'text-fg')}>{m.user.name}</span>
                    <span className="shrink-0 text-[10px] font-semibold text-dim">{time(m.createdAt)}</span>
                  </p>
                )}
                <p className="break-words text-[13px] leading-snug text-fg/85">{m.body}</p>
              </div>
            </div>
          );
        })}
      </div>
      <form onSubmit={send} className="flex shrink-0 items-center gap-1.5 border-t border-line p-2">
        <input
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={CHAT_MAX_LENGTH}
          placeholder="Napiš zprávu…"
          aria-label="Zpráva do chatu místnosti"
          disabled={status !== 'online'}
          className="h-9 min-w-0 flex-1 rounded-lg border border-line bg-card px-3 text-sm outline-none placeholder:text-dim focus:border-gold/60"
        />
        <button disabled={!text.trim() || sending || status !== 'online'} className="btn-gold grid size-9 shrink-0 place-items-center rounded-lg" aria-label="Odeslat">
          <SendHorizontal className="size-4" />
        </button>
      </form>
    </section>
  );
}
