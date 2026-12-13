# PhotoRatingVk 3.0 — Software Requirements & Technical Architecture Specification

| Metadata | Value |
|---|---|
| **Application Name** | Рейтинг фото 3.0 / Photo Rating 3.0 |
| **Version** | `3.0.1` (increment last segment on every VK Mini Apps upload) |
| **Platform** | VK Mini Apps (`vk.ru` Desktop Web, `m.vk.ru` Mobile Web, VK iOS / Android / iPad WebViews) |
| **Target VK App ID** | `54931713` ([https://vk.ru/app54931713](https://vk.ru/app54931713)) |
| **Legacy Reference App** | Рейтинг фото 2.x (`https://vk.ru/ratingphoto2`, archived in `source/`) |
| **Development Branch** | `work` (leaving `master` untouched as legacy baseline) |
| **Baseline Reference** | [baseline_features.md](./baseline_features.md) |
| **Architecture Reference** | MovePhotosVk 4.0 (proven React 19 + TypeScript + VKUI + VK Bridge architecture) |
| **Target Stack** | React 19, TypeScript (strict), `@vkontakte/vkui`, `@vkontakte/icons`, `@vkontakte/vk-bridge`, Zustand, Zod, `idb`, `fflate`, `yet-another-react-lightbox`, Vite, Vitest |
| **Hosting & Deploy** | VK Mini Apps Static Hosting via `@vkontakte/vk-miniapps-deploy` (`build/` → `index.html`; `dev` default, explicit `deploy:prod` for production) |

---

## 1. Scope, Goals & Non-Goals

### 1.1 Objectives
PhotoRatingVk 3.0 is a ground-up refactoring of legacy PhotoRatingVk 2.x that migrates off obsolete VK iframe APIs and delivers a modern, fast, mobile-first VK Mini App modeled on **MovePhotosVk 4.0**:
- Migrate off legacy ES5, jQuery 2.2.4, jQuery UI 1.11.4, Google CDNs, `xd_connection.js?2` (`VK.init` / `VK.api` v5.131), `VK.Widgets.Like`, Highslide JS, `spin.js`, and `HackTimer` to **React 19 + TypeScript + VKUI + `@vkontakte/vk-bridge` (API v5.199)**.
- Deliver a genuinely **adaptive UI** across Desktop Web, Mobile Web, and native VK iOS/Android/iPad WebViews with dynamic light/dark appearance and safe-area support.
- Replace the 3 legacy dropdowns with a **unified searchable Target Picker** (Friends incl. Me, Communities, By Link/ID, Recent targets) supporting full VK URLs, screen names, `id`/`club`/`public`/`event`, and numeric IDs.
- Upgrade the **Rating Engine** with multi-metric ranking (**Combined Engagement** default, **Likes**, **Comments**, **Reposts**, **Date**), configurable **Top-N cap** (`50` / `100` / `200` / `300` / `500` / `1,000` / `5,000` / `10,000` / `All`), **Service Album toggles** (Wall / Profile / Saved), **pre-scan Date Range** (e.g., *"Best photos of 2026"*), **instant post-scan filters**, **photo deduplication**, and **lightweight `O(chunks)` VKScript `execute` batching** (`3×200` photos/call with dynamic step-down to direct API calls).
- Provide a unified **Task Engine** with **Pause/Resume** (IndexedDB checkpoints surviving reloads/mobile suspension), **Stop & Show Partial Results**, and **Background Browser Tab execution** (Web Worker).
- Resolve thumbnail click ambiguity (tap opens Lightbox, explicit corner checkbox + toolbar handles unlimited selection) and add **VK Story Rating Card sharing (`VKWebAppShowStoryBox`)**, **hash deep-linking (`#uidGid=...`)**, **client-side ZIP / HTML Gallery Export**, and **RU + EN localization (`i18n`)**.

### 1.2 Explicit Non-Goals (Out of Scope)
- **No backend server:** The application remains 100% client-side static assets hosted on VK Mini Apps hosting (`vk-miniapps-deploy`).
- **No VK album mutations / Undo stack:** PhotoRatingVk is strictly read-only on VK photo albums (no `photos.move`, `photos.createAlbum`, `photos.reorderPhotos`, or `photos.delete`); unused MovePhotosVk utilities (`F-11`) are excluded.
- **No cross-promotion or custom ads:** Footer contains no cross-promo banners to other apps and no ad/donate toggles.
- **No Wall Post publishing (`VKWebAppShowWallPostBox`):** Removed after VK deprecated/ended support for `VKWebAppShowWallPostBox` in Mini Apps (Nov 2024); replaced by 9:16 Story Rating Cards (`VKWebAppShowStoryBox`), deep-link sharing (`VKWebAppShare`), and ZIP/HTML export.
- **No legacy `xd_connection.js` / `document.referrer` / `sid` redirect logic:** Replaced cleanly by VK Mini Apps launch params and `#hash` deep-linking.

---

## 2. Functional Requirements (`FR-01` – `FR-11`)

### FR-01: App Launch, Authentication, Platform Lifecycle & Deep-Link Auto-Run
- **FR-01.1 (Launch params & hash routing):** Safely parse VK Mini App launch query parameters (`vk_user_id`, `vk_platform`, `vk_language`, `vk_app_id`) and URL hash parameters (`#uidGid=<id>&albumId=<id>&sort=<metric>&from=<YYYY-MM-DD>&to=<YYYY-MM-DD>`). Subscribe to `VKWebAppChangeHash` for in-session hash updates.
- **FR-01.2 (VK Bridge init & theme sync):** Call `VKWebAppInit` on startup and subscribe to `VKWebAppUpdateConfig` for `appearance` (`light`/`dark`), viewport, and safe-area insets.
- **FR-01.3 (Authorization with graceful scope degradation):**
  - Request user access token via `VKWebAppGetAuthToken` with `app_id: 54931713` and `scope: "photos,friends,groups"`.
  - If the user declines combined scopes or VK rejects optional scopes, retry with `scope: "photos"` and operate cleanly in degraded mode: `"Me"` and `"By Link / ID"` remain fully functional, while the Friends and Communities picker tabs display a clear VKUI `<Placeholder>` with a **"Grant permission"** button to re-request `friends` / `groups`.
- **FR-01.4 (Token expiry recovery):** If VK API returns error code `5` (expired/invalid token) mid-session or mid-scan, automatically pause the active scan, prompt re-authorization via `VKWebAppGetAuthToken`, and allow seamless Resume without losing scan progress.
- **FR-01.5 (Deep-link auto-run):**
  - If `#uidGid` is present on launch, resolve the target entity, apply optional `#albumId`, `#sort`, `#from`, and `#to` parameters, and **automatically start the rating scan** (with Pause and Stop controls visible immediately).
  - If `#uidGid` fails to resolve or is absent, select the current user (`"Me"`) by default and load their albums.
- **FR-01.6 (Recoverable startup error):** On unrecoverable init failure, show a VKUI `<Placeholder>` with diagnostic message and a **"Retry"** button (never permanently lock controls).

### FR-02: Unified Searchable Target Picker & Recent Targets
- **FR-02.1 (Compact target bar):** Display the active target as a compact interactive card showing avatar (`photo_100` fallback icon), display name, handle/ID, community type badge (`User` / `Group` / `Public` / `Event`), and closed-profile indicator when `is_closed && !can_access_closed`, plus a **"Change"** action opening the Target Picker modal/sheet.
- **FR-02.2 (Tabbed searchable modal):** Replaces legacy `#vkUserList`, `#vkGroupList`, and `#vkIdEdit` with a single responsive VKUI `<ModalPage>` featuring instant search filtering and 4 tabs:
  1. **Friends (incl. Me):** Current user pinned at top (`"Me"`), followed by active friends (`friends.get`, paginated in chunks of 500 if `count > 500`, `deactivated` filtered out, sorted alphabetically, XSS-safe plain text).
  2. **Communities:** User's active joined communities (`groups.get` with `extended: 1`, paginated in chunks of 500 if `count > 500`, `deactivated` filtered out, sorted alphabetically).
  3. **By Link / ID:** Free-text input with `Enter` submit and Resolve button accepting:
     - Full VK URLs (`https://vk.ru/durov`, `https://vk.com/id105876`, `https://m.vk.ru/club32411977?...`, `vk.ru/public...`, `vk.ru/event...`)
     - Prefixed identifiers (`id105876`, `club32411977`, `public...`, `event...`)
     - Raw numeric IDs (`105876` for user, `-45558877` for community)
     - Vanity screen names (`durov`, `tproger`) via `utils.resolveScreenName`
     - Handles **`user`**, **`group`**, **`page`**, and **`event`** (fixing legacy bug #8) and v5.199 `groups.getById` `{ groups: [...] }` response shape (fixing legacy bug #9).
  4. **Recent:** Up to **15** recently rated targets (storing `ownerId`, `screenName`, `title`, `avatarUrl`, `entityType`, `groupType`, `lastUsedAt`) persisted in VK Bridge Storage (`localStorage` fallback), with one-click select and individual/all clear.
- **FR-02.3 (Private / closed profile handling):** If a resolved user or community has `is_closed === true && can_access_closed === false`, display a clear informational banner explaining that VK privacy settings restrict access to their photos rather than throwing cryptic API errors.

### FR-03: Album Scope & Service Album Toggles
- **FR-03.1 (Album list retrieval):** Fetch target's albums via `photos.getAlbums` with `owner_id` and `need_system: 1` (**without** passing `album_ids: -7` for communities, fixing legacy bug #2). Cache per `ownerId` in memory with an explicit Refresh button.
- **FR-03.2 (Album selector):**
  - Default entry: **`(All Albums)`** (`albumId = 'all'`).
  - Applicable service albums placed next (`Wall` `-7`, `Profile` `-6`, `Saved` `-15` for users; `Wall` `-7`, `Profile` `-6` for communities; hide Tagged `-9000` if inaccessible/unsupported).
  - Regular albums sorted alphabetically (locale-aware) with photo counts shown inline.
- **FR-03.3 (Service album toggles for All Albums mode):**
  - When `(All Albums)` is selected, expose quick toggles (default **all applicable ON**):
    - **Wall (`-7`)** — users & communities
    - **Profile (`-6`)** — users & communities
    - **Saved (`-15`)** — users only (auto-hidden/disabled for communities; silently skipped with 0 photos if VK returns error `15`/`200` for another user's private Saved album)
  - Persisted in user preferences.

### FR-04: Multi-Metric Rating Engine & Multi-Chunk VKScript Optimization
- **FR-04.1 (Ranking metrics):**
  1. **Combined Engagement (`engagement`)** — `photo.likes.count + photo.comments.count * 2 + photo.reposts.count * 3` *(default, first option)*
  2. **Likes (`likes`)** — `photo.likes.count`
  3. **Comments (`comments`)** — `photo.comments.count`
  4. **Reposts (`reposts`)** — `photo.reposts.count`
  5. **Date (`date`)** — `photo.date` (newest first by default; reversible)
- **FR-04.2 (Configurable Top-N limit):**
  - User-selectable cap: **`50`**, **`100`**, **`200`**, **`300`**, **`500`** *(default)*, **`1,000`**, **`5,000`**, **`10,000`**, or **`All`** (no cap; results paginated in 500-photo pages when `> 500`).
  - For engagement-based metrics (`engagement`, `likes`, `comments`, `reposts`), exclude 0-score photos by default (matching legacy `>= 1` rule; user can inspect total scanned vs. rated vs. displayed).
- **FR-04.3 (Multi-chunk `O(chunks)` VKScript `execute` scanning):**
  - **All Albums mode:** Queries totals (`count: 0`) across enabled sources (`photos.getAll(no_service_albums: 1)` + enabled service albums `wall`, `profile`, `saved`) to compute deterministic progress. Scans each enabled source via lightweight `O(chunks)` VKScript `execute` batching up to **3×200 = 600 photos per `execute` call** (no per-photo loop inside VKScript to stay well under VK's ~1,000-op Error 13 cap; auto-stepping down `3 → 2 → 1 → direct 200 → direct 100` on VK payload/timeout error).
  - **Single Album mode:** Queries album total (`photos.get(count: 0)`) and scans via the same multi-chunk `scanAlbumPhotosBatch` `execute` builder.
  - **Client-side pre-scan date filtering & dynamic Top-N pruning:**
    - Applies optional **pre-scan Date Range** (`dateFromTs <= photo.date <= dateToTs`) before scoring so period ratings (e.g., *"Best photos of 2026"*) accurately find the true Top-N for that date range across the entire archive.
    - When Top-N is bounded, dynamically raises `currentMinScore` to the Nth-best photo's score as batches arrive, keeping memory usage bounded even on 100,000-photo communities.
  - **Photo deduplication:** Deduplicate photos across `photos.getAll` and service albums by canonical key `${owner_id}_${id}` (fixing legacy bug #4).
  - **Resilient album title enrichment:** Populate `album_id -> title` map from cached `photos.getAlbums` first, querying missing album IDs via `photos.getAlbums(album_ids: ..., need_system: 1)` in chunks of 100 only as needed; if enrichment partially fails, degrade gracefully to fallback labels (`"Album #ID"` / localized service album name) without aborting rating display (fixing legacy bug #15).
- **FR-04.4 (Post-scan metric switching):**
  - Switching ranking metric after a scan immediately re-sorts the loaded photos locally.
  - If the completed scan was server-pruned under a *different* bounded metric (e.g., scanned Top 500 by Likes and switched to Comments), display a non-blocking VKUI `<Banner>` offering one-click **"Re-scan globally by Comments"** so results are never silently misleading.

### FR-05: Pre-Scan & Instant Post-Scan Filtering and Counters
- **FR-05.1 (Stats & counters summary):** Display clear live metrics above the grid: **Scanned / Total**, **Rated (score > 0)**, **Shown (after filters)**, and active filter chips.
- **FR-05.2 (Pre-scan filter):**
  - **Date Range (`dateFrom` / `dateTo`):** Configurable before scanning (with quick presets like *This Year*, *Last Year*, *Last 30 Days*, *All Time*) and passed directly into VKScript `execute`.
- **FR-05.3 (Instant post-scan client filters):**
  - **Min metric threshold (Likes / Comments / Reposts):** Uncapped numeric input + stepper (fixing legacy `max: 1000` cap and unbound keyboard input, bug #7); debounced (`300ms`) client-side filtering without re-querying VK API.
  - **Date Range:** Further narrow loaded results client-side.
  - **Description text search:** Case-insensitive debounced substring match against `photo.text`.
  - **Album filter (in All Albums mode):** Narrow loaded All-Albums results to a specific album present in the result set without re-scanning.
  - Active filter badge with one-click **"Reset filters"**.
- **FR-05.4 (Preference persistence):** Persist default ranking metric, Top-N cap, service album toggles, and filter preferences in VK Bridge Storage (`localStorage` fallback).

### FR-06: Adaptive Photo Grid, Pagination & Unambiguous Selection Workflows
- **FR-06.1 (Responsive thumbnail grid):**
  - Fluid CSS Grid (2–3 columns on mobile, 4–6+ columns on desktop) with native lazy loading, throttled error retries (up to 3 retries), and bundled fallback placeholder (`blue-heart150.png`, fixing legacy bug #11).
  - Thumbnail size selection from VK `sizes` with preference `['p', 'o', 'm', 's']` (or `'q'`/`'r'` on HiDPI).
  - **Per-card overlays:**
    - Top-left rank + active metric badge (e.g., `#1 · ❤ 412` or `💬 38` / `📢 15`).
    - Top-right explicit **selection checkbox** button (large touch target ≥ 36×36px).
    - Subtle bottom caption/tooltip on desktop hover with description preview & album name.
- **FR-06.2 (Pagination for large Top-N / All):**
  - When filtered results exceed `500` photos (`Top 1,000` or `All`), paginate cleanly in explicit **500-photo pages** with Prev/Next and direct page jump (reusing MovePhotosVk's `PaginationBar`).
- **FR-06.3 (Unambiguous click & selection ergonomics):**
  - **Tap/click photo body:** Always opens the fullscreen **Lightbox** at that photo (resolving legacy click ambiguity).
  - **Tap/click corner checkbox:** Toggles selection of that photo.
  - **Range & bulk selection (NO 10-photo cap):**
    - Desktop **`Shift+Click`** on checkboxes selects/deselects a contiguous range.
    - Mobile **long-press** on a card toggles selection cleanly without interfering with vertical scroll.
    - Toolbar quick actions: **`Top 10`** (selects first 10 filtered photos for quick wall posting), **`Page`** (select/deselect current page), **`All`** (when filtered count > page), and **`Clear`**.
    - Inside Lightbox: **`Space`** hotkey or header checkbox toggles selection synced live with the grid.

### FR-07: Full-Size Photo Lightbox & Slideshow
- **FR-07.1 (Responsive Lightbox):** Built on `yet-another-react-lightbox` (with Zoom & Slideshow plugins) over the current filtered page.
- **FR-07.2 (Image quality):** Highest available size preference `['w', 'z', 'y', 'x']`.
- **FR-07.3 (Controls & gestures):** Touch horizontal swipe, pinch-zoom, double-tap zoom, swipe-to-close; Desktop `←`/`→`, `Esc`, `Space` (toggle selection), auto-slideshow Play/Pause (5s default interval).
- **FR-07.4 (Metadata & actions bar):**
  - Top toolbar: **Select** toggle (`Space` hotkey synced live with grid), Zoom buttons (omitted on Android where pinch-to-zoom / double-tap zoom is used so controls fit cleanly), Slideshow, and Close button.
  - Bottom frosted overlay footer: `#Rank (X / Y)`, `❤ likes`, `💬 comments`, `📢 reposts`, album title, upload timestamp (`YYYY.MM.DD HH:MM:SS`), resolution (`WxH`), photo description, and **"Open original in VK"** link (`https://vk.ru/photo<owner_id>_<id>`).

### FR-08: Wall Post Publishing *(Removed — Deprecated by VK Platform)*
- `VKWebAppShowWallPostBox` was deprecated by VK Mini Apps (Nov 2024) and removed from PhotoRatingVk 3.0. Users share selected or top-rated photos via **VK Story Rating Cards (`FR-09`)**, **Deep-Link Share/Copy (`FR-09.4`)**, and **ZIP/HTML Export (`FR-10`)**.

### FR-09: VK Story Sharing (`VKWebAppShowStoryBox`) & Hash Deep-Linking
- **FR-09.1 (Canvas 9:16 Story Rating Card):**
  - Generates a crisp `1080×1920` vertical Rating Card on `<canvas>`:
    - Adaptive gradient card backdrop matching current VK theme (`light`/`dark`).
    - Header line 1: target circular avatar (if CORS permits) and rated user/community display name (`target.title`).
    - Header line 2: localized descriptive caption showing **"Best photos · by <metric>"** / **"Лучшие фото · по <метрике>"** (or **"Latest photos"** / **"Последние фото"** when sorted by date), plus optional **date range** (readable preset like `last year` / `this year` / `last 30 days` or custom dates; omitted if not set) and optional **album name** (only when a specific album is selected; omitted for `All albums`), e.g. `Best photos · by engagement · last year`.
    - Photo collage layout adapting cleanly to available photos: uses exact selected photos (`1` hero card or `2–9` collage with true `#rank` badges) if any are selected, otherwise balanced Top `1 / 4 / 6 / 9` rated photos with rounded corners, center-cover crop, and per-tile `#rank` + metric badge.
    - Subtle `"Рейтинг фото 3.0"` / `"Photo Rating 3.0"` footer watermark.
  - Exports canvas as JPEG data URL (`blob`) and opens `VKWebAppShowStoryBox` with `background_type: 'image'` and clickable deep-link attachment `{ text: 'open', type: 'url', url: deepLinkUrl }`.
- **FR-09.2 (Automatic CORS fallback):** If canvas image fetching fails due to CORS restrictions on a given host/WebView, automatically falls back to `VKWebAppShowStoryBox` using the direct HTTPS `url` of the `#1` (or first selected) photo plus the clickable deep-link attachment.
- **FR-09.3 (Single-photo or multi-photo Story selection):** Selecting 1 photo in the grid or Lightbox and tapping **Story** in the bottom action bar renders a single-photo hero Story card; selecting 2–9 photos renders a collage of those exact selections.
- **FR-09.4 (Deep-linking & sharing bar):**
  - Canonical hash URL: `https://vk.ru/app54931713#uidGid=<screen_name>&albumId=<albumId>&sort=<metric>` (plus optional `&from=YYYY-MM-DD&to=YYYY-MM-DD`).
  - Syncs current VK Mini App location hash via `VKWebAppSetLocation`.
  - Provides one-click **Copy Link** (`VKWebAppCopyText` + `navigator.clipboard` fallback + confirmation snackbar) and native **Share** (`VKWebAppShare`).

### FR-10: Adaptive Local Export (ZIP & Mobile HTML Fallback)
- **FR-10.1 (Selection scope):** Exports **all selected photos** (with no 10-photo cap), or **all currently filtered rated photos** if 0 photos are selected.
- **FR-10.2 (Desktop / capable browser ZIP export):** Downloads selected photos at max available resolution with throttled concurrency, Pause/Resume/Abort, and progress bar, packaging client-side via `fflate` into `<target>_rating_<date>.zip` containing:
  - `photos/0001_likes412_<photo_id>.jpg`, ...
  - `index.html` (offline-viewable ranked gallery with rank badges, likes/comments/reposts, dates, album names, and descriptions)
  - `metadata.json` (structured rating metadata, target info, ranking criteria, and photo array)
- **FR-10.3 (Restricted Mobile WebView / CORS fallback):** Automatically detects restricted mobile VK WebViews or CORS fetch blocks and offers a lightweight standalone downloadable **HTML Gallery** (`rating_<target>.html` referencing VK photo URLs + full metadata) or clear batch guidance.

### FR-11: Localization (`i18n`), Built-In Help, Engagement & Clean Footer
- **FR-11.1 (Bilingual RU + EN):** Auto-detect language from `vk_language` (`ru`/`uk`/`be`/`kz` → Russian; others → English) with manual switcher in Settings persisted in VK Bridge Storage.
- **FR-11.2 (Onboarding & built-in Help):**
  - First-run Welcome modal (persisted in VK Bridge Storage, fixing legacy `storageGet` bug #10).
  - Built-in VKUI **Help Modal** covering Target Picker, Ranking Metrics & Period Ratings, Service Albums & Filters, Wall Post & Story Cards, Export, and Privacy/Closed Profiles (replacing outdated `wikiHelp.txt`), with link to support community `https://vk.ru/club45558877`.
- **FR-11.3 (VK Bridge engagement & clean footer — NO cross-promo):**
  - Remove legacy `VK.Widgets.Like` and remove the cross-promo banner.
  - Provide native VK Bridge actions (**Add to Favorites** `VKWebAppAddToFavorites`, **Recommend** `VKWebAppRecommend`, **Share** `VKWebAppShare`).
  - Clean footer: `© Leonid Azarenkov` (`https://vk.ru/id105876`), version `v3.0.1`, Help button, and Support link (`https://vk.ru/club45558877`).

---

## 3. Non-Functional & Technical Requirements (`NFR-01` – `NFR-08`)

| ID | Requirement | Target / Enforcement |
|---|---|---|
| **NFR-01** | **VK API Rate Limiting & Throughput** | Strict **≤ 3 requests/second** per user token via token-bucket scheduler; lightweight `O(chunks)` VKScript `execute` (up to `3×200 = 600` photos/call, dynamic step-down `3 → 2 → 1 → direct 200 → direct 100`); automatic exponential backoff + jitter on VK error `6` and `29`. |
| **NFR-02** | **Network Reliability & Deduplication** | Per-request timeout (initial 4s, multiplier 2×, max 30s, up to 4 retries); monotonic `attemptId` + `AbortController` discards stale/duplicate responses; `online`/`offline` listeners auto-pause and allow resume; photo deduplication by `${owner_id}_${id}`. |
| **NFR-03** | **Strict Response Validation** | 100% of VK API responses validated at runtime with **Zod** schemas (including v5.199 `groups.getById` `{ groups }` shape, `utils.resolveScreenName` empty-array miss, optional `likes`/`comments`/`reposts`, and `execute_errors`). Malformed/truncated payloads trigger transient retry rather than crashing UI. |
| **NFR-04** | **Resumable Scan Engine & Partial Results** | Unified task state machine supporting **Pause/Resume** (checkpoints persisted in IndexedDB after each batch and on `visibilitychange`/`pagehide`), **Stop & Show Partial Results**, and short-lived in-session LRU cache (last 5 completed ratings). |
| **NFR-05** | **Background Browser Tab Execution** | Dedicated **Web Worker** generates unthrottled scheduler ticks so large-profile scans keep full 3 req/sec throughput in hidden desktop tabs (replacing `HackTimer`); Web Locks API discourages tab discard; `document.title` shows live `[42%]` progress. |
| **NFR-06** | **Adaptive UI & Performance** | Seamless rendering across `desktop_web`, `mobile_web`, `mobile_iphone`, `mobile_android`, `mobile_ipad`; light/dark VKUI sync; initial JS bundle < 350 KB gzipped; 500-photo grid render < 100ms; bounded memory via server-side pruning on bounded Top-N scans. |
| **NFR-07** | **Persistent Preferences** | Schema-versioned preferences & Recent Targets stored in **VK Bridge Storage** (`VKWebAppStorageGet`/`Set`, strictly < 4 KB per key) with synchronous `localStorage` fallback. |
| **NFR-08** | **Security, Domain & Code Quality** | Zero `dangerouslySetInnerHTML`, zero raw HTML concatenation, zero external CDN `<script>`/`<link>` tags; always use `vk.ru` (never `vk.com`) for all outgoing links; TypeScript `strict: true`; ESLint clean; comprehensive Vitest unit & integration tests. |

---

## 4. System Architecture

### 4.1 High-Level Component Diagram

```mermaid
flowchart TD
    UI["Adaptive VKUI Layer (Desktop / Mobile / WebView)"]
    Picker["Unified Searchable Target Picker"]
    Lightbox["Responsive Lightbox & Slideshow"]
    StoryGen["Canvas 9:16 Story Card Generator"]
    ExportSvc["Adaptive Export (fflate ZIP / HTML Fallback)"]
    Store["Zustand State Stores + Session Rating LRU"]
    Prefs["Preferences & Recent Targets (VK Bridge Storage + localStorage)"]
    TaskMgr["Task Engine (Pause / Resume / Stop-Partial)"]
    IDB["IndexedDB (Scan Checkpoints)"]
    Worker["Web Worker (Unthrottled Rate-Limiter & Task Ticks)"]
    ApiClient["Reliable VK API Client (Rate Limiter + Retry + Dedup + Zod)"]
    Bridge["VK Bridge Adapter (@vkontakte/vk-bridge)"]
    VK["VK API v5.199 & VK CDN"]

    UI --> Picker
    UI --> Lightbox
    UI --> StoryGen
    UI --> ExportSvc
    UI --> Store
    UI --> TaskMgr
    Store --> Prefs
    Prefs --> Bridge
    TaskMgr --> IDB
    TaskMgr <--> Worker
    TaskMgr --> ApiClient
    Store --> ApiClient
    ApiClient --> Bridge
    StoryGen --> Bridge
    Bridge --> VK
    StoryGen -->|"CORS Image Fetch"| VK
    ExportSvc -->|"CORS Max-Res Fetch"| VK
```

### 4.2 Target Repository Structure (`src/` alongside untouched `source/`)

```text
PhotoRatingVk/
├── AGENTS.md                              # VK Mini Apps deployment & revision-bump guardrails (app_id: 54931713)
├── doc/
│   ├── baseline_features.md               # Locked functional baseline & audit
│   ├── requirements_and_architecture.md   # This specification
│   ├── TODO.txt                           # Legacy backlog (reference)
│   └── wikiHelp.txt                       # Legacy help (reference)
├── source/                                # Legacy v2.x untouched for reference
├── public/                                # Bundled icons & fallback thumbnail (blue-heart150.png)
├── index.html                             # Vite entry point (builds to build/index.html)
├── vite.config.ts                         # Vite build -> build/, Web Worker bundling, Vitest config
├── tsconfig.json                          # Project references
├── tsconfig.app.json                      # strict: true, ES2022 + DOM + WebWorker
├── tsconfig.node.json
├── eslint.config.js
├── vk-hosting-config.json                 # app_id: 54931713, static_path: build, index.html
├── package.json                           # React 19, VKUI 8, VK Bridge 3, Vite 6, Vitest 3, vk-miniapps-deploy
└── src/
    ├── main.tsx                           # VKWebAppInit, ConfigProvider, AdaptivityProvider, AppRoot
    ├── App.tsx                            # Root SplitLayout / Modals / Task Banner / Bottom Action Bar
    ├── config/
    │   └── constants.ts                   # APP_ID=54931713, APP_VERSION='3.0.1', API_VERSION='5.199', limits
    ├── i18n/
    │   ├── index.tsx                      # Typed t() hook/provider + language switcher
    │   ├── detect.ts                      # vk_language auto-detection
    │   ├── ru.ts
    │   ├── en.ts
    │   └── helpContent.ts                 # Structured RU/EN in-app Help sections
    ├── platform/
    │   ├── vkBridge.ts                    # Typed VK Bridge adapter (Auth, API, Story, Share, Storage, Hash)
    │   ├── mockBridge.ts                  # Rich Mock VK Bridge for local dev & integration tests
    │   ├── launchParams.ts                # Safe parser for launch query params & #hash deep-links
    │   └── capabilities.ts                # Platform, Canvas/CORS, and Blob download detection
    ├── api/
    │   ├── rateLimiter.ts                 # Token-bucket queue (3 req/s) + priority lanes + Worker tick
    │   ├── errors.ts                      # Typed VkApiError & error classification helpers
    │   ├── vkClient.ts                    # Timeout, exponential backoff+jitter, attemptId dedup, token refresh
    │   ├── validators.ts                  # Zod schemas (v5.199 users, friends, groups, resolveScreenName, photos, execute)
    │   ├── vkScripts.ts                   # Multi-chunk VKScript builders (scanAllPhotosBatch, scanAlbumPhotosBatch)
    │   └── endpoints.ts                   # Typed VK API endpoints
    ├── workers/
    │   ├── background.worker.ts           # Unthrottled interval/delay ticks for RateLimiter & TaskEngine
    │   ├── protocol.ts                    # Typed Worker messages
    │   └── workerClient.ts                # RPC client + main-thread setTimeout fallback
    ├── storage/
    │   ├── preferencesStore.ts            # VKWebAppStorageGet/Set + localStorage fallback (prefs + recent targets)
    │   └── taskDb.ts                      # IndexedDB ('photorating-vk-db') for resumable scan checkpoints
    ├── domain/
    │   ├── types.ts                       # Core interfaces (RatingTarget, VkPhoto, RankingMetric, FilterCriteria)
    │   ├── targetParser.ts                # Parse VK URLs, id/club/public/event, numeric IDs, screen names
    │   ├── albums.ts                      # Service album rules, sorting, title enrichment
    │   ├── ranking.ts                     # Metric scoring, Top-N bounded heap/sort, deduplication, post-scan filters
    │   ├── photos.ts                      # Size selection, candidate URLs, date formatting, pagination helpers
    │   ├── storyCardGenerator.ts          # 1080×1920 Canvas Story Rating Card renderer + descriptive captions + URL fallback
    │   ├── exportService.ts               # fflate ZIP generator + standalone HTML gallery fallback
    │   └── text.ts                        # XSS-safe HTML entity decoder & formatting utilities
    ├── tasks/
    │   ├── taskEngine.ts                  # State machine, AbortController, offline/visibility auto-pause, Web Locks
    │   └── runners/
    │       ├── ratingScanRunner.ts        # Multi-phase scan (Regular + Wall + Profile + Saved), checkpoints, partial results
    │       └── exportRunner.ts            # Resumable/cancellable ZIP & HTML export runner
    ├── services/
    │   └── runtime.ts                     # Dependency wiring singleton (Bridge, Client, Worker, TaskEngine, Store)
    ├── store/
    │   └── useRatingStore.ts              # Zustand store (target, albums, results, filters, selection, session LRU, tasks)
    └── components/
        ├── target/                        # TargetBar, TargetPickerModal (Friends/Communities/Link-ID/Recent)
        ├── controls/                      # AlbumAndScopeBar, RankingControls, FilterModal, ServiceAlbumToggles
        ├── photos/                        # StatsSummaryBar, SelectionToolbar, PhotoGrid, PhotoCard, PaginationBar
        ├── lightbox/                      # PhotoLightbox (metadata, original link, Story share, Space selection)
        ├── sharing/                       # ActionBottomBar (Story, Export, Copy Link, Share)
        ├── tasks/                         # TaskProgressCard (Pause/Resume/Stop-Partial), ResumeCheckpointBanner
        └── help/                          # WelcomeModal, HelpModal, SettingsModal, AppFooter
```

---

## 5. Core Data Models & Storage Schemas

### 5.1 Domain & API Types (`src/domain/types.ts`)

```ts
export const SERVICE_ALBUM_IDS = {
  PROFILE: -6,
  WALL: -7,
  SAVED: -15,
  TAGGED: -9000,
} as const;

export type RankingMetric = 'likes' | 'comments' | 'reposts' | 'engagement' | 'date';
export type TopNLimit = 100 | 500 | 1000 | 'all';
export type TargetEntityType = 'user' | 'community';
export type CommunitySubtype = 'group' | 'page' | 'event';

export interface RatingTarget {
  ownerId: number; // positive for user, negative for community
  entityType: TargetEntityType;
  communitySubtype?: CommunitySubtype;
  screenName: string;
  title: string;
  firstNameGen?: string;
  lastNameGen?: string;
  avatarUrl?: string;
  isSelf?: boolean;
  isClosed?: boolean;
  canAccessClosed?: boolean;
}

export interface ServiceAlbumToggles {
  wall: boolean;
  profile: boolean;
  saved: boolean;
}

export interface VkPhotoSize {
  type: string;
  url: string;
  width: number;
  height: number;
}

export interface VkPhoto {
  id: number;
  album_id: number;
  owner_id: number;
  date: number; // Unix seconds
  text: string;
  sizes: VkPhotoSize[];
  likes: { count: number };
  comments: { count: number };
  reposts: { count: number };
}

export interface PreScanFilter {
  dateFrom: string | null; // YYYY-MM-DD
  dateTo: string | null;   // YYYY-MM-DD
}

export interface PostScanFilter {
  minLikes: number | null;
  minComments: number | null;
  minReposts: number | null;
  dateFrom: string | null; // YYYY-MM-DD
  dateTo: string | null;   // YYYY-MM-DD
  textQuery: string;
  albumId: number | null;  // Narrow All-Albums results to one album
}

export interface RatingResultSnapshot {
  target: RatingTarget;
  albumId: 'all' | number;
  albumTitle: string;
  serviceAlbums: ServiceAlbumToggles;
  metric: RankingMetric;
  topN: TopNLimit;
  preScanFilter: PreScanFilter;
  wasServerPruned: boolean;
  isPartial: boolean;
  totalPhotosInScope: number;
  scannedPhotosCount: number;
  ratedPhotosCount: number;
  photos: VkPhoto[];
  albumTitleMap: Record<number, string>;
  completedAt: number;
}
```

### 5.2 Persistent User Preferences & Recent Targets (`VKWebAppStorageGet` / `Set`)

Stored across two compact keys (each strictly < 3 KB to stay safely under VK Storage's 4 KB/key limit):

1. **`pr3_prefs_v1`:**
   ```ts
   export interface UserPreferencesV1 {
     version: 1;
     language: 'auto' | 'ru' | 'en';
     rankingMetric: RankingMetric;       // default 'likes'
     topN: TopNLimit;                    // default 500
     serviceAlbums: ServiceAlbumToggles; // default { wall: true, profile: true, saved: true }
     preScanFilter: PreScanFilter;
     postScanFilter: Pick<PostScanFilter, 'minLikes' | 'minComments' | 'minReposts'>;
     welcomed: boolean;
     ratedPromptDismissed: boolean;
   }
   ```
2. **`pr3_recent_v1`:**
   ```ts
   export interface RecentTargetEntry {
     ownerId: number;
     entityType: TargetEntityType;
     communitySubtype?: CommunitySubtype;
     screenName: string;
     title: string;
     avatarUrl?: string;
     lastUsedAt: number;
   }
   // Array capped at 15 entries (JSON < 3 KB)
   ```

### 5.3 IndexedDB Schema (`src/storage/taskDb.ts`)

Database: `photorating-vk-db` (version 1) via `idb`:

- **Object Store `checkpoints`** (`keyPath: 'id'`):
  ```ts
  export interface RatingScanCheckpoint {
    id: string;
    type: 'rating_scan';
    status: 'running' | 'paused' | 'failed';
    createdAt: number;
    updatedAt: number;
    target: RatingTarget;
    albumId: 'all' | number;
    serviceAlbums: ServiceAlbumToggles;
    metric: RankingMetric;
    topN: TopNLimit;
    preScanFilter: PreScanFilter;
    /** Ordered scan phases (e.g. ['regular', 'wall', 'profile', 'saved'] or ['single_album']) */
    phases: Array<{ source: 'regular' | 'wall' | 'profile' | 'saved' | 'single_album'; totalCount: number; offset: number; done: boolean }>;
    totalPhotos: number;
    scannedPhotos: number;
    ratedPhotos: number;
    currentMinScore: number;
    /** Deduplicated running top-N (or all) photos collected so far */
    collectedPhotos: VkPhoto[];
    seenPhotoKeys: string[];
  }
  ```
  - Checkpoints are written after each `execute` batch and immediately flushed on `visibilitychange(hidden)` / `pagehide`.
  - When a scan completes or is discarded, its checkpoint is cleared. On app reload with a saved checkpoint, a top VKUI `<Banner>` offers **Resume**, **Show Partial Results**, or **Discard**.

---

## 6. VK API Reliability, Multi-Chunk VKScript & Validation Design

### 6.1 Rate Limiter & Reliable Client (`src/api/rateLimiter.ts`, `src/api/vkClient.ts`)

Reuses MovePhotosVk 4.0's proven reliability architecture:
- **Rate Limiter:** Token-bucket / sliding-window queue enforcing **≤ 3 req/sec** (`~340ms` min spacing), two priority lanes (`high` for target/album lookup, `normal` for rating scan batches), driven by `background.worker.ts` ticks.
- **Timeout, Retry & Stale Response Suppression:** Initial `4s` timeout, `2×` multiplier up to `30s`, max 4 retries with ±20% jitter; monotonic `attemptId` + `AbortController` guarantees late responses from timed-out or cancelled attempts are discarded.

```mermaid
sequenceDiagram
    participant Runner as RatingScanRunner
    participant Queue as Rate Limiter (3 req/s + Worker Tick)
    participant Client as Reliable VK API Client
    participant Bridge as VK Bridge
    participant Zod as Zod Validator

    Runner->>Queue: enqueue(execute: scanPhotosBatch x5 chunks)
    Queue->>Client: dispatch(attemptId = 1)
    Client->>Bridge: VKWebAppCallAPIMethod('execute', { code, v: '5.199' })
    Bridge-->>Client: Response payload
    Client->>Zod: safeParse(ExecuteScanBatchSchema)
    alt Valid & Complete
        Zod-->>Runner: { scanned, ratedInBatch, items }
        Runner->>Runner: Deduplicate + Merge Top-N + Raise minScore
    else Payload Too Large / Timeout (VK err 13 / timeout)
        Zod-->>Runner: Dynamic step-down (5 -> 3 -> 2 -> 1 chunks/call)
    else Rate-Limited (VK err 6 / 29)
        Zod-->>Queue: Global pause + exponential backoff retry
    else Auth Expired (VK err 5)
        Zod-->>Runner: Pause task + VKWebAppGetAuthToken + Resume
    else Access Denied (VK err 15 / 30 / 200)
        Zod-->>Runner: Mark inaccessible source gracefully as 0 items
    end
```

### 6.2 Multi-Chunk `O(chunks)` VKScript `execute` Builders (`src/api/vkScripts.ts`)

Legacy PhotoRatingVk issued only **1× `photos.getAll(200)` per `execute` call** (~600 photos/sec) and iterated over every photo in VKScript, which risks hitting VK's ~1,000-operation `execute` limit (Error 13 *Too many operations*) when batching multiple chunks. PhotoRatingVk 3.0 uses an **`O(chunks)` VKScript core (~10 ops/chunk)**:
- **`buildScanAllPhotosScript({ ownerId, startOffset, chunks, chunkSize })`:**
  - Loops `c = 0..chunks-1` (default `chunks = 3`, `chunkSize = 200` → up to **600 photos per API call**, ~1,800 photos/sec at 3 req/sec).
  - For each chunk calls `API.photos.getAll({ owner_id, offset, count: 200, extended: 1, photo_sizes: 1, no_service_albums: 1 })` and appends the page array without any inner per-photo loop.
  - Stops early if `offset >= count` or `items.length == 0`. Returns `{ total, scanned, pages, nextOffset, done, access_denied, partial_error }`.
- **`buildScanAlbumPhotosScript(...)`:** Identical `O(chunks)` loop using `API.photos.get({ owner_id, album_id, offset, count: 200, extended: 1, photo_sizes: 1 })` for single regular albums and service albums (`wall`, `profile`, `saved`).
- **Client-side filtering/pruning & dynamic step-down resilience:** Date range filtering, metric scoring, deduplication, and bounded Top-N pruning run fast in JS client-side. If a 3-chunk `execute` call hits VK's response-size cap, Error 13, or timeout, `RatingScanRunner` automatically steps down (`3 → 2 → 1 → direct 200 → direct 100`) and continues with zero data loss.

### 6.3 Error Classification Matrix

| Error Condition | Classification | Behavior |
|---|---|---|
| Timeout / network offline / transport failure | Transient | Exponential backoff (`4s → 8s → 16s → 30s` + jitter), up to 4 retries; stale responses discarded |
| VK Error `6` / `29` (Rate limit) | Rate-limited | Globally pause rate limiter (`1.2s → 2.5s → 5s` + jitter) and retry |
| VK Error `10` (Internal error) or Zod parse failure | Transient | Retry up to 4 times; log diagnostics |
| VK Error `13` (Runtime/payload error in `execute`) | Batch Overflow | Step down `chunksPerExecute` (`5 → 3 → 2 → 1`) and retry from same offset |
| VK Error `5` (Auth failed / expired token) | Auth Required | Auto-pause task, call `VKWebAppGetAuthToken`, resume seamlessly |
| VK Error `14` (Captcha needed) | User Action | Pause task and surface retry prompt |
| VK Error `15` / `30` / `200` (Access denied / private profile / album) | Scoped Permanent | For service albums inside All-Albums scan, treat as 0 photos cleanly; if entire target is private, show clear "Private profile / restricted photos" placeholder |

---

## 7. Task Engine & Background Execution Design

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> Running : startScan() / startExport()
    Running --> Paused : userPause() / offline / pagehide
    Paused --> Running : userResume() / online
    Running --> PartialComplete : userStopAndShowPartial()
    Paused --> PartialComplete : userStopAndShowPartial()
    Running --> Aborted : userDiscard()
    Paused --> Aborted : userDiscard()
    Running --> Failed : fatalError / retriesExhausted
    Running --> Completed : allPhasesDone
    Completed --> Idle : publishResults & clearCheckpoint
    PartialComplete --> Idle : publishPartialResults & clearCheckpoint
    Aborted --> Idle : clearCheckpoint
    Failed --> Idle : retainCheckpointForRetry
```

- **Web Worker (`src/workers/background.worker.ts`):** Provides unthrottled `START_TICK` / `CANCEL_TICK` timers for `RateLimiter` and `TaskEngine` so scanning huge VK communities continues at full 3 req/sec speed in hidden desktop tabs without `HackTimer` monkey-patching.
- **Web Locks & Visibility:** Acquires `navigator.locks.request('photorating-active-task', ...)` during active scans/exports; updates `document.title` (`[64%] Рейтинг фото 3.0`); flushes IndexedDB checkpoint on `visibilitychange(hidden)` / `pagehide` so mobile WebView suspensions recover cleanly via `<ResumeCheckpointBanner />`.
- **Stop & Show Partial Results:** Unlike legacy PhotoRatingVk (which had no cancel button), tapping **"Stop & Show"** during a scan immediately halts remaining batches, enriches album titles for already-collected photos, marks the snapshot `isPartial: true`, and displays the top photos discovered so far (with a banner noting `Partial rating: scanned X of Y photos`).

---

## 8. Story Card Generator & Adaptive Export Design

### 8.1 Story Rating Card (`src/domain/storyCardGenerator.ts`)
- **Canvas resolution:** `1080 × 1920` (standard 9:16 VK Story ratio).
- **Layout selection:**
  - If user selected 1 photo: Hero single-photo Story card with target avatar/name, descriptive `"Best photos · ..."` caption, rank `#N`, metric pill, and deep-link sticker.
  - Otherwise (0 selected → Top 4 or Top 9; 2–9 selected → exact selected photos):
    - `2–4` photos → `2×2` grid
    - `5–6` photos → `2×3` grid
    - `7–9` photos → `3×3` grid
- **CORS Safety:** Loads images via `fetch(..., { mode: 'cors' })` + `createImageBitmap` (with `Image` + `crossOrigin = 'anonymous'` fallback). If every image fails CORS or canvas export throws `SecurityError`, transparently falls back to `VKWebAppShowStoryBox({ background_type: 'image', url: heroPhotoUrl, attachment: { text: 'open', type: 'url', url: deepLinkUrl } })`.

### 8.2 Adaptive Export (`src/domain/exportService.ts`, `src/tasks/runners/exportRunner.ts`)
- Reuses MovePhotosVk 4.0's proven `fflate` ZIP + HTML gallery fallback design:
  - **Desktop / capable browser:** Concurrently downloads max-res images (throttled, cancellable, pausable), builds `photos/0001_likes412_<id>.jpg`, `index.html`, and `metadata.json` into a single downloadable `.zip`.
  - **Restricted Mobile WebView / CORS fallback:** Generates a standalone ranked `index.html` referencing VK photo URLs + full metadata, or shows clear batch guidance.

---

## 9. Adaptive UI Design (VKUI)

- **Root Providers:** `<ConfigProvider>` (synced to `VKWebAppUpdateConfig` with explicit `vkcom` / `ios` / `android` platform and `isWebView`) → `<AdaptivityProvider>` → `<AppRoot>` → `<SplitLayout>` → full-width `<SplitCol className="pr-split-col" autoSpaced>`.
- **Header & Target Controls:**
  - Full-width `<PanelHeader fixed={false}>` matching panel width with symmetrical controls: Globe + Language toggle on the left (`before`), centered App Title (`Рейтинг фото 3.0` / `Photo Rating 3.0`), and Help button on the right (`after`).
  - **Target Card:** Compact avatar + target name + handle + **"Select User / Community"** button (shortened to **"Select"** on mobile platforms so avatar/title are never covered) opening wide non-shifting `TargetPickerModal` (`Friends` / `Communities` / `By Link or ID` / `Recent`) with a single right-aligned header close button (`hideCloseButton`).
  - **Scan Scope Row:** Album selector (`(All Albums)` or specific album, with inline spinner + indeterminate bar while loading), Ranking Metric selector (**Engagement** default first, then Likes / Comments / Reposts / Date), Top-N selector (`50` / `100` / `200` / `300` / `500` / `1,000` / `5,000` / `10,000` / `All`), collapsible **Additional parameters** (Service Album toggles `Wall`/`Profile`/`Saved` + Date Range presets — rendered in a 2×2 grid on Android), and primary **"Build Rating!"** CTA button.
- **Active Scan Progress:**
  - `<TaskProgressCard>` with non-jumping fixed button slots (**Pause/Resume** fixed min-width, always-mounted **Stop & Show** / **Stop** on Android, **Cancel**), uniform single-line phase labels (`Counting photos`, `Regular albums`, `Wall photos`, `Profile photos`, `Saved photos`, `Album titles`), indeterminate bar during counting, live spinner, percentage, rated count, and ETA.
- **Results Workspace:**
  - **Stats & Filter Bar:** `Scanned / Rated / Shown` badges (single scanned number for completed scans, `scanned / total` only for partial scans; compact single-row layout with short RU label `Всего` on Android), inline compact **Rating ≥** threshold input sized to match the adjacent button height, **Filters** button with active-filter count badge & removable filter chips, and **Selection Toolbar** (`Top 10`, `Page`, `All` when `> 500`, `Clear`).
  - **Responsive Photo Grid:** 2–3 columns on mobile, 4–6 on desktop; each card displays rank + metric badge (top-left) and selection checkbox (top-right); tapping card opens Lightbox (MovePhotosVk frosted radial backdrop; Zoom toolbar buttons omitted on Android in favor of pinch-to-zoom).
  - **Pagination Bar & Scroll Navigation:** Pagination shown automatically when filtered results exceed 500 photos; floating **Top** / **Return** sticky pill helper (matching MovePhotosVk) floats above the bottom bar once top controls scroll out of view.
- **Persistent Bottom Action Bar (`<FixedLayout vertical="bottom">`):**
  - Displays selection / filtered summary and buttons ordered **Story** (primary), **Share**, **Link**, **Export**: single row on Desktop (`desktop_web`), fixed 2 rows on Mobile (`mobile_web` / `ios`), and fixed 3 rows on Android (`mobile_android` / `mobile_android_messenger`: count, **Story + Share** centered, **Link + Export** centered).
- **Clean Footer (No Cross-Promo):**
  - `© Leonid Azarenkov` (`https://vk.ru/id105876`) · `v3.0.x` · Help · Support (`https://vk.ru/club45558877`) · native VK Favorite / Recommend / Share actions.

---

## 10. Dependencies & Tooling Selection

| Package | Role | Replaces |
|---|---|---|
| `react` (`^19.0.0`), `react-dom`, `typescript` (`^5.8`) | Core SPA framework & strict type safety | Vanilla ES5 + jQuery 2.2.4 |
| `@vkontakte/vkui` (`^8.5`), `@vkontakte/icons` (`^3.82`) | Native adaptive VK UI components, themes, modals, spinners | jQuery UI 1.11.4 + `spin.js` + custom CSS |
| `@vkontakte/vk-bridge` (`^3.0`) | Bundled VK Mini Apps bridge (Auth, API, Story, Share, Storage, Hash) | `xd_connection.js?2` + `VK.Widgets.Like` |
| `@vkontakte/vk-miniapps-deploy` (`^1.0.4`) | Static hosting deploy to `app_id: 54931713` (`dev` default) | `scripts/genprod.sh` (`awk` + `uglifyjs`) |
| `zustand` (`^5.0`) | Modular state management + session rating LRU | Global `RPApi` singleton |
| `zod` (`^3.24`) | Runtime VK API v5.199 response & `execute` validation | Unchecked property access |
| `idb` (`^8.0`) | IndexedDB persistence for resumable scan checkpoints | *(New capability)* |
| `fflate` (`^0.8`) | Fast client-side ZIP export | *(New capability)* |
| `yet-another-react-lightbox` (`^3.33`) | Responsive touch + keyboard photo lightbox & slideshow | Highslide JS + `graphics/` |
| `vite` (`^6.2`), `vitest` (`^3.0`), `@testing-library/react`, `eslint` | Modern bundler, test runner, linter | Manual shell build, zero tests |

---

## 11. Phased Implementation Roadmap & Baseline Traceability

### 11.1 Implementation Phases (on `work` branch)
1. **Phase 1 — Scaffolding, Config & Mock Harness:**
   - Initialize `package.json`, `vite.config.ts`, `tsconfig*.json`, `eslint.config.js`, `index.html`, `vk-hosting-config.json` (`app_id: 54931713`), and bundled assets (`public/blue-heart150.png`), keeping `source/` untouched.
   - Implement `src/config/constants.ts` (`v3.0.1`), `src/i18n/` (RU/EN + auto-detect), `src/platform/` (`vkBridge`, `mockBridge`, `launchParams` + `#hash` parser, `capabilities`), and base VKUI App shell.
2. **Phase 2 — Reliable VK API Layer & Multi-Chunk VKScripts:**
   - Implement `RateLimiter`, `vkClient` (timeout/retry/dedup/error map/re-auth), Zod `validators` (v5.199 `groups.getById`, `resolveScreenName`, `photos.*`, `execute`), `vkScripts` (multi-chunk `scanAllPhotosBatch` & `scanAlbumPhotosBatch`), `targetParser`, and typed `endpoints`.
   - Unit test all reliability, validation, target-parsing, and VKScript generation paths.
3. **Phase 3 — Storage, Web Worker & Resumable Scan Task Engine:**
   - Implement `preferencesStore` (VK Bridge Storage + `localStorage`, prefs + 15 Recent Targets), `taskDb` (IndexedDB `checkpoints`), `background.worker.ts` (unthrottled ticks), `domain/ranking.ts` (multi-metric scoring, Top-N pruning, deduplication, pre/post filters), `taskEngine.ts`, and `ratingScanRunner.ts` (Pause/Resume, dynamic batch step-down, Stop & Show Partial Results).
   - Unit test state transitions, deduplication, dynamic pruning, checkpoint save/resume, and partial result publishing.
4. **Phase 4 — Unified Target Picker, Scope Controls & Adaptive Photo Grid UI:**
   - Build `TargetBar`, `TargetPickerModal` (`Friends`/`Communities`/`By Link or ID`/`Recent`, graceful degraded scope UI), `AlbumAndScopeBar`, `ServiceAlbumToggles`, `RankingControls`, `FilterModal`, `TaskProgressCard`, `ResumeCheckpointBanner`, `StatsSummaryBar`, `SelectionToolbar`, `PhotoGrid`, `PhotoCard` (tap = Lightbox, corner checkbox = select, `Shift+Click`, long-press), and `PaginationBar`.
   - Wire `#hash` deep-link auto-run and `VKWebAppSetLocation` sync.
5. **Phase 5 — Lightbox, Wall Posting, Story Rating Card & Adaptive Export:**
   - Integrate `PhotoLightbox` (`yet-another-react-lightbox`, metadata, original VK link, single-photo Story share, `Space` selection).
   - Implement `wallPostBuilder.ts` + `VKWebAppShowWallPostBox` (10-photo cap handling + grammar-aware RU/EN text).
   - Implement `storyCardGenerator.ts` (9:16 canvas collage + CORS URL fallback + `VKWebAppShowStoryBox`), `VKWebAppShare` / `VKWebAppCopyText`, and `exportService.ts` + `exportRunner.ts` (`fflate` ZIP + mobile HTML gallery fallback).
6. **Phase 6 — Help, Onboarding, Polish, QA & `dev` Deploy:**
   - Implement `WelcomeModal`, built-in `HelpModal`, `SettingsModal`, clean `AppFooter` (no cross-promo, VK Bridge Favorite/Recommend).
   - Full automated test suite (`typecheck`, `lint`, `test`, `build`), cross-platform QA (`desktop_web`, `mobile_web`, iOS/Android VK WebViews, light/dark, RU/EN), and deploy to VK Mini Apps `dev` environment (`app_id: 54931713`).

### 11.2 Baseline Traceability Matrix

| Baseline ID | Requirement ID(s) | Status in v3.0 Design |
|---|---|---|
| `F-01` Launch & Deep-Link Auto-Run | `FR-01`, `FR-09.4` | Migrated to VK Bridge + `#hash` deep-links (`uidGid`, `albumId`, `sort`, `from`, `to`) with auto-run |
| `F-02` Target Selection | `FR-02` | Upgraded to Unified Searchable Target Picker (`Friends`, `Communities`, `By Link/ID`, `Recent`) + full URL/numeric/event support |
| `F-03` Album Scope | `FR-03` | Parity + fixes group `album_ids: -7` bug + Service Album toggles (`Wall`/`Profile`/`Saved`) |
| `F-04` Rating Engine | `FR-04` | Multi-metric (`Likes`/`Comments`/`Reposts`/`Engagement`/`Date`) + Top-N (`100`/`500`/`1,000`/`All`) + multi-chunk `execute` + deduplication |
| `F-05` Threshold & Counters | `FR-05` | Uncapped thresholds + keyboard input + pre-scan Date Range + post-scan text/date/album filters |
| `F-06` Thumbnail Grid | `FR-06` | Adaptive CSS grid + unambiguous UX (tap = Lightbox, corner checkbox = select, unlimited selection) + 500-photo pagination |
| `F-07` Lightbox / Slideshow | `FR-07` | Full Highslide parity in `yet-another-react-lightbox` + `Space` selection (Android pinch-zoom without toolbar zoom buttons) |
| `F-08` Wall Post Publishing | `FR-08` | Removed (deprecated by VK Mini Apps Nov 2024); replaced by Story Cards, Share & Export |
| `F-09` Shareable Link | `FR-09` | `#hash` deep-link + Copy Link + `VKWebAppShare` + **9:16 Story Rating Card (`VKWebAppShowStoryBox`)** |
| *(New)* Adaptive Export | `FR-10` | Client-side `fflate` ZIP + mobile WebView HTML gallery fallback |
| `F-10` Onboarding & Footer | `FR-11` | Built-in RU/EN Help & Welcome + VK Bridge native actions + **clean footer (no cross-promo)** |
| `F-11` Dead Legacy Code | Section 1.2 | Explicitly excluded |
| `TR-01`–`TR-08` Technical Baseline | `NFR-01`–`NFR-08`, Sections 4–10 | Full alignment with MovePhotosVk 4.0 engineering standards |
| Legacy Audit Bugs #1–#18 | `FR-01`–`FR-11`, `NFR-01`–`NFR-08` | All 18 audit defects explicitly resolved |

---

## 12. Verification & QA Strategy

### 12.1 Automated Verification Commands
- `npm run typecheck` — `tsc -b --noEmit` across app and Web Worker code.
- `npm run lint` — ESLint strict React/TypeScript checks.
- `npm test` — `vitest run` covering `targetParser`, `rateLimiter`, `vkClient` retry/dedup/error classification, Zod v5.199 `validators`, multi-chunk `vkScripts`, `ranking` scoring/dedup/filtering, `taskEngine` + IndexedDB checkpoints + Stop-Partial, `storyCardGenerator` captions & fallback, `exportService`, and key React component flows.
- `npm run build` — production Vite build to `build/` verified against `vk-hosting-config.json`.

### 12.2 Manual QA Matrix (Target: `https://vk.ru/app54931713`)
1. **Environments:** VK Desktop Web, Mobile Web (`m.vk.ru`), VK Android WebView, VK iOS WebView (light & dark themes, RU & EN locales).
2. **Permissions & privacy:** Granting all scopes vs. denying `friends`/`groups` (verifying graceful fallback), rating a private/closed profile, rating a public community with 10,000+ photos, rating a VK event (`event*`).
3. **Scan resilience:** Pause → reload/background tab → Resume from IndexedDB banner; Stop & Show Partial Results; simulated offline → online recovery; dynamic `execute` chunk step-down.
4. **Sharing & export:** 9:16 Story Rating Card (1 selected photo hero card, 2–9 selected collage, and 0-selected Top collage with descriptive `"Best photos · ..."` captions + CORS fallback); Copy Link + opening deep-link in a fresh session (auto-run); Desktop ZIP export and mobile WebView HTML gallery fallback.
