import { createServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import type { Ack, ChatMessage, ClientToServer, Me, PublicUser, ServerToClient } from '@martinbet/shared';
import { env } from './env';
import { sql } from './db';
import { loadMe, verifyToken } from './auth';
import { BetError, Roulette } from './roulette';
import * as wallet from './wallet';
import { recentChat, sendChat } from './chat';
import * as mines from './mines';
import * as bj from './blackjack';
import * as plinko from './plinko';
import { Crash } from './crash';
import { BjTable } from './bjtable';
import { bjtStore, verify as bjtVerify } from './bjtable-db';
import { fetchDrand } from './drand';

interface SocketData {
  me: Me;
  chat: ChatMessage[];
}
type IO = Server<ClientToServer, ServerToClient, Record<string, never>, SocketData>;
type Sock = Socket<ClientToServer, ServerToClient, Record<string, never>, SocketData>;

const httpServer = createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'content-type': 'application/json' });
    res.end(JSON.stringify({ ok: true, online: online.size }));
    return;
  }
  res.writeHead(404).end();
});

const previewOrigin = /^https:\/\/[a-z0-9-]+-martinsil-projects\.vercel\.app$/;
const io: IO = new Server(httpServer, {
  cors: {
    origin: (origin, cb) => cb(null, !origin || env.ALLOWED_ORIGINS.includes(origin) || previewOrigin.test(origin)),
    credentials: true,
  },
  pingInterval: 20_000,
  pingTimeout: 20_000,
});

/** userId → number of open sockets */
const online = new Map<string, number>();
const isOnline = (id: string) => (online.get(id) ?? 0) > 0;
const broadcastOnline = () => io.emit('online', online.size);

const publicUser = (me: Me): PublicUser => ({ id: me.id, name: me.name, avatar: me.avatar });
const userRoom = (id: string) => `u:${id}`;

const roulette = new Roulette({
  newRound: (r) => io.emit('round:new', r),
  betting: (r) => io.emit('round:betting', r),
  waiting: (r) => io.emit('round:waiting', r),
  locked: (r) => io.emit('round:locked', r),
  bet: (b) => io.emit('round:bet', b),
  rolling: (r) => io.emit('round:rolling', r),
  finished: (r, balances) => {
    io.emit('round:finished', r);
    for (const [id, balance] of balances) io.to(userRoom(id)).emit('balance', balance);
  },
  balances: (balances) => {
    for (const [id, balance] of balances) io.to(userRoom(id)).emit('balance', balance);
  },
  notice: (msg) => io.emit('notice', msg),
});

const CRASH_ROOM = 'crash';
const crash = new Crash(
  {
    round: (r) => io.to(CRASH_ROOM).emit('crash:round', r),
    bet: (b) => io.to(CRASH_ROOM).emit('crash:bet', b),
    locked: (r) => io.to(CRASH_ROOM).emit('crash:locked', r),
    run: (r) => io.to(CRASH_ROOM).emit('crash:run', r),
    cashout: (r) => io.to(CRASH_ROOM).emit('crash:cashout', r),
    end: (r) => io.to(CRASH_ROOM).emit('crash:end', r),
    idle: () => io.to(CRASH_ROOM).emit('crash:idle'),
    balance: (userId, balance) => io.to(userRoom(userId)).emit('balance', balance),
    notice: (msg) => io.to(CRASH_ROOM).emit('notice', msg),
  },
  () => (io.sockets.adapter.rooms.get(CRASH_ROOM)?.size ?? 0) > 0,
);

const BJT_ROOM = 'bjt';
const bjt = new BjTable(bjtStore, (round) => fetchDrand(round, 20_000), {
  table: (t) => io.to(BJT_ROOM).emit('bjt:table', t),
  balance: (userId, balance) => io.to(userRoom(userId)).emit('balance', balance),
  notice: (msg) => io.to(BJT_ROOM).emit('notice', msg),
});

function errorText(e: unknown): string {
  if (e instanceof BetError || e instanceof wallet.UserError) return e.message;
  console.error(e);
  return 'Něco se pokazilo, zkus to znovu.';
}

/** Wraps a handler so it always answers with an Ack and never throws. */
function handle<T>(cb: unknown, fn: () => Promise<T>) {
  if (typeof cb !== 'function') return;
  const reply = cb as (r: Ack<T>) => void;
  fn().then(
    (data) => reply({ ok: true, data }),
    (e) => reply({ ok: false, error: errorText(e) }),
  );
}

io.use(async (socket, next) => {
  try {
    const token = (socket.handshake.auth as { token?: unknown }).token;
    if (typeof token !== 'string') return next(new Error('unauthorized'));
    const userId = await verifyToken(token);
    const me = await loadMe(userId);
    if (!me) return next(new Error('unauthorized'));
    if (me.status !== 'active') return next(new Error(me.status));
    socket.data.me = me;
    socket.data.chat = await recentChat().catch((e) => {
      console.error('[chat] history', e);
      return [];
    });
    next();
  } catch {
    next(new Error('unauthorized'));
  }
});

io.on('connection', (socket: Sock) => {
  const me = socket.data.me;
  const chat = socket.data.chat;
  socket.join(userRoom(me.id));
  online.set(me.id, (online.get(me.id) ?? 0) + 1);
  broadcastOnline();

  socket.emit('state', {
    round: roulette.view(),
    history: roulette.getHistory(),
    online: online.size,
    serverTime: Date.now(),
    me,
    chat,
  });

  const pushBalance = (balance: number) => io.to(userRoom(me.id)).except(socket.id).emit('balance', balance);
  socket.on('mines:state', (cb) => handle(cb, async () => mines.state(me.id)));
  socket.on('mines:start', (p, cb) =>
    handle(cb, async () => {
      const res = await mines.start(me.id, p ?? {});
      pushBalance(res.balance);
      return res;
    }),
  );
  socket.on('mines:reveal', (p, cb) =>
    handle(cb, async () => {
      const res = await mines.reveal(me.id, p?.tile);
      if ('balance' in res && typeof res.balance === 'number') pushBalance(res.balance);
      return res;
    }),
  );
  socket.on('mines:cashout', (cb) =>
    handle(cb, async () => {
      const res = await mines.cashout(me.id);
      pushBalance(res.balance);
      return res;
    }),
  );
  socket.on('mines:verify', (p, cb) => handle(cb, () => mines.verify(p?.id)));

  socket.on('bj:state', (cb) => handle(cb, async () => bj.state(me.id)));
  socket.on('bj:start', (p, cb) =>
    handle(cb, async () => {
      const res = await bj.start(me.id, p ?? {});
      if (typeof res.balance === 'number') pushBalance(res.balance);
      return res;
    }),
  );
  socket.on('bj:action', (p, cb) =>
    handle(cb, async () => {
      const res = await bj.action(me.id, p?.action);
      if (typeof res.balance === 'number') pushBalance(res.balance);
      return res;
    }),
  );
  socket.on('bj:verify', (p, cb) => handle(cb, () => bj.verify(p?.id)));

  socket.on('plinko:state', (cb) => handle(cb, async () => plinko.state(me.id)));
  socket.on('plinko:drop', (p, cb) =>
    handle(cb, async () => {
      const res = await plinko.drop(me.id, p ?? {});
      pushBalance(res.balance);
      return res;
    }),
  );
  socket.on('plinko:verify', (p, cb) => handle(cb, () => plinko.verify(p?.id)));

  socket.on('crash:join', (cb) =>
    handle(cb, async () => {
      await socket.join(CRASH_ROOM);
      crash.wake();
      return crash.state(me.id);
    }),
  );
  socket.on('crash:leave', () => void socket.leave(CRASH_ROOM));
  socket.on('crash:bet', (p, cb) =>
    handle(cb, async () => {
      const auto = p?.auto === null || p?.auto === undefined ? null : Number(p.auto);
      const res = await crash.placeBet(publicUser(me), Number(p?.amount), auto);
      pushBalance(res.balance);
      return res;
    }),
  );
  socket.on('crash:cashout', (cb) => handle(cb, () => crash.cashout(me.id)));
  socket.on('crash:verify', (p, cb) => handle(cb, () => crash.verify(p?.id)));

  socket.on('bjt:join', (cb) =>
    handle(cb, async () => {
      await socket.join(BJT_ROOM);
      bjt.join(me.id, socket.id);
      return bjt.state();
    }),
  );
  socket.on('bjt:leave', () => {
    void socket.leave(BJT_ROOM);
    bjt.part(me.id, socket.id);
  });
  socket.on('bjt:sit', (p, cb) => handle(cb, () => bjt.sit(publicUser(me), Number(p?.seat))));
  socket.on('bjt:unseat', (p, cb) => handle(cb, () => bjt.unseat(me.id, Number(p?.seat))));
  socket.on('bjt:bet', (p, cb) =>
    handle(cb, async () => {
      const res = await bjt.bet(publicUser(me), Number(p?.seat), Number(p?.amount));
      pushBalance(res.balance);
      return res;
    }),
  );
  socket.on('bjt:action', (p, cb) =>
    handle(cb, async () => {
      const res = await bjt.action(me.id, Number(p?.seat), p?.action);
      if (typeof res.balance === 'number') pushBalance(res.balance);
      return res;
    }),
  );
  socket.on('bjt:insurance', (p, cb) =>
    handle(cb, async () => {
      const res = await bjt.insurance(me.id, Number(p?.seat), p?.take === true);
      if (typeof res.balance === 'number') pushBalance(res.balance);
      return res;
    }),
  );
  socket.on('bjt:verify', (p, cb) => handle(cb, () => bjtVerify(p?.id)));

  socket.on('chat:send', (p, cb) =>
    handle(cb, async () => {
      const msg = await sendChat(publicUser(me), p?.body);
      io.emit('chat:message', msg);
      return msg;
    }),
  );

  socket.on('time', (cb) => typeof cb === 'function' && cb(Date.now()));

  socket.on('bet', (p, cb) =>
    handle(cb, async () => ({ balance: await roulette.placeBet(publicUser(me), p?.color, Number(p?.amount)) })),
  );

  socket.on('deposit', (p, cb) =>
    handle(cb, async () => {
      const res = await wallet.deposit(me.id, Number(p?.amount));
      io.to(userRoom(me.id)).emit('balance', res.balance);
      return res;
    }),
  );
  socket.on('deposit:limit', (cb) => handle(cb, () => wallet.depositLimit(me.id)));
  socket.on('ledger', (p, cb) => handle(cb, () => wallet.ledger(me.id, Number(p?.before) || undefined)));
  socket.on('stats', (cb) => handle(cb, () => wallet.stats(me.id)));
  socket.on('fair:round', (p, cb) => handle(cb, () => wallet.fairRound(Number(p?.id))));
  socket.on('fair:chains', (cb) => handle(cb, () => wallet.chains()));

  const requireAdmin = () => {
    if (me.role !== 'admin') throw new wallet.UserError('Jen pro admina.');
  };
  socket.on('admin:users', (cb) =>
    handle(cb, async () => {
      requireAdmin();
      return wallet.adminUsers(isOnline);
    }),
  );
  socket.on('admin:allowlist', (cb) =>
    handle(cb, async () => {
      requireAdmin();
      return wallet.allowlist();
    }),
  );
  socket.on('admin:allowlist:add', (p, cb) =>
    handle(cb, async () => {
      requireAdmin();
      return wallet.allowlistAdd(p ?? {});
    }),
  );
  socket.on('admin:allowlist:remove', (p, cb) =>
    handle(cb, async () => {
      requireAdmin();
      return wallet.allowlistRemove(p?.discordId);
    }),
  );
  socket.on('admin:update', (p, cb) =>
    handle(cb, async () => {
      requireAdmin();
      const user = await wallet.adminUpdate(me.id, p, isOnline);
      if (p.grant) io.to(userRoom(user.id)).emit('balance', user.balance);
      if (user.status !== 'active') io.in(userRoom(user.id)).disconnectSockets(true);
      return user;
    }),
  );

  socket.on('disconnect', () => {
    bjt.part(me.id, socket.id);
    const n = (online.get(me.id) ?? 1) - 1;
    if (n <= 0) online.delete(me.id);
    else online.set(me.id, n);
    broadcastOnline();
  });
});

async function main() {
  await sql`select 1`;
  await mines.restore();
  await bj.restore();
  await roulette.start();
  await crash.start();
  await bjt.recover();
  httpServer.listen(env.PORT, () => console.log(`[game] listening on :${env.PORT}`));
}

main().catch((e) => {
  console.error('[game] fatal', e);
  process.exit(1);
});

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.on(sig, () => {
    console.log(`[game] ${sig}, shutting down`);
    io.close();
    void sql.end({ timeout: 5 }).finally(() => process.exit(0));
  });
}
