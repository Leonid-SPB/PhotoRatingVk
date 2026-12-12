import { SERVICE_ALBUM_IDS } from '../config/constants';
import type { VkAlbum, VkPhoto } from '../domain/types';
import type {
  AuthTokenResult,
  BridgeSupportedMethod,
  StoryBoxParams,
  VkApiCallParams,
  VkBridgeAdapter,
  VkConfigUpdate,
  WallPostBoxParams,
  WallPostBoxResult,
} from './vkBridge';

interface MockUserRecord {
  id: number;
  first_name: string;
  last_name: string;
  first_name_gen: string;
  last_name_gen: string;
  screen_name: string;
  photo_100: string;
  is_closed: boolean;
  can_access_closed: boolean;
  deactivated?: string;
}

interface MockGroupRecord {
  id: number;
  name: string;
  screen_name: string;
  type: 'group' | 'page' | 'event';
  photo_100: string;
  is_closed: number;
  deactivated?: string;
}

const PALETTE = [
  '#2688EB',
  '#4BB34B',
  '#FF9E00',
  '#E64646',
  '#792EC0',
  '#00ACC1',
  '#FF5C8D',
  '#3F8AE0',
];

function makeSvgDataUrl(label: string, color: string, width: number, height: number): string {
  const safeLabel = label.replace(/[<>&"']/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="${color}"/><text x="50%" y="50%" dominant-baseline="middle" text-anchor="middle" fill="#ffffff" font-family="sans-serif" font-size="${Math.max(14, Math.round(height / 9))}" font-weight="600">${safeLabel}</text></svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

function makeAvatarDataUrl(initials: string, color: string): string {
  return makeSvgDataUrl(initials, color, 100, 100);
}

function buildMockPhotosForOwner(
  ownerId: number,
  albums: VkAlbum[],
  basePhotoId: number,
): VkPhoto[] {
  const photos: VkPhoto[] = [];
  const baseDate = Date.UTC(2025, 0, 15, 12, 0, 0) / 1000;
  let seq = 0;

  for (const album of albums) {
    for (let i = 0; i < album.size; i += 1) {
      seq += 1;
      const id = basePhotoId + seq;
      const color = PALETTE[(id + seq) % PALETTE.length] ?? '#2688EB';
      const likesCount = seq % 7 === 0 ? 0 : ((seq * 37) % 850) + (i % 5) * 40 + 1;
      const commentsCount = seq % 5 === 0 ? 0 : ((seq * 13) % 95) + 1;
      const repostsCount = seq % 4 === 0 ? 0 : ((seq * 7) % 40) + 1;
      const label = `#${id} ❤${likesCount}`;

      photos.push({
        id,
        album_id: album.id,
        owner_id: ownerId,
        date: baseDate + seq * 86400 * 6,
        text: i % 2 === 0 ? `${album.title} — photo #${i + 1}` : '',
        sizes: [
          { type: 's', url: makeSvgDataUrl(label, color, 130, 90), width: 130, height: 90 },
          { type: 'p', url: makeSvgDataUrl(label, color, 320, 220), width: 320, height: 220 },
          { type: 'x', url: makeSvgDataUrl(label, color, 800, 600), width: 800, height: 600 },
          { type: 'y', url: makeSvgDataUrl(label, color, 1280, 960), width: 1280, height: 960 },
        ],
        likes: { count: likesCount },
        comments: { count: commentsCount },
        reposts: { count: repostsCount },
      });
    }
  }

  return photos;
}

export interface MockBridgeState {
  wallPosts: WallPostBoxParams[];
  stories: StoryBoxParams[];
  copiedTexts: string[];
  locations: string[];
  storage: Record<string, string>;
}

export interface MockVkBridgeAdapter extends VkBridgeAdapter {
  readonly mockState: MockBridgeState;
}

export function createMockVkBridge(userId: number = 100001): MockVkBridgeAdapter {
  const users: MockUserRecord[] = [
    {
      id: userId,
      first_name: 'Алексей',
      last_name: 'Смирнов',
      first_name_gen: 'Алексея',
      last_name_gen: 'Смирнова',
      screen_name: `id${userId}`,
      photo_100: makeAvatarDataUrl('АС', '#2688EB'),
      is_closed: false,
      can_access_closed: true,
    },
    {
      id: 1,
      first_name: 'Павел',
      last_name: 'Дуров',
      first_name_gen: 'Павла',
      last_name_gen: 'Дурова',
      screen_name: 'durov',
      photo_100: makeAvatarDataUrl('ПД', '#792EC0'),
      is_closed: false,
      can_access_closed: true,
    },
    {
      id: 200002,
      first_name: 'Мария',
      last_name: 'Иванова',
      first_name_gen: 'Марии',
      last_name_gen: 'Ивановой',
      screen_name: 'maria_ivanova',
      photo_100: makeAvatarDataUrl('МИ', '#FF5C8D'),
      is_closed: false,
      can_access_closed: true,
    },
    {
      id: 200003,
      first_name: 'Закрытый',
      last_name: 'Профиль',
      first_name_gen: 'Закрытого',
      last_name_gen: 'Профиля',
      screen_name: 'closed_user',
      photo_100: makeAvatarDataUrl('ЗП', '#818C99'),
      is_closed: true,
      can_access_closed: false,
    },
    {
      id: 200004,
      first_name: 'Удалённый',
      last_name: 'Аккаунт',
      first_name_gen: 'Удалённого',
      last_name_gen: 'Аккаунта',
      screen_name: 'deleted_user',
      photo_100: makeAvatarDataUrl('УА', '#99A2AD'),
      is_closed: false,
      can_access_closed: true,
      deactivated: 'deleted',
    },
  ];

  const groups: MockGroupRecord[] = [
    {
      id: 30666517,
      name: 'Типичный программист',
      screen_name: 'tproger',
      type: 'page',
      photo_100: makeAvatarDataUrl('TP', '#00ACC1'),
      is_closed: 0,
    },
    {
      id: 45558877,
      name: 'Photo Tools & Support',
      screen_name: 'club45558877',
      type: 'group',
      photo_100: makeAvatarDataUrl('PT', '#4BB34B'),
      is_closed: 0,
    },
    {
      id: 90001234,
      name: 'VK Fest Showcase',
      screen_name: 'vk_fest_event',
      type: 'event',
      photo_100: makeAvatarDataUrl('VF', '#FF9E00'),
      is_closed: 0,
    },
    {
      id: 90009999,
      name: 'Banned Community',
      screen_name: 'banned_club',
      type: 'group',
      photo_100: makeAvatarDataUrl('BC', '#E64646'),
      is_closed: 0,
      deactivated: 'banned',
    },
  ];

  const albumsByOwner = new Map<number, VkAlbum[]>();
  const photosByOwner = new Map<number, VkPhoto[]>();

  const selfAlbums: VkAlbum[] = [
    { id: SERVICE_ALBUM_IDS.WALL, owner_id: userId, title: 'Фотографии со стены', size: 12 },
    { id: SERVICE_ALBUM_IDS.PROFILE, owner_id: userId, title: 'Фотографии со страницы', size: 6 },
    { id: SERVICE_ALBUM_IDS.SAVED, owner_id: userId, title: 'Сохранённые фотографии', size: 10 },
    { id: 101, owner_id: userId, title: 'Путешествия 2025', size: 22 },
    { id: 102, owner_id: userId, title: 'Горы & Природа', size: 16 },
  ];
  albumsByOwner.set(userId, selfAlbums);
  photosByOwner.set(userId, buildMockPhotosForOwner(userId, selfAlbums, 10000));

  const durovAlbums: VkAlbum[] = [
    { id: SERVICE_ALBUM_IDS.WALL, owner_id: 1, title: 'Фотографии со стены', size: 15 },
    { id: SERVICE_ALBUM_IDS.PROFILE, owner_id: 1, title: 'Фотографии со страницы', size: 8 },
    { id: 201, owner_id: 1, title: 'Архив', size: 18 },
  ];
  albumsByOwner.set(1, durovAlbums);
  photosByOwner.set(1, buildMockPhotosForOwner(1, durovAlbums, 20000));

  const mariaAlbums: VkAlbum[] = [
    { id: SERVICE_ALBUM_IDS.WALL, owner_id: 200002, title: 'Фотографии со стены', size: 8 },
    { id: SERVICE_ALBUM_IDS.PROFILE, owner_id: 200002, title: 'Фотографии со страницы', size: 5 },
    { id: 301, owner_id: 200002, title: 'Лето', size: 14 },
  ];
  albumsByOwner.set(200002, mariaAlbums);
  photosByOwner.set(200002, buildMockPhotosForOwner(200002, mariaAlbums, 30000));

  const tprogerOwnerId = -30666517;
  const tprogerAlbums: VkAlbum[] = [
    { id: SERVICE_ALBUM_IDS.WALL, owner_id: tprogerOwnerId, title: 'Фотографии со стены', size: 24 },
    {
      id: SERVICE_ALBUM_IDS.PROFILE,
      owner_id: tprogerOwnerId,
      title: 'Фотографии со страницы',
      size: 4,
    },
    { id: 401, owner_id: tprogerOwnerId, title: 'Мемы & Код', size: 26 },
  ];
  albumsByOwner.set(tprogerOwnerId, tprogerAlbums);
  photosByOwner.set(tprogerOwnerId, buildMockPhotosForOwner(tprogerOwnerId, tprogerAlbums, 40000));

  const supportOwnerId = -45558877;
  const supportAlbums: VkAlbum[] = [
    { id: SERVICE_ALBUM_IDS.WALL, owner_id: supportOwnerId, title: 'Фотографии со стены', size: 10 },
    { id: 501, owner_id: supportOwnerId, title: 'Скриншоты', size: 10 },
  ];
  albumsByOwner.set(supportOwnerId, supportAlbums);
  photosByOwner.set(supportOwnerId, buildMockPhotosForOwner(supportOwnerId, supportAlbums, 50000));

  const eventOwnerId = -90001234;
  const eventAlbums: VkAlbum[] = [
    { id: SERVICE_ALBUM_IDS.WALL, owner_id: eventOwnerId, title: 'Фотографии со стены', size: 10 },
    { id: 601, owner_id: eventOwnerId, title: 'Главная сцена', size: 12 },
  ];
  albumsByOwner.set(eventOwnerId, eventAlbums);
  photosByOwner.set(eventOwnerId, buildMockPhotosForOwner(eventOwnerId, eventAlbums, 60000));

  const mockState: MockBridgeState = {
    wallPosts: [],
    stories: [],
    copiedTexts: [],
    locations: [],
    storage: {},
  };

  const configListeners = new Set<(cfg: VkConfigUpdate) => void>();
  const hashListeners = new Set<(hash: string) => void>();

  function getAlbumIdFromParam(raw: string | number | undefined): number | null {
    if (raw === 'wall') return SERVICE_ALBUM_IDS.WALL;
    if (raw === 'profile') return SERVICE_ALBUM_IDS.PROFILE;
    if (raw === 'saved') return SERVICE_ALBUM_IDS.SAVED;
    const n = Number(raw);
    return Number.isFinite(n) ? n : null;
  }

  function makeApiError(errorCode: number, errorMsg: string): never {
    throw {
      error_type: 'client_error',
      error_data: {
        error_code: errorCode,
        error_reason: {
          error_code: errorCode,
          error_msg: errorMsg,
        },
      },
    };
  }

  function assertOwnerAccessible(ownerId: number): void {
    const user = users.find((u) => u.id === ownerId);
    if (user?.is_closed && !user.can_access_closed) {
      makeApiError(30, 'This profile is private');
    }
  }

  function getPhotosForSource(ownerId: number, albumParam: string | number | 'all'): VkPhoto[] {
    assertOwnerAccessible(ownerId);
    const all = photosByOwner.get(ownerId) ?? [];
    if (albumParam === 'all') {
      return all.filter((p) => p.album_id > 0);
    }
    const albumId = getAlbumIdFromParam(albumParam);
    if (albumId === SERVICE_ALBUM_IDS.SAVED && ownerId !== userId) {
      makeApiError(200, 'Access to album denied');
    }
    return all.filter((p) => p.album_id === albumId);
  }

  return {
    isMock: true,
    mockState,

    async init(): Promise<void> {
      return undefined;
    },

    async getAuthToken(_appId: number, scope: string): Promise<AuthTokenResult> {
      return {
        accessToken: 'mock_access_token_photorating_3',
        scope,
      };
    },

    async callApiMethod(method: string, params: VkApiCallParams): Promise<unknown> {
      switch (method) {
        case 'users.get': {
          const rawIds = String(params.user_ids ?? userId)
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          return rawIds
            .map((token) => {
              const num = Number(token);
              return users.find((u) => u.id === num || u.screen_name === token);
            })
            .filter((u): u is MockUserRecord => Boolean(u));
        }

        case 'friends.get': {
          const offset = Number(params.offset ?? 0);
          const count = Number(params.count ?? 500);
          const friends = users.filter((u) => u.id !== userId);
          return {
            count: friends.length,
            items: friends.slice(offset, offset + count),
          };
        }

        case 'groups.get': {
          const offset = Number(params.offset ?? 0);
          const count = Number(params.count ?? 500);
          return {
            count: groups.length,
            items: groups.slice(offset, offset + count),
          };
        }

        case 'groups.getById': {
          const rawIds = String(params.group_ids ?? params.group_id ?? '')
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean);
          const matched = rawIds
            .map((token) => {
              const num = Math.abs(Number(token));
              return groups.find((g) => g.id === num || g.screen_name === token);
            })
            .filter((g): g is MockGroupRecord => Boolean(g));
          // Match VK API v5.199 shape: { groups: [...] }
          return { groups: matched };
        }

        case 'utils.resolveScreenName': {
          const screenName = String(params.screen_name ?? '').trim().toLowerCase();
          const user = users.find(
            (u) => u.screen_name.toLowerCase() === screenName || `id${u.id}` === screenName,
          );
          if (user) {
            return { type: 'user', object_id: user.id };
          }
          const group = groups.find(
            (g) =>
              g.screen_name.toLowerCase() === screenName ||
              `club${g.id}` === screenName ||
              `public${g.id}` === screenName ||
              `event${g.id}` === screenName,
          );
          if (group) {
            return { type: group.type, object_id: group.id };
          }
          return [];
        }

        case 'photos.getAlbums': {
          const ownerId = Number(params.owner_id ?? userId);
          assertOwnerAccessible(ownerId);
          const needSystem = Number(params.need_system ?? 0) === 1;
          const rawAlbumIds =
            params.album_ids !== undefined && String(params.album_ids).trim().length > 0
              ? new Set(
                  String(params.album_ids)
                    .split(',')
                    .map((v) => Number(v.trim()))
                    .filter((n) => Number.isFinite(n)),
                )
              : null;
          let list = albumsByOwner.get(ownerId) ?? [];
          if (rawAlbumIds) {
            list = list.filter((a) => rawAlbumIds.has(a.id));
          } else if (!needSystem) {
            list = list.filter((a) => a.id > 0);
          }
          return {
            count: list.length,
            items: list,
          };
        }

        case 'photos.getAll': {
          const ownerId = Number(params.owner_id ?? userId);
          const offset = Number(params.offset ?? 0);
          const count = Number(params.count ?? 200);
          const items = getPhotosForSource(ownerId, 'all');
          return {
            count: items.length,
            items: count === 0 ? [] : items.slice(offset, offset + count),
          };
        }

        case 'photos.get': {
          const ownerId = Number(params.owner_id ?? userId);
          const offset = Number(params.offset ?? 0);
          const count = Number(params.count ?? 200);
          const items = getPhotosForSource(ownerId, params.album_id ?? 'wall');
          return {
            count: items.length,
            items: count === 0 ? [] : items.slice(offset, offset + count),
          };
        }

        case 'execute': {
          const code = String(params.code ?? '');
          const ownerMatch = /owner_id:(-?\d+)/.exec(code);
          const offsetMatch = /var off=(\d+)/.exec(code) ?? /offset:(\d+)/.exec(code);
          const chunksMatch = /var maxC=(\d+)/.exec(code);
          const chunkSizeMatch = /count:(\d+)/.exec(code);
          const minScoreMatch = /var minS=(\d+)/.exec(code);
          const dateFromMatch = /var dFrom=(-?\d+)/.exec(code);
          const dateToMatch = /var dTo=(-?\d+)/.exec(code);
          const albumMatch = /album_id:"([^"]+)"/.exec(code) ?? /album_id:(-?\d+)/.exec(code);

          const ownerId = ownerMatch ? Number(ownerMatch[1]) : userId;
          const startOffset = offsetMatch ? Number(offsetMatch[1]) : 0;
          const chunks = chunksMatch ? Number(chunksMatch[1]) : 1;
          const chunkSize = chunkSizeMatch ? Number(chunkSizeMatch[1]) : 200;
          const minScore = minScoreMatch ? Number(minScoreMatch[1]) : 1;
          const dateFromTs = dateFromMatch ? Number(dateFromMatch[1]) : 0;
          const dateToTs = dateToMatch ? Number(dateToMatch[1]) : 0;
          const isAlbumCall = code.includes('API.photos.get(');

          let sourcePhotos: VkPhoto[];
          try {
            sourcePhotos = isAlbumCall
              ? getPhotosForSource(ownerId, albumMatch?.[1] ?? 'wall')
              : getPhotosForSource(ownerId, 'all');
          } catch {
            return { total: 0, scanned: 0, rated: 0, items: [], nextOffset: startOffset, done: 1 };
          }

          const scoreOf = (p: VkPhoto): number => {
            if (code.includes('comments.count*2')) {
              return p.likes.count + p.comments.count * 2 + p.reposts.count * 3;
            }
            if (code.includes('comments.count')) return p.comments.count;
            if (code.includes('reposts.count')) return p.reposts.count;
            if (code.includes('var sc=it.date')) return p.date;
            return p.likes.count;
          };

          const endOffset = Math.min(sourcePhotos.length, startOffset + chunks * chunkSize);
          const slice = sourcePhotos.slice(startOffset, endOffset);
          const kept: VkPhoto[] = [];
          let rated = 0;

          for (const item of slice) {
            if (dateFromTs > 0 && item.date < dateFromTs) continue;
            if (dateToTs > 0 && item.date > dateToTs) continue;
            const sc = scoreOf(item);
            if (sc > 0) rated += 1;
            if (sc >= minScore) kept.push(item);
          }

          return {
            total: sourcePhotos.length,
            scanned: slice.length,
            rated,
            items: kept,
            nextOffset: endOffset,
            done: endOffset >= sourcePhotos.length ? 1 : 0,
          };
        }

        default:
          makeApiError(3, `Unknown mock VK API method: ${method}`);
      }
    },

    async storageGet(keys: string[]): Promise<Record<string, string>> {
      const result: Record<string, string> = {};
      for (const key of keys) {
        result[key] = mockState.storage[key] ?? '';
      }
      return result;
    },

    async storageSet(key: string, value: string): Promise<void> {
      mockState.storage[key] = value;
    },

    async getConfig(): Promise<VkConfigUpdate | null> {
      return {
        appearance: 'light',
        viewportWidth: 1200,
        viewportHeight: 800,
      };
    },

    subscribeConfig(listener: (cfg: VkConfigUpdate) => void): () => void {
      configListeners.add(listener);
      return () => {
        configListeners.delete(listener);
      };
    },

    subscribeHashChange(listener: (hash: string) => void): () => void {
      hashListeners.add(listener);
      return () => {
        hashListeners.delete(listener);
      };
    },

    async setLocation(location: string): Promise<void> {
      mockState.locations.push(location);
    },

    async supports(_method: BridgeSupportedMethod): Promise<boolean> {
      return true;
    },

    async resizeWindow(_width: number, _height: number): Promise<void> {
      return undefined;
    },

    async showWallPostBox(params: WallPostBoxParams): Promise<WallPostBoxResult> {
      mockState.wallPosts.push(params);
      return { postId: 900000 + mockState.wallPosts.length };
    },

    async showStoryBox(params: StoryBoxParams): Promise<boolean> {
      mockState.stories.push(params);
      return true;
    },

    async copyText(text: string): Promise<boolean> {
      mockState.copiedTexts.push(text);
      return true;
    },

    async addToFavorites(): Promise<boolean> {
      return true;
    },

    async recommend(): Promise<boolean> {
      return true;
    },

    async share(_link: string): Promise<boolean> {
      return true;
    },

    openLink(url: string): void {
      if (typeof window !== 'undefined' && typeof window.open === 'function') {
        window.open(url, '_blank', 'noopener,noreferrer');
      }
    },
  };
}
