import { createNativeBottomTabNavigator } from '@react-navigation/bottom-tabs/unstable';
import type { LinkingOptions } from '@react-navigation/native';
import { createNativeStackNavigator, type NativeStackNavigationOptions } from '@react-navigation/native-stack';
import Logo from '@/components/Logo';
import type { Features } from '@/config/features';
import { t } from '@/lib/i18n';
import CardOffersScreen from '@/screens/CardOffersScreen';
import CodeScreen from '@/screens/CodeScreen';
import DiscountCodesScreen from '@/screens/DiscountCodesScreen';
import HomeScreen from '@/screens/HomeScreen';
import MemberScreen from '@/screens/MemberScreen';
import NotFoundScreen from '@/screens/NotFoundScreen';
import PlatformScreen from '@/screens/PlatformScreen';
import { colors } from '@/theme';
import { tabsFor, type TabKey } from './tabs';
import type {
  CardStackParamList,
  DiscountStackParamList,
  MemberStackParamList,
  ReferralStackParamList,
  RootStackParamList,
  TabParamList,
} from './types';

const Root = createNativeStackNavigator<RootStackParamList>();
const Tabs = createNativeBottomTabNavigator<TabParamList>();
const ReferralStack = createNativeStackNavigator<ReferralStackParamList>();
const DiscountStack = createNativeStackNavigator<DiscountStackParamList>();
const CardStack = createNativeStackNavigator<CardStackParamList>();
const MemberStack = createNativeStackNavigator<MemberStackParamList>();

// The website's header: white bar, teal controls, hairline border.
const stackOptions: NativeStackNavigationOptions = {
  headerStyle: { backgroundColor: colors.surface },
  headerTintColor: colors.primaryDark,
  headerTitleStyle: { fontWeight: '600', color: colors.text },
  headerShadowVisible: true,
  contentStyle: { backgroundColor: colors.groupedBackground },
  headerBackButtonDisplayMode: 'minimal',
};

// Top-level screens of a tab: large title, like iOS Settings or Mail.
const largeTitle: NativeStackNavigationOptions = {
  headerLargeTitle: true,
  headerLargeTitleShadowVisible: false,
  headerLargeStyle: { backgroundColor: colors.groupedBackground },
  headerLargeTitleStyle: { color: colors.text },
};

const headerLogo = () => <Logo />;

function ReferralsNavigator() {
  return (
    <ReferralStack.Navigator screenOptions={stackOptions}>
      {/* The referral home keeps the website's logo, the brand's front door. */}
      <ReferralStack.Screen name="Home" component={HomeScreen} options={{ title: 'PromoHorse', headerTitle: headerLogo }} />
      <ReferralStack.Screen name="Platform" component={PlatformScreen} options={{ title: '' }} />
    </ReferralStack.Navigator>
  );
}

function DiscountsNavigator() {
  return (
    <DiscountStack.Navigator screenOptions={stackOptions}>
      <DiscountStack.Screen
        name="DiscountCodes"
        component={DiscountCodesScreen}
        options={{ title: t('app.discounts.title'), ...largeTitle }}
      />
    </DiscountStack.Navigator>
  );
}

function CardsNavigator() {
  return (
    <CardStack.Navigator screenOptions={stackOptions}>
      <CardStack.Screen name="CardOffers" component={CardOffersScreen} options={{ title: t('app.cards.title'), ...largeTitle }} />
    </CardStack.Navigator>
  );
}

function MemberNavigator() {
  return (
    <MemberStack.Navigator screenOptions={stackOptions}>
      <MemberStack.Screen name="Member" component={MemberScreen} options={{ title: t('app.member.title'), ...largeTitle }} />
    </MemberStack.Navigator>
  );
}

// Each tab: its own stack, a Traditional Chinese label and an SF Symbol
// (outline when idle, filled when selected, as iOS tab bars do).
const TAB_SCREENS = {
  ReferralsTab: {
    component: ReferralsNavigator,
    label: () => t('app.tabs.referrals'),
    symbol: 'ticket',
  },
  DiscountsTab: {
    component: DiscountsNavigator,
    label: () => t('app.tabs.discounts'),
    symbol: 'tag',
  },
  CardsTab: {
    component: CardsNavigator,
    label: () => t('app.tabs.cards'),
    symbol: 'creditcard',
  },
  MemberTab: {
    component: MemberNavigator,
    label: () => t('app.tabs.member'),
    symbol: 'person.crop.circle',
  },
} as const satisfies Record<TabKey, { component: () => React.JSX.Element; label: () => string; symbol: string }>;

function TabsNavigator({ features }: { features: Features }) {
  return (
    <Tabs.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primaryDark,
        tabBarInactiveTintColor: colors.muted,
      }}
    >
      {tabsFor(features).map((key) => {
        const tab = TAB_SCREENS[key];
        return (
          <Tabs.Screen
            key={key}
            name={key}
            component={tab.component}
            options={{
              title: tab.label(),
              tabBarLabel: tab.label(),
              tabBarIcon: ({ focused }) => ({
                type: 'sfSymbol',
                name: focused ? `${tab.symbol}.fill` : tab.symbol,
              }),
            }}
          />
        );
      })}
    </Tabs.Navigator>
  );
}

export function AppNavigator({ features }: { features: Features }) {
  return (
    <Root.Navigator screenOptions={stackOptions}>
      <Root.Screen name="Tabs" options={{ headerShown: false }}>
        {() => <TabsNavigator features={features} />}
      </Root.Screen>
      <Root.Screen
        name="Code"
        component={CodeScreen}
        options={{
          // UISheetPresentationController over the tab bar: two heights, swipe down to close.
          presentation: 'formSheet',
          headerShown: false,
          sheetAllowedDetents: [0.72, 1],
          sheetGrabberVisible: true,
          sheetCornerRadius: 24,
          contentStyle: { backgroundColor: colors.surface },
        }}
      />
      <Root.Screen name="NotFound" component={NotFoundScreen} options={{ title: '' }} />
    </Root.Navigator>
  );
}

/** Deep links (promohorse://p/<slug>) into the referral tab, with Home underneath for the back button. */
export function linkingFor(features: Features): LinkingOptions<RootStackParamList> {
  return {
    prefixes: ['promohorse://'],
    config: {
      screens: {
        Tabs: {
          screens: {
            ReferralsTab: {
              initialRouteName: 'Home',
              screens: { Home: '', Platform: 'p/:slug' },
            },
            ...(features.discountCodes ? { DiscountsTab: { screens: { DiscountCodes: 'discounts' } } } : {}),
            ...(features.cardOffers ? { CardsTab: { screens: { CardOffers: 'cards' } } } : {}),
            MemberTab: { screens: { Member: 'member' } },
          },
        },
        NotFound: '*',
      },
    },
  };
}
