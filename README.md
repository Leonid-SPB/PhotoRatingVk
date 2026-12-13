# Photo Rating 3.0 — VK Mini App

![Photo Rating 3.0 Logo](public/blue-heart150.png)

Modern VK Mini App built with React 19, TypeScript, VKUI, and VK Bridge for discovering, filtering, sharing, and exporting the highest-rated photos of any accessible VK user or community (`vk.ru`).

### Features
* **Unified Searchable Target Picker:** Pick yourself, friends, communities, up to 15 persisted recent targets, or paste any `vk.ru` URL, screen name (`durov`, `tproger`), or numeric ID (supporting users, groups, public pages, and events).
* **5 Ranking Metrics & Period Ratings:** Rank by **Combined Engagement** (`likes + comments×2 + reposts×3`, default), **Likes**, **Comments**, **Reposts**, or **Date**, with selectable Top-N (`50` / `100` / `200` / `300` / `500` / `1,000` / `5,000` / `10,000` / `All`), **Service Album toggles** (Wall, Profile, Saved), and **pre-scan Date Range** presets (e.g., *Best photos of the year*).
* **Fast & Resumable Scanning:** Lightweight `O(chunks)` VKScript `execute` batching (up to `3×200` photos/call with dynamic step-down to direct `photos.getAll`/`photos.get` fallback), Web Worker unthrottled background timers, IndexedDB scan checkpoints (`Pause`/`Resume` across reloads), and **Stop & Show Partial Results**.
* **Unambiguous Viewing & Unlimited Selection:** Tap any photo to open the fullscreen responsive Lightbox (zoom, slideshow, `Space` selection toggle, metadata, original VK link); use corner checkboxes, `Shift+Click`, long-press, or `Top 10` / `Page` controls with no artificial 10-photo cap.
* **Wall Post, 9:16 Story Cards, Deep-Links & Export:** Publish up to 10 photos to your VK wall (`VKWebAppShowWallPostBox`), render vertical 9:16 **Story Rating Cards** (`VKWebAppShowStoryBox` with CORS fallback), copy/share `#hash` deep-links that auto-run on open, and export selected/filtered photos to a **ZIP archive** (or standalone HTML gallery in restricted mobile WebViews).
* **Bilingual RU/EN UI & Built-In Help:** Auto-detected from `vk_language` with an in-app switcher, built-in Help modal, and adaptive light/dark VKUI appearance.

### Links
* **VK Mini App (3.0):** https://vk.ru/app54931713
* **Legacy App (2.x, 17K installs):** https://vk.ru/ratingphoto2
* **Support Community:** https://vk.ru/club45558877

### Development
```bash
npm install
npm run dev        # Local development with Mock VK Bridge
npm run typecheck  # TypeScript strict checks
npm run lint       # ESLint
npm test           # Vitest unit & integration tests
npm run build      # Production build to build/
npm run deploy     # Deploy to VK hosting (dev version only by default)
npm run deploy:prod  # Deploy to VK hosting (both dev and production)
```

### MIT License
