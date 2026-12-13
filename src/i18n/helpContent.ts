import type { AppLanguage } from './detect';

export interface HelpFeatureItem {
  title: string;
  description: string;
}

export interface HelpHowToItem {
  id: string;
  title: string;
  steps: string[];
  tip?: string;
}

export interface HelpFaqItem {
  id: string;
  question: string;
  answer: string;
}

export interface HelpGuide {
  overviewHeading: string;
  overviewIntro: string;
  featuresHeading: string;
  features: HelpFeatureItem[];
  howToHeading: string;
  howTos: HelpHowToItem[];
  faqHeading: string;
  faqs: HelpFaqItem[];
  supportHeading: string;
  supportIntro: string;
  supportAuthorLabel: string;
  appLicenseNotice: string;
  licensesAccordionTitle: string;
}

export const OPEN_SOURCE_CREDITS = [
  { name: 'React', license: 'MIT', copyright: 'Meta Platforms, Inc.' },
  { name: 'VKUI & VK Icons & VK Bridge', license: 'MIT / Apache-2.0', copyright: 'VKontakte' },
  { name: 'Zustand', license: 'MIT', copyright: 'Paul Henschel & contributors' },
  { name: 'Zod', license: 'MIT', copyright: 'Colin McDonnell' },
  { name: 'idb', license: 'ISC', copyright: 'Jake Archibald' },
  { name: 'fflate', license: 'MIT', copyright: 'Arjun Barrett' },
  { name: 'Yet Another React Lightbox', license: 'MIT', copyright: 'Igor Danchenko' },
] as const;

export const HELP_CONTENT: Record<AppLanguage, HelpGuide> = {
  ru: {
    overviewHeading: 'О приложении',
    overviewIntro:
      '«Рейтинг фото 3.0» находит самые популярные фотографии любого доступного пользователя или сообщества ВКонтакте — по всем альбомам, за выбранный период или в одном альбоме.',
    featuresHeading: 'Основные возможности',
    features: [
      {
        title: 'Единый выбор цели',
        description:
          'Выбирайте себя, друзей, сообщества, недавние цели или вставляйте любую ссылку vk.ru, короткое имя (durov, tproger) либо числовой ID.',
      },
      {
        title: '5 режимов рейтинга и период',
        description:
          'Ранжирование по вовлечённости (лайки + комм.×2 + репосты×3, по умолчанию), лайкам, комментариям, репостам или дате; фильтр по дате до сканирования и мгновенные фильтры результатов (подпись, пороги, даты, альбом).',
      },
      {
        title: 'Удобный просмотр и выбор',
        description:
          'Нажатие на фото открывает полноэкранную галерею со слайдшоу (масштаб жестом щипка на смартфоне, выбор клавишей Пробел на ПК); галочка в углу, Shift+Click и долгое нажатие позволяют выбрать любое число фото.',
      },
      {
        title: 'Истории, ссылки и экспорт',
        description:
          'Генерация вертикальной карточки 9:16 для VK Историй, прямая ссылка на рейтинг и экспорт в ZIP-архив или HTML-галерею.',
      },
    ],
    howToHeading: 'Пошаговые инструкции',
    howTos: [
      {
        id: 'target',
        title: 'Как выбрать пользователя или сообщество',
        steps: [
          'Нажмите кнопку «Выбрать пользователя / сообщество» (или «Выбрать» на мобильном) в верхней карточке цели.',
          'Найдите нужного друга или сообщество во вкладках с мгновенным поиском, либо откройте вкладку «Ссылка / ID».',
          'Вставьте ссылку (например, https://vk.ru/tproger), короткое имя (durov) или ID (-45558877) и нажмите «Найти».',
        ],
        tip: 'Недавние цели автоматически сохраняются (до 15 записей) для быстрого переключения.',
      },
      {
        id: 'scan',
        title: 'Как построить рейтинг за период или по альбому',
        steps: [
          'Выберите «(Все альбомы)» или конкретный альбом из списка.',
          'Выберите метрику рейтинга (по умолчанию — вовлечённость) и лимит (от 50 до 10 000 или Все).',
          'При необходимости раскройте «Дополнительные параметры», чтобы включить/отключить Стену, Профиль, Сохранённые или задать даты.',
          'Нажмите «Рейтинг!». На больших сообществах можно поставить сканирование на Паузу или нажать «Стоп и показать» («Стоп» на Android), чтобы сразу увидеть собранный топ.',
          'После сканирования используйте порог, кнопку «Фильтры» (поиск в описании, пороги, даты, альбом) или «Обратный порядок» без повторных запросов к VK.',
        ],
      },
      {
        id: 'share',
        title: 'Как поделиться в Истории, ссылкой или скачать фото',
        steps: [
          'Отметьте нужные фотографии галочкой в правом верхнем углу, клавишей Пробел в просмотре, либо кнопками «Топ-10» / «Страница» / «Все».',
          'Нажмите «В историю»: 1 выбранное фото создаст карточку с этим фото, 2–9 фото — коллаж из выбранных, а без выбора — коллаж из лучших фото с подписью («Лучшие фото», метрика, период/альбом) и кликабельной ссылкой на рейтинг.',
          'Нажмите «Ссылка» или «Поделиться», чтобы скопировать или отправить прямую ссылку на рейтинг (она открывается с автозапуском).',
          'Нажмите «Экспорт», чтобы скачать все выбранные (или все отфильтрованные) фотографии в ZIP-архиве с офлайн-галереей.',
        ],
      },
    ],
    faqHeading: 'Частые вопросы',
    faqs: [
      {
        id: 'private',
        question: 'Почему у некоторых пользователей не находятся фото?',
        answer:
          'Если страница закрыта настройками приватности ВКонтакте или вы не в друзьях, VK API ограничивает доступ к фотографиям. Альбом «Сохранённые» также обычно скрыт у других пользователей и отсутствует у сообществ.',
      },
      {
        id: 'pause',
        question: 'Что произойдёт при сворачивании вкладки или перезагрузке?',
        answer:
          'Во вкладке браузера сканирование продолжает работать в фоне через Web Worker. Прогресс сохраняется в IndexedDB после каждого пакета, поэтому после перезагрузки или возврата из фона появится баннер «Продолжить» или «Показать собранное».',
      },
    ],
    supportHeading: 'Поддержка и лицензии',
    supportIntro:
      'С вопросами, предложениями и сообщениями об ошибках обращайтесь в официальную группу поддержки.',
    supportAuthorLabel: 'Автор: Леонид Азаренков',
    appLicenseNotice: '© Леонид Азаренков · Распространяется по лицензии MIT.',
    licensesAccordionTitle: 'Используемые библиотеки с открытым исходным кодом',
  },
  en: {
    overviewHeading: 'About the App',
    overviewIntro:
      'Photo Rating 3.0 finds the highest-rated photos of any accessible VK user or community—across all albums, within a custom date period, or inside a single album.',
    featuresHeading: 'Key Features',
    features: [
      {
        title: 'Unified Target Picker',
        description:
          'Pick yourself, friends, communities, recent targets, or paste any vk.ru link, handle (durov, tproger), or numeric ID.',
      },
      {
        title: '5 Ranking Metrics & Filters',
        description:
          'Rank by Combined Engagement (likes + comments×2 + reposts×3, default), Likes, Comments, Reposts, or Date; filter by date before scanning and refine results instantly by caption, thresholds, dates, or album.',
      },
      {
        title: 'Unambiguous Viewing & Selection',
        description:
          'Tap any photo to open the fullscreen Lightbox with slideshow (pinch-to-zoom on mobile, Space to select on desktop); use the corner checkbox, Shift+Click, or long-press to select any number of photos.',
      },
      {
        title: 'Stories, Deep-Links & Export',
        description:
          'Generate a 9:16 VK Story rating collage card, share a deep-link, or export photos as a ZIP archive / HTML gallery.',
      },
    ],
    howToHeading: 'How-To Guides',
    howTos: [
      {
        id: 'target',
        title: 'Selecting a user or community',
        steps: [
          'Click "Select User / Community" (or "Select" on mobile) on the target card at the top.',
          'Search your Friends or Communities tabs, or switch to the "Link / ID" tab.',
          'Paste a VK URL (e.g., https://vk.ru/tproger), screen name (durov), or ID (-45558877) and click "Find".',
        ],
        tip: 'Up to 15 recent targets are saved automatically in VK Storage for quick switching.',
      },
      {
        id: 'scan',
        title: 'Building a rating by album or date period',
        steps: [
          'Choose "(All albums)" or pick a specific album.',
          'Select your ranking metric (Engagement by default) and Top-N limit (50 up to 10,000, or All).',
          'Optionally expand "Additional parameters" to toggle Wall/Profile/Saved or choose a date range.',
          'Click "Build Rating!". On large communities you can Pause/Resume or click "Stop & Show" ("Stop" on Android) to view partial top results immediately.',
          'After scanning, refine results locally with the min threshold, "Filters" modal (caption search, thresholds, dates, album), or "Reverse order".',
        ],
      },
      {
        id: 'share',
        title: 'Sharing to VK Stories, Deep-Links & Exporting',
        steps: [
          'Select photos via corner checkboxes, Space inside the Lightbox, or "Top 10" / "Page" / "All" toolbar buttons.',
          'Click "Story": 1 selected photo creates a single-photo Story card, 2–9 selected photos build a collage of those exact picks, and 0 selected automatically uses top-rated photos — with target name, descriptive "Best photos" caption (metric + active date/album), and a clickable deep-link.',
          'Click "Link" or "Share" to copy or send a direct deep-link that auto-runs this rating when opened.',
          'Click "Export" to download all selected (or all filtered) photos as a ZIP archive or standalone HTML gallery.',
        ],
      },
    ],
    faqHeading: 'FAQ',
    faqs: [
      {
        id: 'private',
        question: 'Why are no photos found for some users?',
        answer:
          'If a profile is private under VK settings, VK API restricts photo access. Saved Photos (-15) is also typically private for other users and does not exist for communities.',
      },
      {
        id: 'pause',
        question: 'What happens if I switch tabs or reload mid-scan?',
        answer:
          'Desktop background tabs keep full speed via a Web Worker. Progress checkpoints are stored in IndexedDB after each batch so you can Resume or Show Collected Results on return.',
      },
    ],
    supportHeading: 'Support & Licenses',
    supportIntro:
      'For questions, feature requests, or bug reports, please visit the official support community.',
    supportAuthorLabel: 'Author: Leonid Azarenkov',
    appLicenseNotice: '© Leonid Azarenkov · Licensed under the MIT License.',
    licensesAccordionTitle: 'Open-Source Acknowledgements',
  },
};
