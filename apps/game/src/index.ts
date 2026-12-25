import { createServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import type { ChatMessage, ClientToServer, Me, PublicUser, ServerToClient } from '@martinbet/shared';
import { env } from './env';
import { sql } from './db';
import { handle } from './ack';
import { loadMe, verifyToken } from './auth';
import { UserError } from './errors';
import { toId } from './ids';
import { retry, sleep } from './retry';
import { Roulette } from './roulette';
import * as wallet from './wallet';
import { recentChat, sendChat } from './chat';
import * as mines from './mines';
import * as bj from './blackjack';
import * as plinko from './plinko';
import * as dice from './dice';
import { Crash } from './crash';
import { BjTable } from './bjtable';
import { bjtStore, verify as bjtVerify } from './bjtable-db';
import { fetchDrand } from './drand';
import { PokerRooms, PokerTable } from './poker';
import { cancelOpenHands, closeTable, createTable, loadTables, pokerStore, verify as pokerVerify } from './poker-db';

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

/** Sends the player's pages what he really has, as soon as the database answers. */
const resendBalances = (userId: string) =>
  void retry(() => wallet.standing(userId), 6, 1000)
    .then((now) => {
      if (!now) return;
      io.to(userRoom(userId)).emit('balance', now.balance);
      io.to(userRoom(userId)).emit('balanceCzk', now.balanceCzk);
    })
    .catch((e) => console.error('[balance]', userId, e));

/**
 * `handle` for everything that moves the money of `userId`. When the database fails, the change may be
 * written although its answer got lost: the player must not repeat it blindly and needs to see his real balance.
 */
const handleMoney = <T>(userId: unknown, cb: unknown, fn: () => Promise<T>) =>
  handle(cb, async () => {
    try {
      return await fn();
    } catch (e) {
      if (e instanceof UserError) throw e;
      console.error('[money]', userId, e);
      if (typeof userId === 'string') resendBalances(userId);
      throw new UserError('Něco se pokazilo. Než to zkusíš znovu, podívej se na zůstatek.');
    }
  });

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

const POKER_LOBBY = 'poker-lobby';
const pokerRoom = (id: number) => `poker:${id}`;
let lobbyTimer: NodeJS.Timeout | null = null;
/** Lobby updates at most every 300 ms. */
const pushLobby = () => {
  lobbyTimer ??= setTimeout(() => {
    lobbyTimer = null;
    io.to(POKER_LOBBY).emit('poker:rooms', poker.rooms());
  }, 300);
};
const poker: PokerRooms = new PokerRooms(
  (id, config, seated) =>
    new PokerTable(
      id,
      config,
      pokerStore,
      (round) => fetchDrand(round, 20_000),
      {
        table: (v) => io.to(pokerRoom(id)).emit('poker:table', v),
        hole: (userId, hole) => io.to(userRoom(userId)).emit('poker:hole', hole),
        balance: (userId, currency, balance) => io.to(userRoom(userId)).emit(currency === 'czk' ? 'balanceCzk' : 'balance', balance),
        notice: (msg) => io.to(pokerRoom(id)).emit('notice', msg),
        lobby: pushLobby,
        closed: (tableId) => {
          poker.remove(tableId);
          pushLobby();
        },
      },
      seated,
    ),
);

io.use(async (socket, next) => {
  const token = (socket.handshake.auth as { token?: unknown }).token;
  if (typeof token !== 'string') return next(new Error('unauthorized'));
  try {
    const userId = await verifyToken(token);
    const me = userId === null ? null : await loadMe(userId);
    if (!me) return next(new Error('unauthorized'));
    if (me.status !== 'active') return next(new Error(me.status));
    socket.data.me = me;
    socket.data.chat = await recentChat().catch((e) => {
      console.error('[chat] history', e);
      return [];
    });
    next();
  } catch (e) {
    // The database or the public keys are out of reach. The login is fine, so the browser must not be sent to /login.
    console.error('[auth] handshake', e);
    // Closing the connection makes socket.io in the browser try again by itself (a refusal would not, and tabs that
    // were opened before 'unavailable' existed would stay offline). The pause keeps it from trying all the time.
    await sleep(2000);
    socket.conn.close();
    next(new Error('unavailable'));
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
  // A payout or a ban that came between the handshake and joining the room did not reach this socket.
  void wallet
    .standing(me.id)
    .then((now) => {
      if (now?.status !== 'active') return void socket.disconnect(true);
      socket.emit('balance', now.balance);
      socket.emit('balanceCzk', now.balanceCzk);
    })
    .catch((e) => console.error('[balance]', me.id, e));

  const pushBalance = (balance: number) => io.to(userRoom(me.id)).except(socket.id).emit('balance', balance);
  socket.on('mines:state', (cb) => handle(cb, async () => mines.state(me.id)));
  socket.on('mines:start', (p, cb) =>
    handleMoney(me.id, cb, async () => {
      const res = await mines.start(me.id, p ?? {});
      pushBalance(res.balance);
      return res;
    }),
  );
  socket.on('mines:reveal', (p, cb) =>
    handleMoney(me.id, cb, async () => {
      const res = await mines.reveal(me.id, p?.tile);
      if ('balance' in res && typeof res.balance === 'number') pushBalance(res.balance);
      return res;
    }),
  );
  socket.on('mines:cashout', (cb) =>
    handleMoney(me.id, cb, async () => {
      const res = await mines.cashout(me.id);
      pushBalance(res.balance);
      return res;
    }),
  );
  socket.on('mines:verify', (p, cb) => handle(cb, () => mines.verify(p?.id)));

  socket.on('bj:state', (cb) => handle(cb, async () => bj.state(me.id)));
  socket.on('bj:start', (p, cb) =>
    handleMoney(me.id, cb, async () => {
      const res = await bj.start(me.id, p ?? {});
      if (typeof res.balance === 'number') pushBalance(res.balance);
      return res;
    }),
  );
  socket.on('bj:action', (p, cb) =>
    handleMoney(me.id, cb, async () => {
      const res = await bj.action(me.id, p?.action);
      if (typeof res.balance === 'number') pushBalance(res.balance);
      return res;
    }),
  );
  socket.on('bj:verify', (p, cb) => handle(cb, () => bj.verify(p?.id)));

  socket.on('plinko:state', (cb) => handle(cb, async () => plinko.state(me.id)));
  socket.on('plinko:drop', (p, cb) =>
    handleMoney(me.id, cb, async () => {
      const res = await plinko.drop(me.id, p ?? {});
      pushBalance(res.balance);
      return res;
    }),
  );
  socket.on('plinko:verify', (p, cb) => handle(cb, () => plinko.verify(p?.id)));

  socket.on('dice:state', (cb) => handle(cb, async () => dice.state(me.id)));
  socket.on('dice:bet', (p, cb) =>
    handleMoney(me.id, cb, async () => {
      const res = await dice.bet(me.id, p ?? {});
      pushBalance(res.balance);
      return res;
    }),
  );
  socket.on('dice:verify', (p, cb) => handle(cb, () => dice.verify(p?.id)));

  socket.on('crash:join', (cb) =>
    handle(cb, async () => {
      await socket.join(CRASH_ROOM);
      crash.wake();
      return crash.state(me.id);
    }),
  );
  socket.on('crash:leave', () => void socket.leave(CRASH_ROOM));
  socket.on('crash:bet', (p, cb) =>
    handleMoney(me.id, cb, async () => {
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
    handleMoney(me.id, cb, async () => {
      const res = await bjt.bet(publicUser(me), Number(p?.seat), Number(p?.amount));
      pushBalance(res.balance);
      return res;
    }),
  );
  socket.on('bjt:action', (p, cb) =>
    handleMoney(me.id, cb, async () => {
      const res = await bjt.action(me.id, Number(p?.seat), p?.action, p?.deadline);
      if (typeof res.balance === 'number') pushBalance(res.balance);
      return res;
    }),
  );
  socket.on('bjt:insurance', (p, cb) =>
    handleMoney(me.id, cb, async () => {
      const res = await bjt.insurance(me.id, Number(p?.seat), p?.take === true);
      if (typeof res.balance === 'number') pushBalance(res.balance);
      return res;
    }),
  );
  socket.on('bjt:verify', (p, cb) => handle(cb, () => bjtVerify(p?.id)));

  socket.on('poker:lobby', (cb) =>
    handle(cb, async () => {
      await socket.join(POKER_LOBBY);
      return poker.rooms();
    }),
  );
  socket.on('poker:lobby:leave', () => void socket.leave(POKER_LOBBY));
  socket.on('poker:join', (p, cb) =>
    handle(cb, async () => {
      const t = poker.get(p?.tableId);
      await socket.join(pokerRoom(t.id));
      t.join(me.id, socket.id);
      const chat = await recentChat(pokerRoom(t.id)).catch((e) => {
        console.error('[chat] room history', e);
        return [];
      });
      return { table: t.view(), hole: t.holeOf(me.id), chat, serverTime: Date.now() };
    }),
  );
  socket.on('poker:leave', (p) => {
    const t = poker.find(p?.tableId);
    if (!t) return;
    void socket.leave(pokerRoom(t.id));
    t.part(me.id, socket.id);
  });
  socket.on('poker:sit', (p, cb) =>
    handleMoney(me.id, cb, async () => {
      const t = poker.get(p?.tableId);
      const res = await t.sit(publicUser(me), Number(p?.seat), Number(p?.buyIn));
      io.to(userRoom(me.id)).except(socket.id).emit(t.config.currency === 'czk' ? 'balanceCzk' : 'balance', res.balance);
      return res;
    }),
  );
  socket.on('poker:topup', (p, cb) =>
    handleMoney(me.id, cb, async () => {
      const t = poker.get(p?.tableId);
      const res = await t.topUp(me.id, Number(p?.amount));
      io.to(userRoom(me.id)).except(socket.id).emit(t.config.currency === 'czk' ? 'balanceCzk' : 'balance', res.balance);
      return res;
    }),
  );
  socket.on('poker:stand', (p, cb) => handleMoney(me.id, cb, async () => poker.get(p?.tableId).stand(me.id)));
  socket.on('poker:sitout', (p, cb) => handle(cb, () => poker.get(p?.tableId).sitOut(me.id, p?.out === true)));
  socket.on('poker:act', (p, cb) => handle(cb, () => poker.get(p?.tableId).act(me.id, p?.action, p?.to, p?.deadline)));
  socket.on('poker:chat', (p, cb) =>
    handle(cb, async () => {
      const t = poker.get(p?.tableId);
      const message = await sendChat(publicUser(me), p?.body, pokerRoom(t.id));
      io.to(pokerRoom(t.id)).emit('poker:chat', { tableId: t.id, message });
      return message;
    }),
  );
  socket.on('poker:verify', (p, cb) => handle(cb, () => pokerVerify(p?.id)));
  socket.on('poker:create', (p, cb) =>
    handle(cb, async () => {
      await wallet.requireAdmin(me.id);
      const { id, config } = await createTable(p, me.id);
      const t = poker.add(id, config);
      pushLobby();
      return t.room();
    }),
  );
  socket.on('poker:close', (p, cb) =>
    handle(cb, async () => {
      await wallet.requireAdmin(me.id);
      const t = poker.get(p?.tableId);
      await closeTable(t.id);
      await t.close();
      pushLobby();
      return null;
    }),
  );

  socket.on('chat:send', (p, cb) =>
    handle(cb, async () => {
      const msg = await sendChat(publicUser(me), p?.body);
      io.emit('chat:message', msg);
      return msg;
    }),
  );

  socket.on('time', (cb) => typeof cb === 'function' && cb(Date.now()));

  socket.on('bet', (p, cb) =>
    handleMoney(me.id, cb, async () => {
      const balance = await roulette.placeBet(publicUser(me), p?.color, Number(p?.amount));
      pushBalance(balance);
      return { balance };
    }),
  );

  socket.on('deposit', (p, cb) =>
    handleMoney(me.id, cb, async () => {
      const res = await wallet.deposit(me.id, Number(p?.amount));
      io.to(userRoom(me.id)).emit('balance', res.balance);
      return res;
    }),
  );
  socket.on('deposit:limit', (cb) => handle(cb, () => wallet.depositLimit(me.id)));
  socket.on('ledger', (p, cb) => handle(cb, () => wallet.ledger(me.id, toId(p?.before) || undefined)));
  socket.on('stats', (cb) => handle(cb, () => wallet.stats(me.id)));
  socket.on('fair:round', (p, cb) => handle(cb, () => wallet.fairRound(p?.id)));
  socket.on('fair:chains', (cb) => handle(cb, () => wallet.chains()));

  socket.on('admin:users', (cb) =>
    handle(cb, async () => {
      await wallet.requireAdmin(me.id);
      return wallet.adminUsers(isOnline);
    }),
  );
  socket.on('admin:allowlist', (cb) =>
    handle(cb, async () => {
      await wallet.requireAdmin(me.id);
      return wallet.allowlist();
    }),
  );
  socket.on('admin:allowlist:add', (p, cb) =>
    handle(cb, async () => {
      await wallet.requireAdmin(me.id);
      return wallet.allowlistAdd(p ?? {});
    }),
  );
  socket.on('admin:allowlist:remove', (p, cb) =>
    handle(cb, async () => {
      await wallet.requireAdmin(me.id);
      return wallet.allowlistRemove(p?.discordId);
    }),
  );
  socket.on('admin:update', (p, cb) =>
    handleMoney(p?.userId, cb, async () => {
      await wallet.requireAdmin(me.id);
      const user = await wallet.adminUpdate(me.id, p ?? {}, isOnline);
      if (p.grant) io.to(userRoom(user.id)).emit('balance', user.balance);
      if (p.grantCzk) io.to(userRoom(user.id)).emit('balanceCzk', user.balanceCzk);
      if (user.status !== 'active') io.in(userRoom(user.id)).disconnectSockets(true);
      return user;
    }),
  );

  socket.on('disconnect', () => {
    bjt.part(me.id, socket.id);
    for (const t of poker.all()) t.part(me.id, socket.id);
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
  await cancelOpenHands();
  for (const t of await loadTables()) poker.add(t.id, t.config, t.seated, t.closing);
  poker.startSweeping();
  httpServer.listen(env.PORT, () => console.log(`[game] listening on :${env.PORT}`));
}

main().catch((e) => {
  console.error('[game] fatal', e);
  process.exit(1);
});

for (const sig of ['SIGINT', 'SIGTERM'] as const) {
  process.once(sig, async () => {
    console.log(`[game] ${sig}, shutting down`);
    void io.close();
    // Moves that were answered but are still waiting for their turn to be written; sql.end() would refuse them.
    await Promise.race([Promise.all([mines.flush(), bj.flush()]), sleep(3000)]);
    await sql.end({ timeout: 5 }).catch((e) => console.error('[game] closing the database', e));
    process.exit(0);
  });
}
