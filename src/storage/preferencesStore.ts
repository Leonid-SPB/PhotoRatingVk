import { z } from 'zod';
import { APP_CONFIG } from '../config/constants';
import type {
  PostScanFilter,
  PreScanFilter,
  RatingTarget,
  RecentTargetEntry,
  ServiceAlbumToggles,
  UserPreferencesV1,
} from '../domain/types';
import type { VkBridgeAdapter } from '../platform/vkBridge';

export const DEFAULT_SERVICE_ALBUMS: ServiceAlbumToggles = {
  wall: true,
  profile: true,
  saved: true,
};

export const DEFAULT_PRE_SCAN_FILTER: PreScanFilter = {
  dateFrom: null,
  dateTo: null,
};

export const DEFAULT_POST_SCAN_FILTER: PostScanFilter = {
  minLikes: null,
  minComments: null,
  minReposts: null,
  minEngagement: null,
  dateFrom: null,
  dateTo: null,
  textQuery: '',
  albumId: null,
};

export const DEFAULT_PREFERENCES: UserPreferencesV1 = {
  version: 1,
  language: 'auto',
  rankingMetric: 'engagement',
  topN: 500,
  serviceAlbums: { ...DEFAULT_SERVICE_ALBUMS },
  preScanFilter: { ...DEFAULT_PRE_SCAN_FILTER },
  postScanFilter: {
    minLikes: null,
    minComments: null,
    minReposts: null,
    minEngagement: null,
  },
  welcomed: false,
  ratedPromptDismissed: false,
};

const ISO_DATE_SCHEMA = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().catch(null);

const UserPreferencesV1Schema = z.object({
  version: z.literal(1).catch(1),
  language: z.enum(['auto', 'ru', 'en']).catch('auto'),
  rankingMetric: z
    .enum(['engagement', 'likes', 'comments', 'reposts', 'date'])
    .catch('engagement'),
  topN: z
    .union([
      z.literal(50),
      z.literal(100),
      z.literal(200),
      z.literal(300),
      z.literal(500),
      z.literal(1000),
      z.literal(5000),
      z.literal(10000),
      z.literal('all'),
    ])
    .catch(500),
  serviceAlbums: z
    .object({
      wall: z.boolean().catch(true),
      profile: z.boolean().catch(true),
      saved: z.boolean().catch(true),
    })
    .catch({ ...DEFAULT_SERVICE_ALBUMS }),
  preScanFilter: z
    .object({
      dateFrom: ISO_DATE_SCHEMA,
      dateTo: ISO_DATE_SCHEMA,
    })
    .catch({ ...DEFAULT_PRE_SCAN_FILTER }),
  postScanFilter: z
    .object({
      minLikes: z.number().int().nonnegative().nullable().catch(null),
      minComments: z.number().int().nonnegative().nullable().catch(null),
      minReposts: z.number().int().nonnegative().nullable().catch(null),
      minEngagement: z.number().int().nonnegative().nullable().catch(null),
    })
    .catch({ minLikes: null, minComments: null, minReposts: null, minEngagement: null }),
  welcomed: z.boolean().catch(false),
  ratedPromptDismissed: z.boolean().catch(false),
});

const RecentTargetEntrySchema = z.object({
  ownerId: z.number().int().refine((n) => n !== 0),
  entityType: z.enum(['user', 'community']),
  communitySubtype: z.enum(['group', 'page', 'event']).optional(),
  screenName: z.string().min(1).max(64),
  title: z.string().min(1).max(120),
  avatarUrl: z.string().max(512).optional(),
  lastUsedAt: z.number().int().nonnegative(),
});

const RecentTargetsArraySchema = z.array(RecentTargetEntrySchema);

const VK_STORAGE_SAFE_MAX_BYTES = 3800;

export function parsePreferencesJson(raw: string | null | undefined): UserPreferencesV1 | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsedJson: unknown = JSON.parse(raw);
    const result = UserPreferencesV1Schema.safeParse(parsedJson);
    return result.success ? result.data : null;
  } catch {
    return null;
  }
}

export function serializePreferences(prefs: UserPreferencesV1): string {
  const normalized = UserPreferencesV1Schema.parse(prefs);
  return JSON.stringify(normalized);
}

export function parseRecentTargetsJson(
  raw: string | null | undefined,
): RecentTargetEntry[] | null {
  if (!raw || !raw.trim()) return null;
  try {
    const parsedJson: unknown = JSON.parse(raw);
    const result = RecentTargetsArraySchema.safeParse(parsedJson);
    if (!result.success) return null;
    return result.data
      .slice(0, APP_CONFIG.RECENT_TARGETS_LIMIT)
      .sort((a, b) => b.lastUsedAt - a.lastUsedAt);
  } catch {
    return null;
  }
}

export function serializeRecentTargets(entries: RecentTargetEntry[]): string {
  const capped = entries
    .slice(0, APP_CONFIG.RECENT_TARGETS_LIMIT)
    .map((entry) => ({
      ...entry,
      title: entry.title.slice(0, 80),
      avatarUrl:
        entry.avatarUrl && entry.avatarUrl.length <= 250 && !entry.avatarUrl.startsWith('data:')
          ? entry.avatarUrl
          : undefined,
    }));

  let list = capped;
  let json = JSON.stringify(list);
  while (json.length > VK_STORAGE_SAFE_MAX_BYTES && list.length > 1) {
    list = list.slice(0, list.length - 1);
    json = JSON.stringify(list);
  }
  return json;
}

export function targetToRecentEntry(
  target: RatingTarget,
  now: number = Date.now(),
): RecentTargetEntry {
  return {
    ownerId: target.ownerId,
    entityType: target.entityType,
    communitySubtype: target.communitySubtype,
    screenName: target.screenName,
    title: target.title.slice(0, 80),
    avatarUrl:
      target.avatarUrl && !target.avatarUrl.startsWith('data:') ? target.avatarUrl : undefined,
    lastUsedAt: now,
  };
}

export class PreferencesStore {
  private readonly bridge: VkBridgeAdapter;
  private readonly vkKey: string;
  private readonly localKey: string;
  private writeChain: Promise<void> = Promise.resolve();

  constructor(
    bridge: VkBridgeAdapter,
    vkKey: string = APP_CONFIG.PREFS_STORAGE_KEY,
    localKey: string = APP_CONFIG.LOCAL_STORAGE_PREFS_KEY,
  ) {
    this.bridge = bridge;
    this.vkKey = vkKey;
    this.localKey = localKey;
  }

  private readLocal(): UserPreferencesV1 | null {
    try {
      return parsePreferencesJson(localStorage.getItem(this.localKey));
    } catch {
      return null;
    }
  }

  private writeLocal(json: string): void {
    try {
      localStorage.setItem(this.localKey, json);
    } catch {
      // Ignore storage quota / disabled localStorage
    }
  }

  async load(): Promise<UserPreferencesV1> {
    try {
      const map = await this.bridge.storageGet([this.vkKey]);
      const fromVk = parsePreferencesJson(map[this.vkKey]);
      if (fromVk) {
        this.writeLocal(serializePreferences(fromVk));
        return fromVk;
      }
    } catch {
      // Fall back to localStorage
    }

    return (
      this.readLocal() ?? {
        ...DEFAULT_PREFERENCES,
        serviceAlbums: { ...DEFAULT_SERVICE_ALBUMS },
        preScanFilter: { ...DEFAULT_PRE_SCAN_FILTER },
        postScanFilter: { ...DEFAULT_PREFERENCES.postScanFilter },
      }
    );
  }

  async save(prefs: UserPreferencesV1): Promise<UserPreferencesV1> {
    const json = serializePreferences(prefs);
    const validated = parsePreferencesJson(json) ?? DEFAULT_PREFERENCES;
    this.writeLocal(json);

    const writeTask = this.writeChain
      .catch(() => undefined)
      .then(async () => {
        try {
          await this.bridge.storageSet(this.vkKey, json);
        } catch {
          // Local copy already persisted
        }
      });
    this.writeChain = writeTask;
    await writeTask;

    return validated;
  }

  async patch(
    current: UserPreferencesV1,
    partial: Partial<UserPreferencesV1>,
  ): Promise<UserPreferencesV1> {
    const next: UserPreferencesV1 = {
      ...current,
      ...partial,
      serviceAlbums: partial.serviceAlbums
        ? { ...current.serviceAlbums, ...partial.serviceAlbums }
        : current.serviceAlbums,
      preScanFilter: partial.preScanFilter
        ? { ...current.preScanFilter, ...partial.preScanFilter }
        : current.preScanFilter,
      postScanFilter: partial.postScanFilter
        ? { ...current.postScanFilter, ...partial.postScanFilter }
        : current.postScanFilter,
    };
    return this.save(next);
  }
}

export class RecentTargetsStore {
  private readonly bridge: VkBridgeAdapter;
  private readonly vkKey: string;
  private readonly localKey: string;
  private writeChain: Promise<void> = Promise.resolve();

  constructor(
    bridge: VkBridgeAdapter,
    vkKey: string = APP_CONFIG.RECENT_STORAGE_KEY,
    localKey: string = APP_CONFIG.LOCAL_STORAGE_RECENT_KEY,
  ) {
    this.bridge = bridge;
    this.vkKey = vkKey;
    this.localKey = localKey;
  }

  private readLocal(): RecentTargetEntry[] {
    try {
      return parseRecentTargetsJson(localStorage.getItem(this.localKey)) ?? [];
    } catch {
      return [];
    }
  }

  private writeLocal(json: string): void {
    try {
      localStorage.setItem(this.localKey, json);
    } catch {
      // Ignore quota / disabled localStorage
    }
  }

  async load(): Promise<RecentTargetEntry[]> {
    try {
      const map = await this.bridge.storageGet([this.vkKey]);
      const fromVk = parseRecentTargetsJson(map[this.vkKey]);
      if (fromVk) {
        this.writeLocal(serializeRecentTargets(fromVk));
        return fromVk;
      }
    } catch {
      // Fall back to localStorage
    }
    return this.readLocal();
  }

  private async persist(entries: RecentTargetEntry[]): Promise<RecentTargetEntry[]> {
    const json = serializeRecentTargets(entries);
    const parsed = parseRecentTargetsJson(json) ?? [];
    this.writeLocal(json);

    const writeTask = this.writeChain
      .catch(() => undefined)
      .then(async () => {
        try {
          await this.bridge.storageSet(this.vkKey, json);
        } catch {
          // Local copy already updated
        }
      });
    this.writeChain = writeTask;
    await writeTask;

    return parsed;
  }

  async record(
    current: RecentTargetEntry[],
    target: RatingTarget,
    now: number = Date.now(),
  ): Promise<RecentTargetEntry[]> {
    const entry = targetToRecentEntry(target, now);
    const filtered = current.filter((item) => item.ownerId !== target.ownerId);
    const next = [entry, ...filtered].slice(0, APP_CONFIG.RECENT_TARGETS_LIMIT);
    return this.persist(next);
  }

  async remove(current: RecentTargetEntry[], ownerId: number): Promise<RecentTargetEntry[]> {
    const next = current.filter((item) => item.ownerId !== ownerId);
    return this.persist(next);
  }

  async clear(): Promise<RecentTargetEntry[]> {
    return this.persist([]);
  }
}
