export type ParsedTargetInput =
  | { kind: 'user_id'; id: number }
  | { kind: 'group_id'; id: number }
  | { kind: 'screen_name'; screenName: string }
  | { kind: 'invalid'; reason: 'empty' | 'unsupported_url' | 'malformed' };

const VK_HOST_RE = /^(?:(?:www|m|new|mobile)\.)?(?:vk\.ru|vk\.com)$/i;
const SCREEN_NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9_.]{1,62}$/;

/**
 * Parses user-supplied VK target strings into a structured lookup directive:
 * - Full URLs: `https://vk.ru/durov`, `https://vk.com/id105876?w=...`, `m.vk.ru/club32411977`
 * - Prefixed IDs: `id105876`, `club32411977`, `public30666517`, `event90001234`
 * - Raw numeric IDs: `105876` (user), `-45558877` (community)
 * - Handles / vanity names: `@durov`, `tproger`
 */
export function parseTargetInput(raw: string): ParsedTargetInput {
  let token = raw.trim();
  if (!token) {
    return { kind: 'invalid', reason: 'empty' };
  }

  // Strip leading @ handle prefix
  if (token.startsWith('@')) {
    token = token.slice(1).trim();
  }

  // Parse full or schemeless URLs (e.g., https://vk.ru/durov, vk.com/club123)
  const looksLikeUrl =
    /^https?:\/\//i.test(token) ||
    /^(?:www\.|m\.|new\.|mobile\.)?(?:vk\.ru|vk\.com)\//i.test(token) ||
    token.includes('/');

  if (looksLikeUrl) {
    const withScheme = /^https?:\/\//i.test(token) ? token : `https://${token}`;
    let url: URL;
    try {
      url = new URL(withScheme);
    } catch {
      return { kind: 'invalid', reason: 'malformed' };
    }

    if (!VK_HOST_RE.test(url.hostname)) {
      return { kind: 'invalid', reason: 'unsupported_url' };
    }

    const segments = url.pathname
      .split('/')
      .map((s) => s.trim())
      .filter(Boolean);

    if (segments.length === 0) {
      return { kind: 'invalid', reason: 'malformed' };
    }

    // Handle album/photo links like vk.ru/albums105876 or vk.ru/photos-45558877
    const first = segments[0] ?? '';
    const albumsMatch = /^(?:albums|photos)(-?\d+)$/i.exec(first);
    if (albumsMatch?.[1]) {
      const ownerId = Number.parseInt(albumsMatch[1], 10);
      if (Number.isSafeInteger(ownerId) && ownerId !== 0) {
        return ownerId > 0
          ? { kind: 'user_id', id: ownerId }
          : { kind: 'group_id', id: Math.abs(ownerId) };
      }
    }

    token = first;
  }

  // Raw numeric IDs: positive = user, negative = community
  if (/^-?\d+$/.test(token)) {
    const num = Number.parseInt(token, 10);
    if (!Number.isSafeInteger(num) || num === 0) {
      return { kind: 'invalid', reason: 'malformed' };
    }
    return num > 0
      ? { kind: 'user_id', id: num }
      : { kind: 'group_id', id: Math.abs(num) };
  }

  // Prefixed user ID: id105876
  const userPrefix = /^id(\d+)$/i.exec(token);
  if (userPrefix?.[1]) {
    const id = Number.parseInt(userPrefix[1], 10);
    if (Number.isSafeInteger(id) && id > 0) {
      return { kind: 'user_id', id };
    }
    return { kind: 'invalid', reason: 'malformed' };
  }

  // Prefixed community IDs: club123, public123, event123
  const groupPrefix = /^(?:club|public|event)(\d+)$/i.exec(token);
  if (groupPrefix?.[1]) {
    const id = Number.parseInt(groupPrefix[1], 10);
    if (Number.isSafeInteger(id) && id > 0) {
      return { kind: 'group_id', id };
    }
    return { kind: 'invalid', reason: 'malformed' };
  }

  // Vanity screen name
  if (SCREEN_NAME_RE.test(token)) {
    return { kind: 'screen_name', screenName: token };
  }

  return { kind: 'invalid', reason: 'malformed' };
}
