import type { NativeBottomTabScreenProps } from '@react-navigation/bottom-tabs/unstable';
import type { CompositeScreenProps, NavigatorScreenParams } from '@react-navigation/native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';

// Navigation tree:
//   Root stack
//   ├─ Tabs (native UITabBarController)
//   │   ├─ ReferralsTab  邀請碼     stack: Home, Platform
//   │   ├─ DiscountsTab  折扣碼     stack: DiscountCodes     (feature flag)
//   │   ├─ CardsTab      信用卡優惠  stack: CardOffers        (feature flag)
//   │   └─ MemberTab     會員       stack: Member
//   ├─ Code      sheet over every tab
//   └─ NotFound

export type ReferralStackParamList = {
  Home: undefined;
  Platform: { slug: string };
};

export type DiscountStackParamList = { DiscountCodes: undefined };
export type CardStackParamList = { CardOffers: undefined };
export type MemberStackParamList = { Member: undefined };

export type TabParamList = {
  ReferralsTab: NavigatorScreenParams<ReferralStackParamList> | undefined;
  DiscountsTab: NavigatorScreenParams<DiscountStackParamList> | undefined;
  CardsTab: NavigatorScreenParams<CardStackParamList> | undefined;
  MemberTab: NavigatorScreenParams<MemberStackParamList> | undefined;
};

export type RootStackParamList = {
  Tabs: NavigatorScreenParams<TabParamList> | undefined;
  /**
   * The member referral code sheet. With a platformId it draws from that
   * platform (merchant page); otherwise from the search query, or from every
   * platform.
   */
  Code: { platformId?: string; platformName?: string; query?: string };
  NotFound: undefined;
};

/** Props for a screen inside a tab's stack, able to reach the tabs and the root stack. */
export type TabStackScreenProps<
  StackParams extends Record<string, object | undefined>,
  Name extends keyof StackParams & string,
  Tab extends keyof TabParamList,
> = CompositeScreenProps<
  NativeStackScreenProps<StackParams, Name>,
  CompositeScreenProps<NativeBottomTabScreenProps<TabParamList, Tab>, NativeStackScreenProps<RootStackParamList>>
>;

export type RootScreenProps<Name extends keyof RootStackParamList> = NativeStackScreenProps<RootStackParamList, Name>;
