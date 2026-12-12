import { describe, expect, it, vi } from 'vitest';
import { createMockVkBridge } from '../platform/mockBridge';
import { VkApiError } from './errors';
import { RateLimiter } from './rateLimiter';
import { ReliableVkApiClient } from './vkClient';

const passThrough = (raw: unknown) => ({ ok: true as const, data: raw });

describe('ReliableVkApiClient', () => {
  it('suppresses late/stale responses after timeout and resolves with retry response', async () => {
    const base = createMockVkBridge(100001);
    let resolveFirst!: (val: unknown) => void;
    let calls = 0;

    const bridge = {
      ...base,
      callApiMethod: vi.fn(() => {
        calls += 1;
        if (calls === 1) {
          return new Promise((resolve) => {
            resolveFirst = resolve;
          });
        }
        return Promise.resolve({ from: 'attempt-2' });
      }),
    };

    const client = new ReliableVkApiClient({
      bridge,
      accessToken: 'tok',
      baseTimeoutMs: 25,
      maxTimeoutMs: 100,
      maxRetries: 2,
      rateLimiter: new RateLimiter({ maxCallsPerWindow: 100, windowMs: 1000, minSpacingMs: 0 }),
      randomFn: () => 0.5,
    });

    const result = await client.call('users.get', {}, { validator: passThrough });
    resolveFirst({ from: 'late-attempt-1' });

    expect(result).toEqual({ from: 'attempt-2' });
    expect(calls).toBe(2);
  });

  it('backs off and retries on VK error 6 (rate limit)', async () => {
    const base = createMockVkBridge(100001);
    let calls = 0;

    const bridge = {
      ...base,
      callApiMethod: vi.fn(async () => {
        calls += 1;
        if (calls === 1) {
          throw { error_data: { error_reason: { error_code: 6, error_msg: 'Too many requests' } } };
        }
        return { ok: true };
      }),
    };

    const client = new ReliableVkApiClient({
      bridge,
      accessToken: 'tok',
      rateLimitBackoffBaseMs: 10,
      maxRetries: 2,
      rateLimiter: new RateLimiter({ maxCallsPerWindow: 100, windowMs: 1000, minSpacingMs: 0 }),
      randomFn: () => 0.5,
    });

    const res = await client.call('photos.get', {}, { validator: passThrough });
    expect(res).toEqual({ ok: true });
    expect(calls).toBe(2);
  });

  it('refreshes token once on VK error 5 (auth_required)', async () => {
    const base = createMockVkBridge(100001);
    const seenTokens: string[] = [];

    const bridge = {
      ...base,
      callApiMethod: vi.fn(async (_method, params) => {
        seenTokens.push(params.access_token);
        if (params.access_token === 'expired_tok') {
          throw { error_data: { error_code: 5, error_msg: 'User authorization failed' } };
        }
        return { refreshed: true };
      }),
    };

    const onAuthRequired = vi.fn(async () => 'fresh_tok');
    const client = new ReliableVkApiClient({
      bridge,
      accessToken: 'expired_tok',
      onAuthRequired,
      rateLimiter: new RateLimiter({ maxCallsPerWindow: 100, windowMs: 1000, minSpacingMs: 0 }),
    });

    const res = await client.call('users.get', {}, { validator: passThrough });
    expect(res).toEqual({ refreshed: true });
    expect(onAuthRequired).toHaveBeenCalledTimes(1);
    expect(seenTokens).toEqual(['expired_tok', 'fresh_tok']);
  });

  it('classifies VK error 13 as execute_overflow and VK error 30 as access_denied without retrying', async () => {
    const base = createMockVkBridge(100001);
    const bridge = {
      ...base,
      callApiMethod: vi
        .fn()
        .mockRejectedValueOnce({ error_data: { error_code: 13, error_msg: 'Runtime error' } })
        .mockRejectedValueOnce({ error_data: { error_code: 30, error_msg: 'Profile is private' } }),
    };

    const client = new ReliableVkApiClient({
      bridge,
      accessToken: 'tok',
      maxRetries: 3,
      rateLimiter: new RateLimiter({ maxCallsPerWindow: 100, windowMs: 1000, minSpacingMs: 0 }),
    });

    await expect(client.call('execute', {}, { validator: passThrough })).rejects.toMatchObject({
      kind: 'execute_overflow',
      code: 13,
    });
    await expect(client.call('photos.get', {}, { validator: passThrough })).rejects.toMatchObject({
      kind: 'access_denied',
      code: 30,
    });
    expect(bridge.callApiMethod).toHaveBeenCalledTimes(2);
  });

  it('retries malformed payloads failing validation and rejects with VkApiError when exhausted', async () => {
    const base = createMockVkBridge(100001);
    const bridge = {
      ...base,
      callApiMethod: vi.fn(async () => ({ broken: true })),
    };

    const client = new ReliableVkApiClient({
      bridge,
      accessToken: 'tok',
      maxRetries: 1,
      rateLimiter: new RateLimiter({ maxCallsPerWindow: 100, windowMs: 1000, minSpacingMs: 0 }),
      randomFn: () => 0.5,
    });

    await expect(
      client.call('photos.get', {}, { validator: () => ({ ok: false, reason: 'Bad shape' }) }),
    ).rejects.toBeInstanceOf(VkApiError);
    expect(bridge.callApiMethod).toHaveBeenCalledTimes(2);
  });
});
