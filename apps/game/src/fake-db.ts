/**
 * A stand-in for `./db` in tests. Nothing here runs SQL: each test gives one handler per kind of statement,
 * found by a piece of its text. (The statements themselves need a real Postgres.)
 *
 *   vi.mock('./db', async () => ({ sql: (await import('./fake-db')).db.sql }));
 */
type Rows = readonly unknown[];
export type Handler = (q: { text: string; values: unknown[] }) => Rows | Promise<Rows>;

/** The connection dropped: the caller cannot know whether the statement went through. */
export const lost = () => Object.assign(new Error('write CONNECTION_CLOSED'), { code: 'CONNECTION_CLOSED' });

class Query implements PromiseLike<Rows> {
  constructor(
    readonly text: string,
    readonly values: unknown[],
    private run: (q: Query) => Promise<Rows>,
  ) {}
  then<A = Rows, B = never>(ok?: ((r: Rows) => A | PromiseLike<A>) | null, bad?: ((e: unknown) => B | PromiseLike<B>) | null) {
    return this.run(this).then(ok, bad);
  }
  catch<B>(bad: (e: unknown) => B | PromiseLike<B>) {
    return this.run(this).then(undefined, bad);
  }
}

class FakeDb {
  private handlers: [string | RegExp, Handler][] = [];
  /** Text of every statement that ran, in order. */
  log: string[] = [];

  /** Called at the start of a transaction; returns what puts everything back when it fails. */
  snapshot: () => () => void = () => () => {};
  /** Called after a transaction is committed; an error here means that only the answer got lost. */
  committed: () => void = () => {};

  /** Later handlers win, so a test can replace one from its setup. */
  on(match: string | RegExp, fn: Handler) {
    this.handlers.unshift([match, fn]);
  }
  reset() {
    this.handlers = [];
    this.log = [];
    this.snapshot = () => () => {};
    this.committed = () => {};
  }

  private run = async (q: Query): Promise<Rows> => {
    this.log.push(q.text);
    const h = this.handlers.find(([m]) => (typeof m === 'string' ? q.text.includes(m) : m.test(q.text)));
    if (!h) throw new Error(`no handler for: ${q.text}`);
    return h[1](q);
  };

  private tag = (parts: TemplateStringsArray, ...args: unknown[]) => {
    let text = parts[0]!;
    const values: unknown[] = [];
    args.forEach((a, i) => {
      if (a instanceof Query) {
        text += a.text;
        values.push(...a.values);
      } else {
        text += '?';
        values.push(a);
      }
      text += parts[i + 1]!;
    });
    return new Query(text.replace(/\s+/g, ' ').trim(), values, this.run);
  };

  readonly sql = Object.assign(this.tag, {
    begin: async <T>(fn: (tx: unknown) => Promise<T>) => {
      const rollback = this.snapshot();
      let result: T;
      try {
        result = await fn(this.tag);
      } catch (e) {
        rollback();
        throw e;
      }
      this.committed();
      return result;
    },
  });
}

export const db = new FakeDb();
