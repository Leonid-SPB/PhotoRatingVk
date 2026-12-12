# PhotoRatingVk — Baseline Feature List & Technical Requirements

> **Purpose:** This document captures the complete functional baseline of the existing **PhotoRatingVk ("Рейтинг фото")** VK application—extracted from [README.md](../README.md), [doc/wikiHelp.txt](./wikiHelp.txt), [doc/TODO.txt](./TODO.txt), and the legacy source code (`source/src/`)—together with a platform/dependency audit and baseline technical requirements to guide the upcoming major upgrade (modeled after the **MovePhotosVk 4.0** refactoring).

---

## 1. Product Overview

**PhotoRatingVk ("Рейтинг фото")** is a VK application (`https://vk.com/ratingphoto2`, ~17K installs; beta app `app5597335` noted in source) that builds a popularity ranking of the best (most-liked) photos for any accessible VK user or community, across all albums or within a selected album. Users can inspect the ranked photos, filter by minimum like count, view full-size photos in a lightbox slideshow, share a direct deep-link to the rating, and publish up to 10 top or user-selected photos to their VK wall.

- **Primary language:** Russian (UI strings, help wiki, dialogs, wall post templates).
- **Current architecture:** Static HTML (`source/src/photoRating.html`) + vanilla ES5 / jQuery 2.2.4 / jQuery UI 1.11.4 (from Google CDN) + legacy VK Client JS API (`//vk.com/js/api/xd_connection.js?2`, API `v5.131`) + Highslide JS + `spin.js` + `HackTimer` + shell minification script (`scripts/genprod.sh` via `awk` + `uglifyjs` outputting to `prod/`).
- **Platform gap vs. MovePhotosVk 3.8:** Unlike MovePhotosVk 3.8 (which had already moved onto `@vkontakte/vk-bridge` and `vk-miniapps-deploy`), PhotoRatingVk still runs on the **obsolete legacy VK iframe `xd_connection.js` / `VK.init` / `VK.api` stack** with no `package.json`, no `vk-hosting-config.json`, no VK Bridge integration, and no mobile WebView support.

---

## 2. Functional Features & User Scenarios (Current Baseline)

Each feature is assigned a baseline ID (`F-xx`) for traceability into the refactored requirements specification.

### F-01: App Launch, Platform Lifecycle & Deep-Link Auto-Run
- **Launch parameters:** Reads `viewer_id` and `sid` from `window.location.search` via `Utils.getParameterByName` and sanitizes via `Utils.sanitizeParameter` (keeps `[0-9a-z_.-]`).
- **Launch validation:** `VkAppUtils.validateApp` checks whether `sid` is present; if absent, redirects `document.location.href` to `https://vk.com/ratingphoto2` after 3,000ms (`RedirectDelay`).
- **SDK initialization:** Initializes legacy VK JS SDK via `VK.init(onSuccess, onError, '5.131')`, configures `VkApiWrapper` rate limiter (`3 req/1000ms`), and mounts the footer `VK.Widgets.Like` widget. Displays fatal error banner (`GlobalErrorBox`) on failure.
- **Initial bootstrap (`RPApi.init`):** Disables controls, checks first-run welcome dialog, and executes 3 parallel API queries + 1 storage check:
  1. Current user profile (`users.get`, `fields: "first_name,last_name,screen_name,first_name_gen,last_name_gen"`), updating the `"Я"` (`self`) option value to the user's `screen_name` and caching in `friendMap`.
  2. Friends list (`friends.get`, `count: 500`, same fields), filtering out `deactivated` accounts, decoding HTML entities, and sorting alphabetically.
  3. Joined communities list (`groups.get`, `extended: 1`, `count: 500`), filtering out `deactivated` communities, decoding HTML entities, truncating titles to 40 chars (`MaxGroupNameLen`), and sorting alphabetically.
  4. Storage flag `wallPostTipDisplayed` (`storage.get`).
- **Deep-link auto-run:**
  - Parses `uidGid` and `albumId` from `document.referrer` (legacy VK iframe wrapper parameter forwarding).
  - If `uidGid` is present: resolves the target user/community (`resolveUidGid`), optionally matches and selects `albumId` in the album dropdown, and **automatically starts building the rating** (`onGoButtonClick(true)` without double spinner).
  - If `uidGid` is absent or fails to resolve: falls back to selecting `"Я"` (current user) and loading their albums.
- **Startup failure:** Hides spinner and keeps controls permanently disabled.

### F-02: Target Selection — Self, Friend, Community, or Arbitrary ID / Screen Name
- Provides three mutually synchronized selectors on the main form:
  1. **Пользователь (`#vkUserList`):** Dropdown with blank option, `"Я"` (self), and up to 500 active friends.
  2. **Группа (`#vkGroupList`):** Dropdown with blank option and up to 500 active communities the user belongs to (groups, public pages, events).
  3. **ID (`#vkIdEdit`):** Free-text input for any VK user or community screen name / short ID (tooltip examples: `tproger`, `club32411977`, `durov`, `id105876`).
- **Selection synchronization:**
  - Picking from `Пользователь` sets `vkIdEdit` to `screen_name`, clears `Группа`, sets `ownerId = +user.id`, resets likes threshold to `1`, resets action button to `"Рейтинг!"`, clears selected thumbnails, switches thumbnail click back to `openOrig`, enables `"Рейтинг!"`, and loads target albums.
  - Picking from `Группа` mirrors the above with `ownerId = -group.id`.
  - Editing `ID` (`change` event):
    - Clears both dropdowns and resets album list; disables `"Рейтинг!"` if empty.
    - Checks in-memory `friendMap` and `groupMap` first to avoid redundant API calls.
    - Otherwise calls `utils.resolveScreenName`:
      - If `type === "user"`: calls `users.get` (with genitive name fields), filters deactivated, prepends to `Пользователь` dropdown at index 1, caches in `friendMap`, and selects it.
      - If `type === "group"` or `"page"`: calls `groups.getById`, filters deactivated, prepends to `Группа` dropdown at index 1, caches in `groupMap`, and selects it. *(Note: `"event"` is omitted here despite being handled in wall post wording.)*
      - On failure/unknown/deactivated: displays error banner and keeps `"Рейтинг!"` disabled.

### F-03: Album Scope Selection (`Рейтинг по альбому`)
- Dropdown `#Form1_AlbumList` defaults to `0` (`"(все альбомы)"`).
- Fetches target's albums via `photos.getAlbums` (`owner_id`, `need_system: 1`). *(Note legacy bug: passes `album_ids: -7` when `ownerId < 0`.)*
- Sorts regular albums alphabetically and inserts service albums (`id < 0`) at index 1 (intended to skip personal Profile album via `Settings.ProfileAlbumId`, though that constant is undefined in `Settings`).
- Changing album selection resets `#goButton` back to `"Рейтинг!"`, clears thumbnail selection, restores `openOrig` thumbnail click behavior, and updates `#RatingLinkBox`.

### F-04: Photo Collection, Ranking & Rating Engine (`Рейтинг!`)
- Triggered by clicking `"Рейтинг!"` (`#goButton`) or via deep-link auto-run.
- Resets `#ThumbsViewer`, progress bar (`0%`), counters (`0/0/0`), cached `ratedPhotos`, disables form controls, and shows spinner.
- **Mode A — All Albums (`albumId == 0`, `collectAllPhotosRating`):**
  1. Queries total photo count (`VkAppUtils.getTotalPhotosCount`) via 4 parallel `count: 0` requests (`photos.getAll(no_service_albums: 1)` + `photos.get` for `'wall'`, `'saved'`, `'profile'`) to populate `#totalPhotosNum` and calculate progress percentage.
  2. Launches 4 parallel paginated fetch loops (chunk size `200`, up to `MaxTotalPhotos = 1,000,000`):
     - **Regular albums (`queryAllRatedPhotos`):** Executes a **VKScript `execute` server-side pre-filter** calling `API.photos.getAll({ extended: 1, photo_sizes: 1, no_service_albums: 1 })`, returning only photos with `likes.count >= minLikes` plus total `rated` count (`likes.count > 0`). As chunks return, dynamically raises `minLikes` to the 500th-best photo's like count to minimize payload size and memory usage on large profiles/communities.
     - **Service albums (`saved`, `wall`, `profile`):** Calls `photos.get({ extended: 1, photo_sizes: 1 })` in chunks of 200 and filters client-side for `likes.count >= 1`. Inaccessible service albums (VK errors `15` / `200`) gracefully resolve to empty arrays.
  3. Continuously updates `#Progressbar` and live `#ratedPhotosNum`.
- **Mode B — Single Album (`albumId != 0`, `collectAlbumPhotosRating`):**
  1. Queries album photo count via `photos.get(count: 0)`.
  2. Paginates `photos.get` in chunks of 200, filtering client-side for `likes.count >= 1`.
- **Sorting, Trimming & Enrichment (`showRating`):**
  1. Sorts all collected photos descending by `likes.count` (`b.likes.count - a.likes.count`).
  2. Updates `#ratedPhotosNum` with the total collected rated count, then trims to top **500 photos** (`MaxRatedPhotos = 500`).
  3. If empty: shows error `"Не удалось составить рейтинг! Не найдено фотографий, с рейтингом выше 1"`.
  4. Collects unique `album_id`s from the top 500 photos and calls `photos.getAlbums(album_ids: ...)` (`queryAlbumsInfo`) to resolve album titles for lightbox captions.
  5. Applies `RatingThreshold` filter (auto-lowering threshold to top photo's likes if 0 match; otherwise updating spinner value to the minimum like count among the top 500 photos).
  6. Updates `#chosenPhotosNum`, populates `#ThumbsViewer`, transitions `#goButton` from `"Рейтинг!"` to **`"Сохранить на стену"`**, and switches thumbnail click handler from `openOrig` to `selectThumb`.

### F-05: Live Likes Threshold Filtering & Counters
- **Counters bar:** Displays `Фотографий всего/рейтинговых/отобрано: <total>/<rated>/<chosen>`.
- **Minimum likes spinner (`#RatingThreshold`):** jQuery UI spinner (`min: 1`, `step: 1`, `max: 1000`, default `1`).
- Spinning the value triggers a debounced (`700ms`, `RatingRefreshDelay`) client-side re-filter of the cached top-500 `ratedPhotos` without making new API calls, re-rendering `#ThumbsViewer` and updating `#chosenPhotosNum`.
- If the chosen threshold exceeds the top photo's likes, automatically lowers the spinner to `ratedPhotos[0].likes.count` so at least one photo remains visible.
- Resets to `1` when switching user or group.

### F-06: Thumbnail Grid & Progressive Image Loading (`ThumbsViewer`)
- Scrollable `550px`-high desktop container displaying centered `185×127px` tiles (`#ecf1f5` placeholder background, `background-size: cover`, `background-position: center 35%`).
- Batched DOM insertion (20 thumbs per 10ms) to avoid freezing the browser thread.
- Progressive throttled image loading queue (`100ms` base delay, scaling linearly when `>= 10` images are loading concurrently).
- Selects thumbnail URL from VK `sizes` with preference order `['p', 'o', 'm', 's']` (fallback: `sizes[0].url` or hardcoded `logo150.png`).
- **Per-thumbnail overlays & click behavior:**
  - Top-left likes badge (`❤ N`).
  - Top-right zoom icon (`🔍`) opening the full-size lightbox.
  - Red box-shadow highlight when selected (`box-shadow: 0px 0px 2px 3px red`).
  - **Context-dependent click behavior:**
    - After rating completes: clicking toggles selection (up to `MaxSelectedThumbs = 10` photos) for wall posting.
    - Before rating / after changing target or album: clicking opens the original VK photo (`//vk.com/photo<owner_id>_<id>`) in a popup window (`1024×600`).

### F-07: Full-Size Photo Viewer & Slideshow (Highslide JS)
- Triggered by clicking the thumbnail zoom icon (`🔍`).
- Loads high-resolution image from VK `sizes` with preference order `['y', 'x']`.
- Fixed `800×600` centered modal with 80% dark backdrop and rounded-white frame.
- **Header:** `Фото X/Y: ❤ <likes>` + Close (`X`) button.
- **Caption:** Album name (`Альбом: <title>`), `"Оригинал фото"` link opening `//vk.com/photo<owner_id>_<id>` in a popup window, and photo description (`vk_img.text`).
- **Controls & Hotkeys:** Prev/Next (`←`/`→`), auto-slideshow Play/Pause (`Space`, 5-second interval, non-repeating), expand to original size, Close (`Esc`).

### F-08: Photo Selection & Wall Post Publishing (`Сохранить на стену`)
- Active after rating completes (`#goButton` changes to `"Сохранить на стену"`).
- Users may select up to **10 photos** (`MaxSelectedThumbs = 10`) in the thumbnail grid; if none are selected, automatically attaches the **top 10** photos from the current filtered rating.
- Builds a Russian wall post message tailored to the rated target:
  - Self (`"Я"`): `'Оцени мои лучшие фотографии в приложении "Рейтинг Фото"!'`
  - Another user (inflected via VK `first_name_gen` + `last_name_gen`): `'Оцени лучшие фотографии <Имени Фамилии> в приложении "Рейтинг Фото"!'`
  - Community (adapted by `type`): `'Оцени лучшие фотографии группы|паблика|с мероприятия "<Название>" в приложении "Рейтинг Фото"!'`
- Appends the shareable rating URL (`https://vk.com/ratingphoto2?uidGid=<screen_name>&albumId=<albumId>`) to the message.
- Attaches `photo<owner_id>_<id>,...` and sets a `guid` derived from the attached photo IDs to prevent duplicate posts.
- Calls `wall.post({ friends_only: 0, message, attachments, guid })` (opens VK's native post confirmation popup in legacy Client API).

### F-09: Shareable Rating Deep-Link (`Ссылка на рейтинг`)
- Displays a plain-text URL below the thumbnail grid (`#RatingLinkBox`):
  `https://vk.com/ratingphoto2?uidGid=<screen_name>&albumId=<albumId>`
- Updates automatically whenever the selected user/group or album changes.
- Opening this link launches the app and automatically runs the rating for that target/album (`F-01`).
- *(Current limitation: plain text only—no one-click Copy button or native VK Share sheet.)*

### F-10: Onboarding, Engagement, Cross-Promotion & Support
- **Status banners:** Dismissible `GlobalErrorBox` (`6s` auto-hide or persistent) and `NoteBox` (`15s` auto-hide), plus full-screen `spin.js` spinner and `#Progressbar`.
- **Onboarding & engagement dialogs (persisted in VK `storage`):**
  - First-run `"Добро Пожаловать!"` dialog (`isWelcomed3`) linking to Help wiki.
  - Post-rating `"Рейтинг готов!"` dialog (`isRated3`, shown 2s after rating finishes when `photos.length > 10`), blinking `#vk_like` 12 times and reminding users about `"Сохранить на стену"`.
  - First-time post-rating `"Совет:"` tip (`wallPostTipDisplayed`) explaining 10-photo click selection for wall posting.
- **Footer:** Author credit (`© Leonid Azarenkov`, `vk.com/id105876`), legacy `VK.Widgets.Like`, and cross-promotion banner for `"Перенос Фото 3.5"` (`vk.com/movephotos3`, `mphoto.jpg`).
- **Help & Support:** Wiki help (`vk.com/ratingphoto2?w=page-1003337781_44261615`) and official support community (`vk.com/club45558877`).

### F-11: Unused / Legacy Shared Code (Exclude from Migration)
Code inherited from the shared codebase with `MovePhotosVk` or commented-out legacy monetization that is **not used** by PhotoRatingVk and should **not** be migrated:
- `vkApiWrapper.js`: `createAlbum`, `movePhoto`, `movePhotoList`.
- `vkAppUtils.js`: `displayWarn`, `queryAllPhotos` (superseded by `RPApi.queryAllRatedPhotos`).
- `thumbsContainer.js`: `removeThumb`, `selectionDisable`, `selectAll`, `selectToggleAll`, `selectToggleVisible`, `reorder`; CSS `.ThumbsViewer-checkIco`.
- `photoRating.js`: commented-out `VKAdman` preroll ad setup (`app_id = 3231070`).

---

## 3. VK Platform & API Integration Inventory

### Legacy SDK Mechanisms → VK Mini Apps (`@vkontakte/vk-bridge`) Mapping
| Legacy Mechanism | Current Usage | Required VK Mini Apps Migration |
|---|---|---|
| `//vk.com/js/api/xd_connection.js?2` + `VK.init(..., '5.131')` | SDK bootstrap & iframe bridge | Bundle `@vkontakte/vk-bridge`, call `VKWebAppInit`, target VK API `5.199` |
| `viewer_id` & `sid` query params | User ID & launch validation | Parse signed VK Mini App launch params (`vk_user_id`, `vk_platform`, `vk_language`, `vk_app_id`); drop `sid` redirect |
| Implicit iframe session (`VK.api`) | Authenticated API calls | Explicit `VKWebAppGetAuthToken` (`photos`, optional `friends` & `groups` scopes) + `VKWebAppCallAPIMethod`; handle token expiry (error `5`) |
| `document.referrer` (`uidGid`, `albumId`) | Deep-link auto-run | Parse VK Mini App URL hash (`window.location.hash`, e.g., `#uidGid=...&albumId=...` via `https://vk.ru/app<ID>#...`) and subscribe to `VKWebAppChangeHash` / `VKWebAppSetLocation` |
| `wall.post` via `VK.api` | Publish top/selected photos to user wall | Migrate to **`VKWebAppShowWallPostBox`** (works natively on Desktop, Mobile Web, iOS, Android without needing restricted `wall` API token scope) |
| `storage.get` / `storage.set` | Onboarding/tips persistence | Migrate to **`VKWebAppStorageGet`** / **`VKWebAppStorageSet`** (+ `localStorage` fallback) |
| `VK.Widgets.Like` | Footer Like widget | Remove deprecated OpenAPI widget; use **`VKWebAppAddToFavorites`** / **`VKWebAppRecommend`** |
| Plain-text `#RatingLinkBox` + `window.open` | Share link & open original photo | Add **`VKWebAppShare`**, **`VKWebAppCopyText`** (with clipboard fallback), and **`VKWebAppOpenLink`** |
| *(New)* | Adaptive theme & safe area | Subscribe to **`VKWebAppUpdateConfig`** (`light`/`dark` appearance, viewport, safe-area insets) |

### Active VK API Methods
| VK API Method | Current Parameters / Batching | Platform Constraints & v5.199 Notes |
|---|---|---|
| `users.get` | `user_ids`, `fields: "first_name,last_name,screen_name,first_name_gen,last_name_gen"` | Also request `photo_100` (and `is_closed`/`can_access_closed`) for avatars & private-profile UX |
| `friends.get` | `user_id`, `count: 500`, `fields` | Requires `friends` scope; paginate if user has >500 friends; handle graceful degradation if user denies `friends` scope |
| `groups.get` | `user_id`, `count: 500`, `extended: 1` | Requires `groups` scope; paginate if >500 communities; handle graceful degradation if user denies `groups` scope |
| `groups.getById` | `group_ids` | **Breaking change in v5.199:** returns `{ groups: [...] }` instead of top-level array `[...]` |
| `utils.resolveScreenName` | `screen_name` | Resolves vanity names, `id*`, `club*`, `public*`, `event*`; enhance parser to also accept full `vk.com`/`vk.ru` URLs and raw numeric IDs |
| `photos.getAlbums` | `owner_id`, `need_system: 1`, optional `album_ids` | Fix legacy bug passing `album_ids: -7` for groups; handle private/closed profile errors (`15`, `30`, `200`) cleanly |
| `photos.get` | Chunks of 200 (`extended: 1`, `photo_sizes: 1`); `count: 0` for totals | Service albums (`wall`, `saved`, `profile`) or specific album ID; errors `15`/`30`/`200` mean inaccessible album/profile |
| `photos.getAll` | `count: 0` for total (`no_service_albums: 1`) | Used for progress count; handle errors `15`/`30`/`200` gracefully |
| `execute` (`queryAllRatedPhotos`) | 1× `API.photos.getAll(200)` + VKScript `likes.count >= minLikes` filter | Can be upgraded to batch multiple chunks (e.g., 5–10× `photos.getAll` or `photos.get` calls per `execute`) while respecting VK's 25-call limit and response size budget for much faster scanning of large profiles/communities |

---

## 4. Legacy Dependencies Audit & Redesign Recommendations

| Current Dependency | Current Role | Pain Points | Recommended Migration (Following MovePhotosVk 4.0) |
|---|---|---|---|
| **jQuery 2.2.4 & jQuery UI 1.11.4** (Google CDN) | DOM manipulation, deferreds, dropdowns, spinner, dialogs, progress bar | Obsolete, desktop-only, external CDN (`ajax.googleapis.com`) blocked/unreliable in RU & WebViews, clashes with VK UI | Replace with **React 19 + TypeScript (strict) + `@vkontakte/vkui` + `@vkontakte/icons` + Zustand** |
| **VK `xd_connection.js?2` & `VK.Widgets.Like`** | Legacy iframe API & Like widget | Deprecated/broken in VK Mini Apps & mobile WebViews | Replace with bundled **`@vkontakte/vk-bridge`** (`VKWebAppInit`, `VKWebAppGetAuthToken`, `VKWebAppCallAPIMethod`, `VKWebAppShowWallPostBox`, `VKWebAppShare`, `VKWebAppStorage*`, `VKWebAppAddToFavorites`/`Recommend`) |
| **Highslide JS** (`highslide-full.packed.js`, CSS, `graphics/`) | Full-size lightbox & slideshow | Unmaintained, fixed `800×600`, poor mobile touch UX, raw HTML string `onclick` | Replace with **`yet-another-react-lightbox`** (proven in MovePhotosVk 4.0): touch swipe, pinch-zoom, slideshow, keyboard shortcuts, album/date/likes/comments/reposts metadata, original VK link, and in-viewer selection toggle |
| **spin.js** | Full-screen spinner | Extra dependency, non-native styling | Replace with VKUI `<ScreenSpinner />` / `<Spinner />` |
| **HackTimer** (`HackTimer.min.js`, `HackTimerWorker.min.js`) | Monkey-patches `setTimeout`/`setInterval` via Web Worker | Fragile global patching, CSP incompatible | Move task scheduler & rate-limiter timers into a dedicated **Web Worker** (same pattern as `MovePhotosVk/src/workers/background.worker.ts`) |
| **RateLimit** (inline in `utils.js`) | Simple 3 req/sec throttle | No VK error `6`/`29` adaptive backoff, no abort/pause, no priority queue | Replace with MovePhotosVk-style token-bucket/sliding-window `RateLimiter` + `VkClient` with backoff, timeouts, stale-response elimination, and Zod schema validation |
| **`scripts/genprod.sh`** (`awk` + `uglifyjs`) | Concatenates & minifies scripts into `prod/` | No TypeScript, no bundling, no tests, no `vk-miniapps-deploy` | Replace with **Vite + TypeScript + Vitest + ESLint + `@vkontakte/vk-miniapps-deploy`** (`build/` → `index.html`) |

---

## 5. Technical & Non-Functional Requirements for Refactored Version

Modeled directly on the proven **MovePhotosVk 4.0** engineering standards:

### TR-01: Modern Frontend Stack & Clean Modular Architecture
- **Stack:** React 19 + TypeScript (strict) + `@vkontakte/vkui` + `@vkontakte/icons` + `@vkontakte/vk-bridge` + Zustand + Zod + `yet-another-react-lightbox` + Vite + Vitest + `@vkontakte/vk-miniapps-deploy`.
- **100% client-side static hosting:** No backend server; deployed via `vk-miniapps-deploy` (`dev` default, explicit `deploy:prod` for production).
- **Clean layer separation:**
  1. **Platform Layer** (`src/platform/`): VK Bridge wrapper, Mock VK Bridge for local dev/testing, launch param + hash parser, capability checks.
  2. **API & Reliability Layer** (`src/api/`): rate limiter, retry/backoff, `AbortController`, Zod response validators, VKScript `execute` builders, typed endpoints.
  3. **Task Engine & Background Worker** (`src/tasks/`, `src/workers/`): unthrottled Web Worker timer/orchestrator, Pause/Resume/Abort support, progress reporting.
  4. **Domain & State Layer** (`src/domain/`, `src/store/`): target resolution, deduplicated photo ranking/filtering/sorting, stats computation, Zustand store.
  5. **Storage & Preferences Layer** (`src/storage/`): VK Bridge Storage + `localStorage` fallback (+ optional IndexedDB if caching/history is desired).
  6. **Adaptive UI & i18n Layer** (`src/components/`, `src/i18n/`): VKUI adaptive layout, responsive photo grid, lightbox, RU/EN localization.

### TR-02: Adaptive UI (Desktop Web, Mobile Web, iOS & Android WebViews)
- Full support for `desktop_web`, `mobile_web`, `mobile_iphone`, `mobile_android`, and `mobile_ipad`.
- Dynamic VK appearance (`light`/`dark`), safe-area insets, and responsive layout via `VKWebAppUpdateConfig` + VKUI `ConfigProvider` / `AdaptivityProvider` / `AppRoot`.
- Responsive thumbnail grid (2–3 columns on mobile, 4–6+ columns on desktop) with lazy loading, retry on image error, and touch-friendly selection + lightbox gestures.

### TR-03: VK API Rate Limiting, Throughput & Large-Profile Performance
- Strict centralized rate limiting (default 3 req/sec) with adaptive exponential backoff + jitter on VK errors `6` (*Too many requests*) and `29` (*Rate limit reached*).
- Graceful handling of error `5` (expired token → pause + re-auth), error `14` (captcha), and privacy errors `15` / `30` / `200` (private/closed profile or restricted album → clear explanatory UI instead of hard crash).
- Preserve and enhance the **VKScript `execute` server-side threshold optimization** (dynamically raising `minLikes` as top-N fills, and optionally batching multiple `photos.getAll` / `photos.get` chunks per `execute` call) so scanning communities with tens of thousands of photos completes significantly faster without excessive memory use.

### TR-04: Network Reliability, Deduplication & Response Validation
- Configurable per-request timeout, exponential backoff retries on transient errors, and monotonic request/task cancellation tokens discarding stale responses.
- Strict runtime validation (**Zod**) on all VK API responses (handling v5.199 shapes like `groups.getById` returning `{ groups: [...] }`, optional `likes`/`comments`/`reposts`/`sizes`, and partial `execute_errors`).
- Deduplicate collected photos by `owner_id_photo_id` across `photos.getAll` and service albums (`wall`, `saved`, `profile`) so no photo appears twice in the rating.
- Connectivity awareness (`online`/`offline`): auto-pause active scans when offline and resume when reconnected.

### TR-05: Resumable & Cancellable Rating Task Engine
- Unified Task Engine (`idle` → `running` → `paused` → `completed` | `aborted` | `failed`) so users can **Cancel/Abort** or **Pause/Resume** long scans of huge profiles/communities at any time (and optionally inspect partial top results gathered so far!).
- Clear deterministic progress bar: percentage, scanned/total photos, current phase (e.g., *Regular albums → Wall → Saved → Profile → Album titles*), rated count, and ETA.
- Background browser tab execution via Web Worker (replacing `HackTimer`) + auto-pause on mobile WebView `pagehide`/`visibilitychange`.

### TR-06: Reliable Deep-Linking & Native VK Sharing
- Replace broken `document.referrer` deep-links with VK Mini App hash routing (`https://vk.ru/app<APP_ID>#uidGid=<screen_name>&albumId=<albumId>`), synced via `VKWebAppSetLocation` when target/album changes.
- Provide one-click **Copy Link** (`VKWebAppCopyText` + clipboard fallback), **Share** (`VKWebAppShare`), and **Post to Wall** (`VKWebAppShowWallPostBox` with up to 10 selected/top photos and localized caption).

### TR-07: Persistent Preferences & Localization
- Persist user settings, onboarding flags, and recent targets via `VKWebAppStorageGet`/`Set` with `localStorage` fallback.
- Bilingual **Russian + English (`i18n`)** auto-detected from `vk_language` (Russian default) with in-app switcher and built-in VKUI Help modal (matching MovePhotosVk 4.0).

### TR-08: Security, Privacy & Quality Assurance
- Zero raw HTML string interpolation / DOM-based HTML entity decoding (`$("<div>").html(...)`), eliminating all XSS vectors.
- Zero external CDN dependencies (bundle all scripts, styles, icons, and assets into `build/`).
- TypeScript strict mode, ESLint, Mock VK Bridge for local development, and automated Vitest unit + integration tests covering API client, rate limiter, validators, VKScript builders, ranking/dedup engine, and key UI flows.

---

## 6. Known Defects & Backlog Items Identified in Audit

### Bugs & Technical Debt Found in Current Source Code
1. **Obsolete VK Client API (`photoRating.html:26`, `photoRating.js:912-939`):** Uses `xd_connection.js?2`, `VK.init(..., '5.131')`, `viewer_id`/`sid`, `VK.Widgets.Like`, and `document.referrer` deep-links — broken/unsupported in modern VK Mini Apps and mobile WebViews.
2. **Group albums suppressed (`photoRating.js:373`):** Passes `album_ids: Settings.WallAlbumId` (`-7`) when `ownerId < 0`, hiding regular community albums from the album filter dropdown.
3. **Undefined `Settings.ProfileAlbumId` (`photoRating.js:356`):** Compares `albums[i].id == Settings.ProfileAlbumId` where `ProfileAlbumId` is never defined.
4. **No photo deduplication across `getAll` + service albums (`photoRating.js:589-605`):** Concatenates results from `photos.getAll`, `saved`, `wall`, and `profile` without deduplicating by photo ID, and `queryAllRatedPhotos` / `getTotalPhotosCount` lack graceful handling for private/closed profile errors (`15`, `30`, `200`).
5. **No cancel/abort during long scans (`photoRating.js:456-489`):** Disables all controls with no cancel button while scanning profiles/communities with tens of thousands of photos.
6. **`countLeft` decrement bug in `queryAllRatedPhotos` (`photoRating.js:818`):** Subtracts `response.items.length` (filtered count) instead of `progress` (fetched count) from `countLeft`.
7. **`RatingThreshold` spinner cap & unbound keyboard input (`photoRating.js:21, 85-87, 529-530`):** Hardcoded `max: 1000` clamps popular profiles/communities whose top-500 photos exceed 1,000 likes; typing into the input without clicking spinner arrows does not trigger filtering.
8. **Missing `"event"` type in `resolveUidGid` (`vkAppUtils.js:396`):** Rejects VK events (`resp.type === "event"`) despite `wallPostResults` explicitly supporting event wording (`"с мероприятия"`).
9. **`groups.getById` v5.199 breaking response shape (`vkAppUtils.js:397-400`):** Expects a bare array instead of `{ groups: [...] }`.
10. **Broken `storageGet` comma-separated keys loop (`vkApiWrapper.js:354-370`) & `rateRequest` condition (`vkAppUtils.js:457`):** Iterates characters of the string `"isWelcomed3,isRated3"` when initializing `myresp`, and compares `data[IsWelcomedKey] == "0"` instead of `!= "1"`.
11. **Missing fallback thumbnail image (`thumbsContainer.js:430`):** Falls back to `"logo150.png"` which does not exist in this repository (`blue-heart150.png` is used).
12. **XSS vulnerabilities (`vkAppUtils.js:14, 40, 67, 95, 122, 310`, `thumbsContainer.js:415-424`):** Uses `$("<div>").html(str).text()` on untrusted VK strings and injects raw album titles / photo descriptions into Highslide HTML captions and inline `onclick` attributes.
13. **External protocol-relative CDNs (`photoRating.html:17, 24-26`):** Depends on `//ajax.googleapis.com` and `//vk.com`.
14. **Uncaught `window.open` null dereference (`photoRating.js:212-213`, `thumbsContainer.js:412`):** Calls `myWindow.focus()` without null-checking when popup blockers or mobile WebViews block `window.open`.
15. **Fragile `queryAlbumsInfo` (`vkAppUtils.js:338-365`, `photoRating.js:511-557`):** Passes negative service album IDs without `need_system: 1` and fails the entire rating display if album-title lookup fails, even after all photos were successfully loaded.
16. **Silent `wallPostResults` & stale `vkIdEdit` reference (`photoRating.js:726-771`):** Calls `wallPost` with `silent = true` (no feedback on error/success) and reads `vkIdEdit.value` directly instead of the snapshot target that was actually rated.
17. **Fixed desktop-only layout (`photoRating.html:40`, `photoRating.css:141-158`, `highslide.config.js:12-18`):** Fixed `800px` body height, `550px` list height, `185×127px` tiles, `800×600` lightbox.
18. **Outdated help docs & cross-promo (`doc/wikiHelp.txt`, `photoRating.html:145-150`):** Help text still claims clicking a thumbnail opens the original photo (ignoring the later wall-post selection mode); footer promotes legacy `Перенос Фото 3.5` instead of `Move Photos 4.0` (`vk.ru/app54291183`).

### Backlog Items from `doc/TODO.txt`
- **Pending items:**
  - Video / quick-start "how to use" guide.
  - Visual polish (modern loading indicators, typography, styling).
- **Historically rejected ("No go"):**
  - Donate button to disable ads.
  - Using `Enter` alone to auto-start rating (though modern UX should support `Enter` in the ID input to resolve the target cleanly).

---

## 7. Resolved Design Decisions (Confirmed Baseline for v3.0 Requirements)

The following decisions were confirmed during the requirements alignment interview and serve as the locked inputs for the formal [Requirements & Architecture Specification](./requirements_and_architecture.md):

0. **Git workflow:** Develop the refactored v3.0 application on the `work` branch in `PhotoRatingVk`, keeping `master` untouched as the legacy baseline.
1. **Target VK App ID, branding & deployment:** **"Рейтинг фото 3.0" / "Photo Rating 3.0"** (`v3.0.1`), targeting VK Mini App **`app_id: 54931713`** (`https://vk.ru/app54931713`), deployed via `@vkontakte/vk-miniapps-deploy` (`build/` → `index.html`) with `PhotoRatingVk/AGENTS.md` enforcing `dev`-only default deploys (`npm run deploy`), explicit production deploys (`npm run deploy:prod`), and version revision bumps (`3.0.1` → `3.0.2`) on every upload.
2. **Ranking modes & Top-N cap:** Support **Likes** (default), **Comments**, **Reposts**, **Combined Engagement** (`likes + comments * 2 + reposts * 3`), and **Date**; selectable Top-N cap (`100` / `500` default / `1,000` / `All` with 500-photo pagination when >500), backed by VKScript `execute` server-side metric pruning when bounded.
3. **Auth scopes & unified searchable target picker:** Request `photos,friends,groups` on launch (with graceful fallback to `photos` if `friends` or `groups` are denied); replace the 3 legacy dropdowns with a compact target card (avatar + name + type badge) opening a searchable modal with tabs: **Friends (incl. Me)**, **Communities**, **By Link / ID** (accepting full `vk.ru`/`vk.com`/`m.vk.com` URLs, screen names, `id`/`club`/`public`/`event`, and numeric IDs), and **Recent targets** (persisted in VK Storage).
4. **Service album toggles & pre/post-scan filters:** Default all applicable service albums ON (**Wall**, **Profile**, **Saved** for users; **Wall** & **Profile** for communities) with quick toggles; support **both pre-scan Date Range** (for accurate period rankings like *"Best photos of 2026"*) and **instant post-scan client filters** (uncapped Min Likes/Comments/Reposts, Date Range, Description search, and Album filter within All-Albums results), persisted via VK Bridge Storage (`localStorage` fallback).
5. **Wall posting, Story sharing & adaptive export:**
   - **Wall Post:** `VKWebAppShowWallPostBox` attaching selected photos (first 10 if >10, or Top 10 if 0 selected, with clear `X/10` indicator) and a deep-link back to the rating.
   - **Story Sharing:** Canvas-generated 9:16 **Story Rating Card** (target name, album/period, Top 4/6/9 or selected photos with `❤` badges) sent as `blob` to `VKWebAppShowStoryBox` with a clickable deep-link attachment (automatic fallback to `#1`/selected photo direct `url` if canvas CORS fails), plus single-photo Story share inside Lightbox.
   - **Export:** Client-side ZIP archive (`fflate`: max-res images + `index.html` + `metadata.json`) on desktop/capable browsers with automatic standalone HTML gallery fallback in restricted mobile WebViews (exports all selected photos, or all filtered rated photos if 0 selected).
6. **Thumbnail click & selection ergonomics:** Clicking/tapping a photo opens the responsive Lightbox (`yet-another-react-lightbox` with swipe, pinch-zoom, slideshow, metadata, original VK link, single-photo Story share, and `Space` selection toggle); explicit corner checkbox (plus `Shift+Click`, long-press, and `Top 10` / `Page` / `Clear` toolbar) toggles selection with **no 10-photo selection cap**.
7. **Scan resilience & throughput:** Support **Pause/Resume** + **Stop & Show Partial Results**; persist paused scan checkpoints in **IndexedDB** (surviving mobile WebView reloads/suspensions) + short-lived in-session cache of completed ratings; upgrade VKScript `execute` to multi-chunk batching (up to `5×200 = 1,000` photos/call with dynamic step-down fallback) for ~5× faster scans of large profiles/communities.
8. **Deep-linking, localization & clean footer:** Hash deep-links (`https://vk.ru/app54931713#uidGid=...&albumId=...&sort=...&from=...&to=...`) auto-start rating on open (with Pause/Stop available); full **RU + EN (`i18n`)** auto-detected from `vk_language` (Russian default); built-in VKUI Help modal; VK Bridge native Favorite/Recommend/Share actions; **no cross-promo** in footer.
9. **Repository & architecture alignment:** Keep `PhotoRatingVk` as a standalone repository mirroring MovePhotosVk 4.0's proven stack and modular layout (`src/platform`, `src/api`, `src/workers`, `src/tasks`, `src/storage`, `src/domain`, `src/store`, `src/i18n`, `src/components`), leaving legacy `source/` untouched for reference during development.
