'use client';

import { useEffect, useState } from 'react';
import clsx from 'clsx';
import { MessageCircle, X } from 'lucide-react';
import { CHAT_TTL_MS } from '@martinbet/shared';
import { useGame } from '@/lib/game/store';
import { play } from '@/lib/sound';
import { Chat } from './Chat';

const SEEN_KEY = 'mb:chat-seen';

function loadSeen(): number | null {
  try {
    const v = localStorage.getItem(SEEN_KEY);
    return v === null ? null : Number(v) || 0;
  } catch {
    return null;
  }
}
function saveSeen(id: number) {
  try {
    localStorage.setItem(SEEN_KEY, String(id));
  } catch {}
}

/**
 * Mobile chat: a bubble in the bottom-right corner that opens the chat as a window. Unread messages
 * (from others, newer than the last one seen on this device) show as a red badge. "Seen" is just the
 * id of the newest message remembered in this browser, so there is nothing to store on the server.
 * The ding for a new message is played by the socket for every message from someone else.
 */
export function ChatBubble() {
  const chat = useGame((s) => s.chat);
  const meId = useGame((s) => s.me?.id);
  const [open, setOpen] = useState(false);
  const [seen, setSeen] = useState<number | null>(null);
  const [ready, setReady] = useState(false);

  const lastId = chat.at(-1)?.id ?? 0;

  // First run on this device: everything already in the chat counts as read.
  useEffect(() => {
    if (ready || !meId) return;
    const stored = loadSeen();
    if (stored === null) saveSeen(lastId);
    setSeen(stored ?? lastId);
    setReady(true);
  }, [meId, lastId, ready]);

  // While the window is open, everything is read.
  useEffect(() => {
    if (!open || !ready || seen === lastId) return;
    setSeen(lastId);
    saveSeen(lastId);
  }, [open, ready, lastId, seen]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);

  const now = Date.now();
  const unread = ready && !open ? chat.filter((m) => m.id > (seen ?? 0) && m.user.id !== meId && now - m.createdAt < CHAT_TTL_MS).length : 0;

  return (
    <div className="lg:hidden">
      {open && (
        <div className="fixed inset-x-3 bottom-[5.5rem] z-30 flex h-[min(65dvh,32rem)] flex-col rounded-xl bg-panel shadow-[0_20px_50px_-12px_rgb(0_0_0/0.8)] motion-safe:animate-fade-up sm:left-auto sm:right-5 sm:w-96">
          <Chat onClose={() => setOpen(false)} className="bg-panel" />
        </div>
      )}

      <button
        type="button"
        onClick={() => {
          setOpen((o) => !o);
          play('ui');
        }}
        aria-label={open ? 'Zavřít chat' : unread ? `Otevřít chat, ${unread} nepřečtené` : 'Otevřít chat'}
        aria-expanded={open}
        className="btn-gold fixed bottom-4 right-4 z-30 grid size-14 place-items-center rounded-full shadow-[0_10px_30px_-8px_rgb(0_0_0/0.8),0_6px_20px_-8px_rgb(245_184_46/0.6)] sm:bottom-5 sm:right-5"
      >
        {open ? <X className="size-6" /> : <MessageCircle className="size-6" />}
        {unread > 0 && (
          <span
            key={unread}
            className={clsx(
              'absolute -right-0.5 -top-0.5 grid h-5 min-w-5 place-items-center rounded-full border-2 border-bg bg-red px-1 text-[11px] font-extrabold leading-none text-white motion-safe:animate-pop',
            )}
          >
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>
    </div>
  );
}
