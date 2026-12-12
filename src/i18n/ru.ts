export const ru = {
  appTitle: 'Рейтинг фото 3.0',
  appSubtitle: 'Лучшие фотографии пользователей и сообществ ВКонтакте',
  mockModeBadge: 'Локальный режим (Mock VK)',
  loadingInit: 'Подключение к ВКонтакте…',
  initErrorTitle: 'Не удалось запустить приложение',
  initErrorDefault: 'Проверьте подключение к интернету и попробуйте снова.',
  retryButton: 'Повторить',

  // Header & Footer
  languageToggle: 'EN',
  languageToggleTitle: 'Switch to English',
  helpButton: 'Помощь',
  settingsButton: 'Настройки',
  footerAuthor: '© Леонид Азаренков',
  footerSupport: 'Поддержка',
  footerFavorite: 'В избранное',
  footerRecommend: 'Рекомендовать',
  footerShare: 'Поделиться',

  // Target & Scope
  targetChange: 'Выбрать',
  targetSelf: 'Я',
  targetTabFriends: 'Друзья',
  targetTabCommunities: 'Сообщества',
  targetTabLinkId: 'Ссылка / ID',
  targetTabRecent: 'Недавние',
  targetPlaceholder: 'Ссылка на VK, короткое имя или ID (например, durov, tproger)',
  albumAll: 'Все альбомы',
  serviceAlbumWall: 'Стена',
  serviceAlbumProfile: 'Профиль',
  serviceAlbumSaved: 'Сохранённые',

  // Ranking & Actions
  metricLikes: 'По лайкам',
  metricComments: 'По комментариям',
  metricReposts: 'По репостам',
  metricEngagement: 'По вовлечённости',
  metricDate: 'По дате',
  topNAll: 'Все',
  buildRating: 'Рейтинг!',
  postToWall: 'На стену',
  shareStory: 'В историю',
  exportPhotos: 'Экспорт',
  copyLink: 'Копировать ссылку',

  // Phase 1 scaffold placeholder
  readyPlaceholderTitle: 'Готово к построению рейтинга',
  readyPlaceholderText:
    'Базовая оболочка VK Mini App 3.0, локализация и Mock VK Bridge инициализированы.',
} as const;

export type TranslationKey = keyof typeof ru;
