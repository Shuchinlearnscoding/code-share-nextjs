export type RootStackParamList = {
  Home: undefined;
  Platform: { slug: string };
  /**
   * The code sheet. With a platformId it draws from that platform (merchant
   * page); otherwise from the search query, or from every platform.
   */
  Code: { platformId?: string; platformName?: string; query?: string };
  NotFound: undefined;
};
