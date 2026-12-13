export const APP_CONFIG = {
  APP_ID: 54931713,
  APP_VERSION: '3.0.7',
  APP_URL: 'https://vk.ru/app54931713',
  SUPPORT_GROUP_URL: 'https://vk.ru/club45558877',
  AUTHOR_URL: 'https://vk.ru/id105876',
  FALLBACK_THUMB_URL: './blue-heart150.png',

  VK_API_VERSION: '5.199',
  VK_AUTH_SCOPE_FULL: 'photos,friends,groups',
  VK_AUTH_SCOPE_MINIMAL: 'photos',

  API_MAX_CALLS_PER_SEC: 3,
  API_CALL_TIMEOUT_MS: 4000,
  API_CALL_MAX_TIMEOUT_MS: 30000,
  API_CALL_MAX_RETRIES: 4,
  API_TIMEOUT_MULTIPLIER: 2,

  PHOTOS_PER_PAGE: 500,
  GET_PHOTOS_CHUNK_SIZE: 200,
  EXECUTE_SCAN_MAX_CHUNKS: 3,
  QUICK_SELECT_TOP_COUNT: 10,
  STORY_MAX_COLLAGE_PHOTOS: 9,
  RECENT_TARGETS_LIMIT: 15,
  SESSION_CACHE_LIMIT: 5,

  PREFS_STORAGE_KEY: 'pr3_prefs_v1',
  RECENT_STORAGE_KEY: 'pr3_recent_v1',
  LOCAL_STORAGE_PREFS_KEY: 'photorating_vk_prefs_v1',
  LOCAL_STORAGE_RECENT_KEY: 'photorating_vk_recent_v1',
  IDB_NAME: 'photorating-vk-db',
  IDB_VERSION: 1,
} as const;

export const SERVICE_ALBUM_IDS = {
  PROFILE: -6,
  WALL: -7,
  SAVED: -15,
  TAGGED: -9000,
} as const;

export const ENGAGEMENT_WEIGHTS = {
  LIKES: 1,
  COMMENTS: 2,
  REPOSTS: 3,
} as const;
