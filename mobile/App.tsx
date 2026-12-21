import { NavigationContainer, type LinkingOptions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';
import Logo from '@/components/Logo';
import { PlatformsProvider } from '@/lib/platforms';
import type { RootStackParamList } from '@/navigation/types';
import HomeScreen from '@/screens/HomeScreen';
import NotFoundScreen from '@/screens/NotFoundScreen';
import CodeScreen from '@/screens/CodeScreen';
import PlatformScreen from '@/screens/PlatformScreen';
import { colors } from '@/theme';

const Stack = createNativeStackNavigator<RootStackParamList>();

// The home screen shows the PromoHorse logo, like the website's header;
// detail screens use a native title.
const headerLogo = () => <Logo />;

const fallbackSafeAreaMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

const linking: LinkingOptions<RootStackParamList> = {
  prefixes: ['promohorse://'],
  config: {
    screens: {
      Home: '',
      Platform: 'p/:slug',
      NotFound: '*',
    },
  },
};

export default function App() {
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics ?? fallbackSafeAreaMetrics}>
      <PlatformsProvider>
        <StatusBar barStyle="dark-content" />
        <NavigationContainer linking={linking}>
          <Stack.Navigator
            screenOptions={{
              // The website's header: white bar, teal controls, hairline border.
              headerStyle: { backgroundColor: colors.surface },
              headerTintColor: colors.primaryDark,
              headerTitleStyle: { fontWeight: '600', color: colors.text },
              headerShadowVisible: true,
              contentStyle: { backgroundColor: colors.groupedBackground },
              headerBackButtonDisplayMode: 'minimal',
            }}
          >
            <Stack.Screen name="Home" component={HomeScreen} options={{ title: 'PromoHorse', headerTitle: headerLogo }} />
            <Stack.Screen name="Platform" component={PlatformScreen} options={{ title: '' }} />
            <Stack.Screen
              name="Code"
              component={CodeScreen}
              options={{
                // UISheetPresentationController: half height, drag up for more, swipe down to close.
                presentation: 'formSheet',
                headerShown: false,
                sheetAllowedDetents: [0.72, 1],
                sheetGrabberVisible: true,
                sheetCornerRadius: 24,
                contentStyle: { backgroundColor: colors.surface },
              }}
            />
            <Stack.Screen name="NotFound" component={NotFoundScreen} options={{ title: '' }} />
          </Stack.Navigator>
        </NavigationContainer>
      </PlatformsProvider>
    </SafeAreaProvider>
  );
}
