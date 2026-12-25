import { describe, expect, it, vi } from 'vitest';
import type { Ack } from '@martinbet/shared';
import { handle } from './ack';
import { UserError } from './errors';
import { toId } from './ids';
import { retry } from './retry';

const ask = <T>(fn: () => T | Promise<T>) => new Promise<Ack<T>>((resolve) => handle(resolve, fn));

describe('handle', () => {
  it('answers with the data or with the text for the player', async () => {
    expect(await ask(() => 1)).toEqual({ ok: true, data: 1 });
    expect(await ask(async () => 2)).toEqual({ ok: true, data: 2 });
    expect(await ask(() => Promise.reject(new UserError('Nemáš dost Martinů.')))).toEqual({ ok: false, error: 'Nemáš dost Martinů.' });
  });

  it('turns an error thrown before the first await into an answer (it used to end the process)', async () => {
    expect(
      await ask(() => {
        throw new UserError('Neznámá akce.');
      }),
    ).toEqual({ ok: false, error: 'Neznámá akce.' });
  });

  it('logs anything unexpected and tells the player nothing about it', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const e = new TypeError('Cannot convert object to primitive value');
    expect(
      await ask(() => {
        throw e;
      }),
    ).toEqual({ ok: false, error: 'Něco se pokazilo, zkus to znovu.' });
    expect(log).toHaveBeenCalledWith(e);
    log.mockRestore();
  });

  it('survives a caller without a callback and an answer that cannot be sent', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const fn = vi.fn();
    handle(undefined, fn);
    handle('x', fn);
    expect(fn).not.toHaveBeenCalled();
    handle(() => {
      throw new Error('socket gone');
    }, fn);
    await vi.waitFor(() => expect(log).toHaveBeenCalled());
    log.mockRestore();
  });
});

describe('toId', () => {
  it('accepts ids and turns everything else into 0', () => {
    expect([1, '42', Number.MAX_SAFE_INTEGER].map(toId)).toEqual([1, 42, Number.MAX_SAFE_INTEGER]);
    expect([0, -1, 1.5, 1e300, NaN, '1.5', '', '99999999999999999999', null, undefined, {}, [5], { valueOf: 1, toString: 1 }].map(toId)).toEqual(Array(13).fill(0));
  });
});

describe('retry', () => {
  it('repeats failures, passes on the answer', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    const fn = vi.fn().mockRejectedValueOnce(new Error('down')).mockResolvedValue('ok');
    expect(await retry(fn, 3, 1)).toBe('ok');
    expect(fn).toHaveBeenCalledTimes(2);

    const never = vi.fn().mockRejectedValue(new Error('down'));
    await expect(retry(never, 3, 1)).rejects.toThrow('down');
    expect(never).toHaveBeenCalledTimes(3);
    log.mockRestore();
  });

  it('does not repeat an answer for the player', async () => {
    const fn = vi.fn().mockRejectedValue(new UserError('U stolu nesedíš.'));
    await expect(retry(fn, 3, 1)).rejects.toThrow(UserError);
    expect(fn).toHaveBeenCalledTimes(1);
  });
});
