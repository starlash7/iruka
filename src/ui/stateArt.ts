/** Pictures for empty, signed-out and error screens: our own covers fanned like the login page, or the glossy brand icons. */
export const stateArt = {
  stories: '/illustrations/covers-stories.webp',
  conversations: '/illustrations/covers-conversations.webp',
  search: '/illustrations/covers-search.webp',
  ranking: '/illustrations/covers-ranking.webp',
  account: '/assets/iruka-icon-account.webp',
  pearls: '/assets/iruka-icon-wallet.webp',
  studio: '/assets/iruka-icon-inventory.webp',
  error: '/assets/iruka-icon-settings.webp',
} as const;
export type StateArt = keyof typeof stateArt;
