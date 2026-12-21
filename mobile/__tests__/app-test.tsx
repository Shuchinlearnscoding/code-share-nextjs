import { Linking } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { fireEvent, renderRouter, screen, waitFor } from 'expo-router/testing-library';
import { foodpandaCode, mockApi, platformsResponse, richartCode } from './fixtures';

jest.mock('expo-clipboard', () => ({ setStringAsync: jest.fn(async () => true) }));
jest.mock('expo-web-browser', () => ({ openBrowserAsync: jest.fn(async () => ({ type: 'opened' })) }));

const APP_DIR = './src/app';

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

beforeEach(() => {
  jest.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});

describe('app startup', () => {
  test('opens on the home screen and lists platforms that have codes', async () => {
    mockSite();
    await renderRouter(APP_DIR);

    expect(screen).toHavePathname('/');
    expect(screen.getByText('搜尋邀請碼')).toBeTruthy();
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
    await renderRouter(APP_DIR);

    expect(await screen.findByText('平台資料載入失敗，請稍後再試')).toBeTruthy();
    mockSite();
    await fireEvent.press(screen.getByText('重新載入'));
    expect(await screen.findByText('Richart')).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe('home flows', () => {
  test('random match shows a code and opening it records a use', async () => {
    const { calls } = mockSite();
    await renderRouter(APP_DIR);
    await screen.findByText('Richart');

    await fireEvent.press(screen.getByText('隨機獲取邀請碼'));
    expect(await screen.findByText(richartCode.referralUrl!)).toBeTruthy();

    await fireEvent.press(screen.getByText('開啟推薦連結'));
    await waitFor(() => expect(Linking.openURL).toHaveBeenCalledWith(richartCode.referralUrl));
    expect(calls.some((c) => c.url.pathname === '/api/referrals/events')).toBe(true);
    expect(await screen.findByText('已為您開啟推薦連結')).toBeTruthy();
  });

  test('a query naming one platform opens that platform page', async () => {
    mockSite();
    await renderRouter(APP_DIR);
    await screen.findByText('Richart');

    await fireEvent.changeText(screen.getByLabelText('搜尋邀請碼'), 'foodpanda');
    await fireEvent(screen.getByLabelText('搜尋邀請碼'), 'submitEditing');

    await waitFor(() => expect(screen).toHavePathname('/p/foodpanda'));
    expect(await screen.findByText('Foodpanda 邀請碼・推薦碼')).toBeTruthy();
  });

  test('category filter narrows the listed platforms', async () => {
    mockSite();
    await renderRouter(APP_DIR);
    await screen.findByText('Foodpanda');

    await fireEvent.press(screen.getByRole('button', { name: '銀行類' }));
    expect(screen.queryByText('Foodpanda')).toBeNull();
    expect(screen.getByText('Richart')).toBeTruthy();
  });
});

describe('platform route /p/[slug]', () => {
  test('deep link loads the platform and copies a plain code', async () => {
    mockSite({ match: foodpandaCode });
    await renderRouter(APP_DIR, { initialUrl: '/p/foodpanda' });

    expect(await screen.findByText('Foodpanda 邀請碼・推薦碼')).toBeTruthy();
    expect(screen.getByText(/目前有 3 組可用的Foodpanda邀請碼/)).toBeTruthy();

    await fireEvent.press(screen.getByText('取得 Foodpanda 邀請碼'));
    expect(await screen.findByText('PANDA123')).toBeTruthy();

    await fireEvent.press(screen.getByText('複製邀請碼'));
    await waitFor(() => expect(Clipboard.setStringAsync).toHaveBeenCalledWith('PANDA123'));
  });

  test('a platform without codes asks for one instead of offering a match', async () => {
    mockSite();
    await renderRouter(APP_DIR, { initialUrl: '/p/ubereats' });

    expect(await screen.findByText('我有這個平台的邀請碼，去分享')).toBeTruthy();
    expect(screen.queryByText('取得 Ubereats 邀請碼')).toBeNull();
  });

  test('an unknown slug says so', async () => {
    mockSite();
    await renderRouter(APP_DIR, { initialUrl: '/p/does-not-exist' });
    expect(await screen.findByText('找不到這個平台')).toBeTruthy();
  });

  test('no code left reports it instead of failing silently', async () => {
    mockSite({ match: null });
    await renderRouter(APP_DIR, { initialUrl: '/p/foodpanda' });

    await fireEvent.press(await screen.findByText('取得 Foodpanda 邀請碼'));
    expect(await screen.findByText('目前沒有可用的邀請碼了，稍後再來看看')).toBeTruthy();
  });
});
