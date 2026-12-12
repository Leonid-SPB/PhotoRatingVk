import { describe, expect, it } from 'vitest';
import { parseTargetInput } from './targetParser';

describe('parseTargetInput', () => {
  it('parses full VK URLs (vk.ru, vk.com, m.vk.ru, albums/photos links)', () => {
    expect(parseTargetInput('https://vk.ru/durov')).toEqual({
      kind: 'screen_name',
      screenName: 'durov',
    });
    expect(parseTargetInput('https://vk.com/id105876?w=wall105876_1')).toEqual({
      kind: 'user_id',
      id: 105876,
    });
    expect(parseTargetInput('http://m.vk.ru/club32411977')).toEqual({
      kind: 'group_id',
      id: 32411977,
    });
    expect(parseTargetInput('vk.ru/public30666517')).toEqual({
      kind: 'group_id',
      id: 30666517,
    });
    expect(parseTargetInput('https://vk.ru/event90001234')).toEqual({
      kind: 'group_id',
      id: 90001234,
    });
    expect(parseTargetInput('https://vk.ru/albums-45558877')).toEqual({
      kind: 'group_id',
      id: 45558877,
    });
    expect(parseTargetInput('https://vk.ru/photos105876')).toEqual({
      kind: 'user_id',
      id: 105876,
    });
  });

  it('parses raw numeric IDs, prefixed IDs, and @handles', () => {
    expect(parseTargetInput('105876')).toEqual({ kind: 'user_id', id: 105876 });
    expect(parseTargetInput('-45558877')).toEqual({ kind: 'group_id', id: 45558877 });
    expect(parseTargetInput('id1')).toEqual({ kind: 'user_id', id: 1 });
    expect(parseTargetInput('club45558877')).toEqual({ kind: 'group_id', id: 45558877 });
    expect(parseTargetInput('@tproger')).toEqual({ kind: 'screen_name', screenName: 'tproger' });
  });

  it('rejects empty, non-VK URLs, and malformed strings', () => {
    expect(parseTargetInput('   ')).toEqual({ kind: 'invalid', reason: 'empty' });
    expect(parseTargetInput('https://example.com/durov')).toEqual({
      kind: 'invalid',
      reason: 'unsupported_url',
    });
    expect(parseTargetInput('0')).toEqual({ kind: 'invalid', reason: 'malformed' });
    expect(parseTargetInput('not a valid handle!')).toEqual({
      kind: 'invalid',
      reason: 'malformed',
    });
  });
});
