import type { TranslationKey } from './ru';

export const en: Record<TranslationKey, string> = {
  appTitle: 'Photo Rating 3.0',
  appSubtitle: 'Top-rated photos of VK users and communities',
  mockModeBadge: 'Local Dev Mode (Mock VK)',
  loadingInit: 'Connecting to VK…',
  initErrorTitle: 'Failed to start the app',
  initErrorDefault: 'Check your internet connection and try again.',
  retryButton: 'Retry',

  // Header & Footer
  languageToggle: 'RU',
  languageToggleTitle: 'Переключить на русский',
  helpButton: 'Help',
  settingsButton: 'Settings',
  footerAuthor: '© Leonid Azarenkov',
  footerSupport: 'Support',
  footerFavorite: 'Favorites',
  footerRecommend: 'Recommend',
  footerShare: 'Share',

  // Target & Scope
  targetChange: 'Change',
  targetSelf: 'Me',
  targetTabFriends: 'Friends',
  targetTabCommunities: 'Communities',
  targetTabLinkId: 'Link / ID',
  targetTabRecent: 'Recent',
  targetPlaceholder: 'VK link, screen name, or ID (e.g., durov, tproger)',
  albumAll: 'All albums',
  serviceAlbumWall: 'Wall',
  serviceAlbumProfile: 'Profile',
  serviceAlbumSaved: 'Saved',

  // Ranking & Actions
  metricLikes: 'By Likes',
  metricComments: 'By Comments',
  metricReposts: 'By Reposts',
  metricEngagement: 'By Engagement',
  metricDate: 'By Date',
  topNAll: 'All',
  buildRating: 'Build Rating!',
  postToWall: 'Post to Wall',
  shareStory: 'Story',
  exportPhotos: 'Export',
  copyLink: 'Copy Link',

  // Phase 1 scaffold placeholder
  readyPlaceholderTitle: 'Ready to build photo ratings',
  readyPlaceholderText:
    'VK Mini App 3.0 shell, RU/EN localization, and Mock VK Bridge are initialized.',
};
