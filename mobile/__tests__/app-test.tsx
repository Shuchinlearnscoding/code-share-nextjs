import { Linking, Share } from 'react-native';
import { trigger } from 'react-native-haptic-feedback';
import Clipboard from '@react-native-clipboard/clipboard';
import { NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import App from '../App';
import { FEATURES } from '@/config/features';
import { shareInviteCode } from '@/lib/codeActions';
import { linkingFor } from '@/navigation/AppNavigator';
import { tabsFor } from '@/navigation/tabs';
import { PlatformsProvider } from '@/lib/platforms';
import type { RootStackParamList } from '@/navigation/types';
import CodeScreen from '@/screens/CodeScreen';
import NotFoundScreen from '@/screens/NotFoundScreen';
import PlatformScreen from '@/screens/PlatformScreen';
import { foodpandaCode, mockApi, platformsResponse, richartCode } from './fixtures';

const Stack = createNativeStackNavigator<RootStackParamList>();
// The platform screen and the code sheet side by side, without the tabs.
const PlatformStack = createNativeStackNavigator<any>();
const PlatformScreenAny = PlatformScreen as React.ComponentType<any>;
const CodeScreenAny = CodeScreen as React.ComponentType<any>;

function mockSite({ match = richartCode }: { match?: typeof richartCode | null } = {}) {
  return mockApi((url) => {
    if (url.pathname === '/api/referrals/platforms') return { body: platformsResponse };
    if (url.pathname === '/api/referrals/match') {
      return match ? { body: { inviteCode: match } } : { status: 404, body: { message: '找不到可用的邀請碼' } };
    }
    if (url.pathname === '/api/referrals/events') return { body: { ok: true } };
    return undefined;
  });
}

async function renderApp() {
  return render(<App />);
}

async function renderPlatform(slug: string) {
  return render(
    <PlatformsProvider>
      <NavigationContainer>
        <PlatformStack.Navigator>
          <PlatformStack.Screen name="Platform" component={PlatformScreenAny} initialParams={{ slug }} />
          <PlatformStack.Screen name="Code" component={CodeScreenAny} options={{ presentation: 'formSheet' }} />
        </PlatformStack.Navigator>
      </NavigationContainer>
    </PlatformsProvider>,
  );
}

beforeEach(() => {
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('app startup', () => {
  test('opens on the home screen and lists platforms that have codes', async () => {
    mockSite();
    await renderApp();

    expect(screen.getByLabelText('搜尋邀請碼')).toBeTruthy();
    expect(await screen.findByText('Richart')).toBeTruthy();
    expect(screen.getByText('Foodpanda')).toBeTruthy();
    // No code, so not a popular tile (same rule as the website).
    expect(screen.queryByText('Ubereats')).toBeNull();
    // The system "uncategorized" bucket is never a filter.
    expect(screen.getByRole('button', { name: '銀行類' })).toBeTruthy();
    expect(screen.queryByText('未分類')).toBeNull();
  });

  test('offers a retry when the platform list cannot load', async () => {
    const { fetchMock } = mockApi(() => ({ status: 500, body: {} }));
    await renderApp();

    expect(await screen.findByText('平台資料載入失敗，請稍後再試')).toBeTruthy();
    mockSite();
    await fireEvent.press(screen.getByText('重新載入'));
    expect(await screen.findByText('Richart')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('home flows', () => {
  test('random match shows a code in a sheet and opening it records a use', async () => {
    const { calls } = mockSite();
    await renderApp();
    await screen.findByText('Richart');

    await fireEvent.press(screen.getByRole('button', { name: '隨機獲取邀請碼' }));
    expect(await screen.findByText(richartCode.referralUrl!)).toBeTruthy();

    await fireEvent.press(screen.getByText('開啟推薦連結'));
    await waitFor(() => expect(Linking.openURL).toHaveBeenCalledWith(richartCode.referralUrl));
    expect(calls.some((c) => c.url.pathname === '/api/referrals/events')).toBe(true);
    expect(await screen.findByText('已為您開啟推薦連結')).toBeTruthy();
    expect(trigger).toHaveBeenCalledWith('notificationSuccess', expect.anything());
  });

  test('typing filters the platform list in place', async () => {
    mockSite();
    await renderApp();
    await screen.findByText('Richart');

    await fireEvent.changeText(screen.getByLabelText('搜尋邀請碼'), 'pan');
    expect(screen.getByText('搜尋結果')).toBeTruthy();
    expect(screen.getByText('Foodpanda')).toBeTruthy();
    expect(screen.queryByText('Richart')).toBeNull();
  });

  test('share my codes is on the home screen and opens the website', async () => {
    mockSite();
    await renderApp();

    await screen.findByText('Richart');
    // The first match is the home list; the 會員 tab has the same row.
    await fireEvent.press(screen.getAllByText('分享我的邀請碼')[0]);
    expect(Linking.openURL).toHaveBeenCalledWith('https://www.promohorse.com/manageCode');
  });

  test('a query naming one platform opens that platform page', async () => {
    mockSite();
    await renderApp();
    await screen.findByText('Richart');

    await fireEvent.changeText(screen.getByLabelText('搜尋邀請碼'), 'foodpanda');
    await fireEvent(screen.getByLabelText('搜尋邀請碼'), 'submitEditing');

    expect(await screen.findByText('Foodpanda 邀請碼・推薦碼')).toBeTruthy();
  });

  test('category filter narrows the listed platforms', async () => {
    mockSite();
    await renderApp();
    await screen.findByText('Foodpanda');

    await fireEvent.press(screen.getByRole('button', { name: '銀行類' }));
    expect(screen.queryByText('Foodpanda')).toBeNull();
    expect(screen.getByText('Richart')).toBeTruthy();
  });
});

describe('platform screen', () => {
  test('loads the platform and copies a plain code', async () => {
    mockSite({ match: foodpandaCode });
    await renderPlatform('foodpanda');

    expect(await screen.findByText('Foodpanda 邀請碼・推薦碼')).toBeTruthy();
    expect(screen.getByText(/目前有 3 組可用的Foodpanda邀請碼/)).toBeTruthy();

    await fireEvent.press(screen.getByText('取得 Foodpanda 邀請碼'));
    expect(await screen.findByText('PANDA123')).toBeTruthy();

    await fireEvent.press(screen.getByText('複製邀請碼'));
    await waitFor(() => expect(Clipboard.setString).toHaveBeenCalledWith('PANDA123'));
  });

  test('one tap on the code copies it, with a haptic and a confirmation', async () => {
    const { calls } = mockSite({ match: foodpandaCode });
    await renderPlatform('foodpanda');

    await fireEvent.press(await screen.findByText('取得 Foodpanda 邀請碼'));
    await fireEvent.press(await screen.findByText('PANDA123'));

    expect(Clipboard.setString).toHaveBeenCalledWith('PANDA123');
    expect(trigger).toHaveBeenCalledWith('notificationSuccess', expect.anything());
    expect(await screen.findByText(/邀請碼已複製/)).toBeTruthy();
    expect(calls.some((c) => c.url.pathname === '/api/referrals/events')).toBe(true);
  });

  test('share opens the iOS share sheet with the code', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'dismissedAction', activityType: undefined });
    mockSite({ match: foodpandaCode });
    await renderPlatform('foodpanda');

    await fireEvent.press(await screen.findByText('取得 Foodpanda 邀請碼'));
    await screen.findByText('PANDA123');
    await fireEvent.press(screen.getByText('分享'));

    const page = 'https://www.promohorse.com/p/foodpanda';
    expect(share).toHaveBeenCalledWith({ message: `Foodpanda 邀請碼：PANDA123 ‧ 更多邀請碼：${page}`, url: page });
  });

  test('a shared link uses the platform page, encoded like the website, or the home page', async () => {
    const share = jest.spyOn(Share, 'share').mockResolvedValue({ action: 'dismissedAction', activityType: undefined });

    await shareInviteCode({ ...richartCode, platformName: '悠遊付' }, '悠遊付');
    const page = 'https://www.promohorse.com/p/%E6%82%A0%E9%81%8A%E4%BB%98';
    expect(share).toHaveBeenLastCalledWith({
      message: `悠遊付 推薦連結：${richartCode.referralUrl} ‧ 更多邀請碼：${page}`,
      url: page,
    });

    await shareInviteCode(foodpandaCode, null);
    expect(share).toHaveBeenLastCalledWith({
      message: 'Foodpanda 邀請碼：PANDA123 ‧ 更多邀請碼：https://www.promohorse.com/',
      url: 'https://www.promohorse.com/',
    });
  });

  test('try another never asks for a code already shown', async () => {
    const { calls } = mockSite({ match: foodpandaCode });
    await renderPlatform('foodpanda');

    await fireEvent.press(await screen.findByText('取得 Foodpanda 邀請碼'));
    await screen.findByText('PANDA123');
    await fireEvent.press(screen.getByText('換一組'));

    await waitFor(() => {
      const matches = calls.filter((c) => c.url.pathname === '/api/referrals/match');
      expect(matches).toHaveLength(2);
      expect(matches[1].url.searchParams.get('excludeIds')).toBe('code-2');
      expect(matches[1].url.searchParams.get('platformId')).toBe('p-foodpanda');
    });
  });

  test('a platform without codes asks for one instead of offering a match', async () => {
    mockSite();
    await renderPlatform('ubereats');

    expect(await screen.findByText('我有這個平台的邀請碼，去分享')).toBeTruthy();
    expect(screen.queryByText('取得 Ubereats 邀請碼')).toBeNull();
  });

  test('an unknown slug says so', async () => {
    mockSite();
    await renderPlatform('does-not-exist');
    expect(await screen.findByText('找不到這個平台')).toBeTruthy();
  });

  test('no code left reports it instead of failing silently', async () => {
    mockSite({ match: null });
    await renderPlatform('foodpanda');

    await fireEvent.press(await screen.findByText('取得 Foodpanda 邀請碼'));
    expect(await screen.findByText('目前沒有可用的邀請碼了，稍後再來看看')).toBeTruthy();
  });
});

describe('website look', () => {
  test('a platform page lists other platforms in its category that have codes', async () => {
    const mos = { ...platformsResponse.platforms[1], id: 'p-mos', name: 'MOS', slug: 'mos', codeCount: 2 };
    mockApi((url) =>
      url.pathname === '/api/referrals/platforms'
        ? { body: { ...platformsResponse, platforms: [...platformsResponse.platforms, mos] } }
        : undefined,
    );
    await renderPlatform('foodpanda');

    expect(await screen.findByText('餐飲類的其他平台')).toBeTruthy();
    expect(screen.getByText('MOS')).toBeTruthy();
    expect(screen.getByText('2 組')).toBeTruthy();
    // Same rule as the website: platforms without codes are not suggested.
    expect(screen.queryByText('Ubereats')).toBeNull();
  });

  test('unknown routes show the branded 404 with a way home', async () => {
    await render(
      <NavigationContainer>
        <Stack.Navigator>
          <Stack.Screen name="NotFound" component={NotFoundScreen} />
        </Stack.Navigator>
      </NavigationContainer>,
    );

    expect(await screen.findByText('404')).toBeTruthy();
    expect(screen.getByText('找不到這個頁面')).toBeTruthy();
    expect(screen.getByRole('link', { name: '回首頁' })).toBeTruthy();
  });
});

type HostNode = { type: string; props: Record<string, unknown>; children: (HostNode | string)[] | null };

/** Titles of the native tab bar items (RNSTabsScreenIOS hosts), in order. */
function tabTitles(): string[] {
  const titles: string[] = [];
  const walk = (node: HostNode | HostNode[] | string | null) => {
    if (!node || typeof node === 'string') return;
    if (Array.isArray(node)) return node.forEach(walk);
    if (node.type === 'RNSTabsScreenIOS') titles.push(String(node.props.title));
    node.children?.forEach(walk);
  };
  walk(screen.toJSON() as unknown as HostNode);
  return titles;
}

describe('tab bar', () => {
  test('by default shows all four tabs: 邀請碼, 折扣碼, 信用卡優惠, 會員', async () => {
    mockSite();
    await renderApp();
    await screen.findByText('Richart');

    expect(FEATURES).toEqual({ discountCodes: true, cardOffers: true });
    expect(tabTitles()).toEqual(['邀請碼', '折扣碼', '信用卡優惠', '會員']);
  });

  test('折扣碼 and 信用卡優惠 are empty placeholders, separate from referral codes', async () => {
    const { calls } = mockSite();
    await renderApp();
    await screen.findByText('Richart');

    // The tabs are mounted but not selected, so their content is hidden from accessibility.
    expect(await screen.findByText('商家折扣碼', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('這裡會列出商家提供的折扣碼，和會員分享的邀請碼分開。', { includeHiddenElements: true })).toBeTruthy();
    expect(screen.getByText('這裡會整理各家信用卡的優惠活動。', { includeHiddenElements: true })).toBeTruthy();
    // No data behind them yet: the app only loads the referral platform list.
    expect(new Set(calls.map((c) => c.url.pathname))).toEqual(new Set(['/api/referrals/platforms']));
  });

  test('switching the flags off hides those tabs', async () => {
    mockSite();
    await render(<App features={{ discountCodes: false, cardOffers: false }} />);
    await screen.findByText('Richart');

    expect(tabTitles()).toEqual(['邀請碼', '會員']);
  });

  test('each flag works on its own', () => {
    expect(tabsFor({ discountCodes: true, cardOffers: false })).toEqual(['ReferralsTab', 'DiscountsTab', 'MemberTab']);
    expect(tabsFor({ discountCodes: false, cardOffers: true })).toEqual(['ReferralsTab', 'CardsTab', 'MemberTab']);
  });

  test('deep links reach only the tabs that are on', () => {
    const tabsConfig = (features: typeof FEATURES) =>
      (linkingFor(features).config?.screens.Tabs as { screens: Record<string, unknown> }).screens;
    expect(Object.keys(tabsConfig(FEATURES))).toEqual(['ReferralsTab', 'DiscountsTab', 'CardsTab', 'MemberTab']);
    expect(Object.keys(tabsConfig({ discountCodes: false, cardOffers: false }))).toEqual(['ReferralsTab', 'MemberTab']);
  });

  test('the 會員 tab holds sharing, account and about links to the website', async () => {
    mockSite();
    await renderApp();
    await screen.findByText('Richart');

    // Not the selected tab, so its rows are hidden from accessibility until shown.
    await fireEvent.press(await screen.findByText('登入或註冊', { includeHiddenElements: true }));
    expect(Linking.openURL).toHaveBeenCalledWith('https://www.promohorse.com/auth/login');
    await fireEvent.press(screen.getByText('關於我們', { includeHiddenElements: true }));
    expect(Linking.openURL).toHaveBeenCalledWith('https://www.promohorse.com/aboutUs');
  });
});
