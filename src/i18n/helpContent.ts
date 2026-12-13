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
          'Ранжирование по лайкам, комментариям, репостам, вовлечённости (лайки + комм.×2 + репосты×3) или дате; фильтр по дате до сканирования для подборок вроде «Лучшие фото года».',
      },
      {
        title: 'Удобный просмотр и выбор',
        description:
          'Нажатие на фото открывает полноэкранную галерею со слайдшоу; галочка в углу, Shift+Click и долгое нажатие позволяют выбрать любое число фото.',
      },
      {
        title: 'Стена, Истории и Экспорт',
        description:
          'Публикация до 10 фото на стену, генерация вертикальной карточки 9:16 для VK Историй, прямая ссылка на рейтинг и экспорт в ZIP-архив или HTML-галерею.',
      },
    ],
    howToHeading: 'Пошаговые инструкции',
    howTos: [
      {
        id: 'target',
        title: 'Как выбрать пользователя или сообщество',
        steps: [
          'Нажмите кнопку «Выбрать пользователя / сообщество» в верхней карточке цели.',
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
          'Нажмите «Рейтинг!». На больших сообществах можно поставить сканирование на Паузу или нажать «Стоп и показать», чтобы сразу увидеть собранный топ.',
        ],
      },
      {
        id: 'share',
        title: 'Как опубликовать на стену, в Историю или скачать',
        steps: [
          'Отметьте нужные фотографии галочкой в правом верхнем углу (или нажмите «Топ-10» / «Страница»).',
          'Нажмите «На стену» — если ничего не выбрано, автоматически прикрепятся Топ-10 фотографий и ссылка на рейтинг.',
          'Нажмите «В историю», чтобы создать вертикальную карточку-коллаж 9:16 с кликабельной ссылкой на рейтинг.',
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
        id: 'wall10',
        question: 'Почему на стену прикрепляется не более 10 фото?',
        answer:
          'Это ограничение платформы ВКонтакте на число вложений в одной записи на стене. При этом выбирать в приложении можно сколько угодно фото — все они попадут в ZIP-экспорт, а на стену пойдут первые 10 выбранных.',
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
        title: '5 Ranking Metrics & Date Period',
        description:
          'Rank by Likes, Comments, Reposts, Combined Engagement (likes + comments×2 + reposts×3), or Date; filter by date before scanning for accurate "Best of Year" ratings.',
      },
      {
        title: 'Unambiguous Viewing & Selection',
        description:
          'Tap any photo to open the fullscreen Lightbox with slideshow; use the corner checkbox, Shift+Click, or long-press to select any number of photos.',
      },
      {
        title: 'Wall Post, Stories & Export',
        description:
          'Post up to 10 photos to your VK wall, generate a 9:16 VK Story rating collage card, share a deep-link, or export photos as a ZIP archive / HTML gallery.',
      },
    ],
    howToHeading: 'How-To Guides',
    howTos: [
      {
        id: 'target',
        title: 'Selecting a user or community',
        steps: [
          'Click "Select User / Community" on the target card at the top.',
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
          'Click "Build Rating!". On large communities you can Pause/Resume or click "Stop & Show" to view partial top results immediately.',
        ],
      },
      {
        id: 'share',
        title: 'Posting to Wall, VK Stories & Exporting',
        steps: [
          'Select photos via the corner checkboxes (or use "Top 10" / "Page").',
          'Click "Post to Wall" — attaches selected photos (first 10 if >10, or Top 10 if none selected) plus a deep-link.',
          'Click "Story" to render a 9:16 collage card with a clickable link sticker back to the rating.',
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
        id: 'wall10',
        question: 'Why does Wall Post attach at most 10 photos?',
        answer:
          'VK limits wall posts to 10 attachments. You can still select unlimited photos in the app — Export includes all of them, while Wall Post uses the first 10.',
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
