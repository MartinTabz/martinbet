'use client';

import { useEffect, useState } from 'react';
import { serverNow } from './store';

/** Server time, re-rendered every `ms` while `active`. */
export function useServerNow(active: boolean, ms = 50) {
  const [now, setNow] = useState(() => serverNow());
  useEffect(() => {
    if (!active) return;
    const id = setInterval(() => setNow(serverNow()), ms);
    return () => clearInterval(id);
  }, [active, ms]);
  return now;
}
