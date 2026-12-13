import type { RatingTarget, VkAlbum } from '../domain/types';
import { decodeHtmlEntities } from '../domain/text';
import { parseTargetInput } from '../domain/targetParser';
import { VkApiError } from './errors';
import type { RequestPriority } from './rateLimiter';
import type { ReliableVkApiClient } from './vkClient';
import {
  FriendsGetResponseSchema,
  GroupsGetByIdResponseSchema,
  GroupsGetResponseSchema,
  PhotosGetAlbumsResponseSchema,
  PhotosGetAllResponseSchema,
  PhotosGetResponseSchema,
  ResolveScreenNameResponseSchema,
  UsersGetResponseSchema,
  validateExecuteScanBatchResponse,
  validateWithSchema,
  type ExecuteScanBatchResult,
  type ValidatedVkGroup,
  type ValidatedVkUser,
} from './validators';
import {
  buildScanAlbumPhotosScript,
  buildScanAllPhotosScript,
  type ScanAlbumBatchScriptParams,
  type ScanAlbumRef,
  type ScanBatchScriptParams,
} from './vkScripts';

const USER_FIELDS =
  'first_name,last_name,screen_name,first_name_gen,last_name_gen,photo_100,is_closed,can_access_closed';
const LIST_PAGE_SIZE = 500;

export interface EndpointCallOptions {
  signal?: AbortSignal;
  priority?: RequestPriority;
}

export function userRecordToTarget(user: ValidatedVkUser, isSelf = false): RatingTarget {
  const fullName = decodeHtmlEntities(`${user.first_name} ${user.last_name}`).trim();
  return {
    ownerId: user.id,
    entityType: 'user',
    screenName: user.screen_name || `id${user.id}`,
    title: fullName || `id${user.id}`,
    firstNameGen: user.first_name_gen ? decodeHtmlEntities(user.first_name_gen) : undefined,
    lastNameGen: user.last_name_gen ? decodeHtmlEntities(user.last_name_gen) : undefined,
    avatarUrl: user.photo_100,
    isSelf,
    isClosed: user.is_closed,
    canAccessClosed: user.can_access_closed,
  };
}

export function groupRecordToTarget(group: ValidatedVkGroup): RatingTarget {
  const title = decodeHtmlEntities(group.name).trim();
  return {
    ownerId: -group.id,
    entityType: 'community',
    communitySubtype: group.type,
    screenName: group.screen_name || `club${group.id}`,
    title: title || `club${group.id}`,
    avatarUrl: group.photo_100,
    isClosed: group.is_closed === 1 || group.is_closed === 2,
    canAccessClosed: group.is_closed === 0 || group.is_member === 1,
  };
}

function compareTargetsAlpha(a: RatingTarget, b: RatingTarget): number {
  return a.title.localeCompare(b.title, undefined, { sensitivity: 'base' });
}

export class VkApiEndpoints {
  private readonly client: ReliableVkApiClient;

  constructor(client: ReliableVkApiClient) {
    this.client = client;
  }

  async getUser(
    userIdOrScreenName: number | string,
    opts: EndpointCallOptions = {},
    isSelf = false,
  ): Promise<RatingTarget | null> {
    const users = await this.client.call(
      'users.get',
      {
        user_ids: String(userIdOrScreenName),
        fields: USER_FIELDS,
      },
      {
        validator: (raw) => validateWithSchema(UsersGetResponseSchema, raw),
        priority: opts.priority ?? 'high',
        signal: opts.signal,
      },
    );
    const active = users.find((u) => !u.deactivated);
    return active ? userRecordToTarget(active, isSelf) : null;
  }

  async getAllFriends(
    userId: number,
    opts: EndpointCallOptions = {},
  ): Promise<RatingTarget[]> {
    const targets: RatingTarget[] = [];
    let offset = 0;

    while (true) {
      const page = await this.client.call(
        'friends.get',
        {
          user_id: userId,
          offset,
          count: LIST_PAGE_SIZE,
          fields: USER_FIELDS,
        },
        {
          validator: (raw) => validateWithSchema(FriendsGetResponseSchema, raw),
          priority: opts.priority ?? 'high',
          signal: opts.signal,
        },
      );

      for (const item of page.items) {
        if (!item.deactivated) {
          targets.push(userRecordToTarget(item, false));
        }
      }

      offset += page.items.length;
      if (page.items.length === 0 || offset >= page.count) {
        break;
      }
    }

    return targets.sort(compareTargetsAlpha);
  }

  async getAllCommunities(
    userId: number,
    opts: EndpointCallOptions = {},
  ): Promise<RatingTarget[]> {
    const targets: RatingTarget[] = [];
    let offset = 0;

    while (true) {
      const page = await this.client.call(
        'groups.get',
        {
          user_id: userId,
          offset,
          count: LIST_PAGE_SIZE,
          extended: 1,
        },
        {
          validator: (raw) => validateWithSchema(GroupsGetResponseSchema, raw),
          priority: opts.priority ?? 'high',
          signal: opts.signal,
        },
      );

      for (const item of page.items) {
        if (!item.deactivated) {
          targets.push(groupRecordToTarget(item));
        }
      }

      offset += page.items.length;
      if (page.items.length === 0 || offset >= page.count) {
        break;
      }
    }

    return targets.sort(compareTargetsAlpha);
  }

  async getGroupById(
    groupIdOrScreenName: number | string,
    opts: EndpointCallOptions = {},
  ): Promise<RatingTarget | null> {
    const groups = await this.client.call(
      'groups.getById',
      {
        group_ids: String(groupIdOrScreenName),
      },
      {
        validator: (raw) => validateWithSchema(GroupsGetByIdResponseSchema, raw),
        priority: opts.priority ?? 'high',
        signal: opts.signal,
      },
    );
    const active = groups.find((g) => !g.deactivated);
    return active ? groupRecordToTarget(active) : null;
  }

  async resolveTarget(
    rawInput: string,
    opts: EndpointCallOptions = {},
  ): Promise<RatingTarget | null> {
    const parsed = parseTargetInput(rawInput);
    if (parsed.kind === 'invalid') {
      return null;
    }

    if (parsed.kind === 'user_id') {
      return this.getUser(parsed.id, opts, false);
    }

    if (parsed.kind === 'group_id') {
      return this.getGroupById(parsed.id, opts);
    }

    const resolved = await this.client.call(
      'utils.resolveScreenName',
      {
        screen_name: parsed.screenName,
      },
      {
        validator: (raw) => validateWithSchema(ResolveScreenNameResponseSchema, raw),
        priority: opts.priority ?? 'high',
        signal: opts.signal,
      },
    );

    if (!resolved) {
      return null;
    }

    if (resolved.type === 'user') {
      return this.getUser(resolved.object_id, opts, false);
    }

    if (resolved.type === 'group' || resolved.type === 'page' || resolved.type === 'event') {
      return this.getGroupById(resolved.object_id, opts);
    }

    return null;
  }

  async getAlbums(
    ownerId: number,
    opts: EndpointCallOptions & {
      albumIds?: number[];
      needSystem?: boolean;
      ignoreAccessDenied?: boolean;
    } = {},
  ): Promise<VkAlbum[]> {
    const params: Record<string, string | number> = {
      owner_id: ownerId,
      need_system: opts.needSystem === false ? 0 : 1,
    };
    if (opts.albumIds && opts.albumIds.length > 0) {
      params.album_ids = opts.albumIds.join(',');
    }

    try {
      const res = await this.client.call('photos.getAlbums', params, {
        validator: (raw) => validateWithSchema(PhotosGetAlbumsResponseSchema, raw),
        priority: opts.priority ?? 'high',
        signal: opts.signal,
      });
      return res.items.map((album) => ({
        ...album,
        title: decodeHtmlEntities(album.title),
      }));
    } catch (err) {
      if (opts.ignoreAccessDenied && err instanceof VkApiError && err.kind === 'access_denied') {
        return [];
      }
      throw err;
    }
  }

  async getAllRegularPhotosCount(
    ownerId: number,
    opts: EndpointCallOptions & { ignoreAccessDenied?: boolean } = {},
  ): Promise<number> {
    try {
      const res = await this.client.call(
        'photos.getAll',
        {
          owner_id: ownerId,
          offset: 0,
          count: 0,
          no_service_albums: 1,
        },
        {
          validator: (raw) => validateWithSchema(PhotosGetAllResponseSchema, raw),
          priority: opts.priority ?? 'normal',
          signal: opts.signal,
        },
      );
      return res.count;
    } catch (err) {
      if (opts.ignoreAccessDenied && err instanceof VkApiError && err.kind === 'access_denied') {
        return 0;
      }
      throw err;
    }
  }

  async getAlbumPhotoCount(
    ownerId: number,
    albumId: ScanAlbumRef,
    opts: EndpointCallOptions & { ignoreAccessDenied?: boolean } = {},
  ): Promise<number> {
    try {
      const res = await this.client.call(
        'photos.get',
        {
          owner_id: ownerId,
          album_id: albumId,
          offset: 0,
          count: 0,
        },
        {
          validator: (raw) => validateWithSchema(PhotosGetResponseSchema, raw),
          priority: opts.priority ?? 'normal',
          signal: opts.signal,
        },
      );
      return res.count;
    } catch (err) {
      if (opts.ignoreAccessDenied && err instanceof VkApiError && err.kind === 'access_denied') {
        return 0;
      }
      throw err;
    }
  }

  async scanAllPhotosBatch(
    params: ScanBatchScriptParams,
    opts: EndpointCallOptions = {},
  ): Promise<ExecuteScanBatchResult> {
    const code = buildScanAllPhotosScript(params);
    return this.client.call(
      'execute',
      { code },
      {
        validator: validateExecuteScanBatchResponse,
        priority: opts.priority ?? 'normal',
        signal: opts.signal,
      },
    );
  }

  async scanAlbumPhotosBatch(
    params: ScanAlbumBatchScriptParams,
    opts: EndpointCallOptions = {},
  ): Promise<ExecuteScanBatchResult> {
    const code = buildScanAlbumPhotosScript(params);
    return this.client.call(
      'execute',
      { code },
      {
        validator: validateExecuteScanBatchResponse,
        priority: opts.priority ?? 'normal',
        signal: opts.signal,
      },
    );
  }

  async getAllPhotosDirectBatch(
    ownerId: number,
    offset: number,
    count: number,
    opts: EndpointCallOptions = {},
  ): Promise<ExecuteScanBatchResult> {
    try {
      const res = await this.client.call(
        'photos.getAll',
        {
          owner_id: ownerId,
          offset,
          count,
          extended: 1,
          photo_sizes: 1,
          no_service_albums: 1,
        },
        {
          validator: (raw) => validateWithSchema(PhotosGetAllResponseSchema, raw),
          priority: opts.priority ?? 'normal',
          signal: opts.signal,
        },
      );
      const scanned = res.items.length;
      const nextOffset = offset + scanned;
      return {
        total: res.count,
        scanned,
        items: res.items,
        nextOffset,
        done: scanned === 0 || nextOffset >= res.count,
        accessDenied: false,
      };
    } catch (err) {
      if (err instanceof VkApiError && err.kind === 'access_denied') {
        return {
          total: 0,
          scanned: 0,
          items: [],
          nextOffset: offset,
          done: true,
          accessDenied: true,
        };
      }
      throw err;
    }
  }

  async getAlbumPhotosDirectBatch(
    ownerId: number,
    albumId: ScanAlbumRef,
    offset: number,
    count: number,
    opts: EndpointCallOptions = {},
  ): Promise<ExecuteScanBatchResult> {
    try {
      const res = await this.client.call(
        'photos.get',
        {
          owner_id: ownerId,
          album_id: albumId,
          offset,
          count,
          extended: 1,
          photo_sizes: 1,
        },
        {
          validator: (raw) => validateWithSchema(PhotosGetResponseSchema, raw),
          priority: opts.priority ?? 'normal',
          signal: opts.signal,
        },
      );
      const scanned = res.items.length;
      const nextOffset = offset + scanned;
      return {
        total: res.count,
        scanned,
        items: res.items,
        nextOffset,
        done: scanned === 0 || nextOffset >= res.count,
        accessDenied: false,
      };
    } catch (err) {
      if (err instanceof VkApiError && err.kind === 'access_denied') {
        return {
          total: 0,
          scanned: 0,
          items: [],
          nextOffset: offset,
          done: true,
          accessDenied: true,
        };
      }
      throw err;
    }
  }
}
