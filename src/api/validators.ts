import { z } from 'zod';
import type { CommunitySubtype, VkAlbum, VkPhoto } from '../domain/types';

export const VkUserSchema = z.object({
  id: z.number().int().positive(),
  first_name: z.string(),
  last_name: z.string(),
  first_name_gen: z.string().optional(),
  last_name_gen: z.string().optional(),
  screen_name: z.string().optional(),
  photo_100: z.string().optional(),
  is_closed: z.boolean().optional(),
  can_access_closed: z.boolean().optional(),
  deactivated: z.string().optional(),
});

export type ValidatedVkUser = z.infer<typeof VkUserSchema>;

export const UsersGetResponseSchema = z.array(VkUserSchema);

export const FriendsGetResponseSchema = z.object({
  count: z.number().int().nonnegative(),
  items: z.array(VkUserSchema),
});

export const VkGroupSchema = z.object({
  id: z.number().int().positive(),
  name: z.string(),
  screen_name: z.string().optional(),
  type: z
    .string()
    .optional()
    .transform((v): CommunitySubtype => {
      if (v === 'page' || v === 'event') return v;
      return 'group';
    }),
  photo_100: z.string().optional(),
  is_closed: z.number().int().optional(),
  is_member: z.number().int().optional(),
  deactivated: z.string().optional(),
});

export type ValidatedVkGroup = z.infer<typeof VkGroupSchema>;

export const GroupsGetResponseSchema = z.object({
  count: z.number().int().nonnegative(),
  items: z.array(VkGroupSchema),
});

/**
 * VK API v5.199 returns `{ groups: [...] }` for `groups.getById`, whereas older versions
 * returned a bare array `[...]`. Normalize both cleanly into `ValidatedVkGroup[]`.
 */
export const GroupsGetByIdResponseSchema = z
  .union([
    z.object({
      groups: z.array(VkGroupSchema),
    }),
    z.array(VkGroupSchema),
  ])
  .transform((val) => (Array.isArray(val) ? val : val.groups));

export interface ResolvedScreenName {
  type: 'user' | 'group' | 'page' | 'event' | 'application' | 'vk_app' | string;
  object_id: number;
}

/**
 * VK `utils.resolveScreenName` returns `{ type, object_id }` on hit and `[]` (empty array)
 * when the screen name does not exist.
 */
export const ResolveScreenNameResponseSchema = z
  .union([
    z.array(z.unknown()).max(0),
    z.object({
      type: z.string().min(1),
      object_id: z.number().int().positive(),
    }),
  ])
  .transform((val): ResolvedScreenName | null => (Array.isArray(val) ? null : val));

export const VkAlbumSchema = z.object({
  id: z.number().int(),
  owner_id: z.number().int(),
  title: z.string(),
  description: z.string().optional().default(''),
  size: z.number().int().nonnegative().optional().default(0),
});

export const PhotosGetAlbumsResponseSchema = z.object({
  count: z.number().int().nonnegative(),
  items: z.array(VkAlbumSchema),
});

export const VkPhotoSizeSchema = z.object({
  type: z.string().min(1),
  url: z.string().min(1),
  width: z.number().int().nonnegative().optional().default(0),
  height: z.number().int().nonnegative().optional().default(0),
});

const CounterSchema = z
  .object({ count: z.number().int().nonnegative() })
  .optional()
  .default({ count: 0 });

export const VkPhotoSchema = z.object({
  id: z.number().int().positive(),
  album_id: z.number().int(),
  owner_id: z.number().int(),
  date: z.number().int().nonnegative().optional().default(0),
  text: z.string().optional().default(''),
  sizes: z.array(VkPhotoSizeSchema).optional().default([]),
  likes: CounterSchema,
  comments: CounterSchema,
  reposts: CounterSchema,
});

export const PhotosGetResponseSchema = z.object({
  count: z.number().int().nonnegative(),
  items: z.array(VkPhotoSchema),
});

export const PhotosGetAllResponseSchema = z.object({
  count: z.number().int().nonnegative(),
  items: z.array(VkPhotoSchema),
});

const ExecuteScanBatchRawSchema = z.object({
  total: z.number().int().nonnegative(),
  scanned: z.number().int().nonnegative(),
  rated: z.number().int().nonnegative().optional(),
  pages: z.array(z.array(VkPhotoSchema)).optional(),
  items: z.array(VkPhotoSchema).optional(),
  nextOffset: z.number().int().nonnegative(),
  done: z
    .union([z.boolean(), z.number()])
    .transform((v) => v === true || v === 1),
  access_denied: z
    .union([z.boolean(), z.number()])
    .optional()
    .transform((v) => v === true || v === 1),
  partial_error: z
    .union([z.boolean(), z.number()])
    .optional()
    .transform((v) => v === true || v === 1),
});

export interface ExecuteScanBatchResult {
  total: number;
  scanned: number;
  items: VkPhoto[];
  nextOffset: number;
  done: boolean;
  accessDenied: boolean;
  partialError?: boolean;
}

export interface ValidationFailure {
  ok: false;
  reason: string;
}

export interface ValidationSuccess<T> {
  ok: true;
  data: T;
}

export type ValidationResult<T> = ValidationSuccess<T> | ValidationFailure;

export function validateWithSchema<TOut, TDef extends z.ZodTypeDef = z.ZodTypeDef, TIn = unknown>(
  schema: z.ZodType<TOut, TDef, TIn>,
  raw: unknown,
): ValidationResult<TOut> {
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const path = issue?.path.join('.') || 'root';
    return {
      ok: false,
      reason: `Malformed VK API payload at "${path}": ${issue?.message ?? 'invalid schema'}`,
    };
  }
  return { ok: true, data: parsed.data };
}

export function validateExecuteScanBatchResponse(
  raw: unknown,
): ValidationResult<ExecuteScanBatchResult> {
  const parsed = validateWithSchema(ExecuteScanBatchRawSchema, raw);
  if (!parsed.ok) return parsed;

  const items = parsed.data.pages ? parsed.data.pages.flat() : (parsed.data.items ?? []);

  return {
    ok: true,
    data: {
      total: parsed.data.total,
      scanned: parsed.data.scanned,
      items,
      nextOffset: parsed.data.nextOffset,
      done: parsed.data.done,
      accessDenied: parsed.data.access_denied,
      partialError: parsed.data.partial_error,
    },
  };
}

export type ValidatedAlbumsResponse = { count: number; items: VkAlbum[] };
export type ValidatedPhotosResponse = { count: number; items: VkPhoto[] };
