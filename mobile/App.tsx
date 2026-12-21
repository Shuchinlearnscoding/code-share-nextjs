import { NavigationContainer, type LinkingOptions } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { StatusBar } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';
import { colors } from '@/components/theme';
import { PlatformsProvider } from '@/lib/platforms';
import type { RootStackParamList } from '@/navigation/types';
import HomeScreen from '@/screens/HomeScreen';
import NotFoundScreen from '@/screens/NotFoundScreen';
import PlatformScreen from '@/screens/PlatformScreen';

const Stack = createNativeStackNavigator<RootStackParamList>();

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
        <StatusBar barStyle="light-content" />
        <NavigationContainer linking={linking}>
          <Stack.Navigator
            screenOptions={{
              headerStyle: { backgroundColor: colors.navy },
              headerTintColor: '#FFFFFF',
              headerTitleStyle: { fontWeight: '700' },
              contentStyle: { backgroundColor: colors.background },
              headerBackButtonDisplayMode: 'minimal',
            }}
          >
            <Stack.Screen name="Home" component={HomeScreen} options={{ title: 'PromoHorse' }} />
            <Stack.Screen name="Platform" component={PlatformScreen} options={{ title: '' }} />
            <Stack.Screen name="NotFound" component={NotFoundScreen} options={{ title: '' }} />
          </Stack.Navigator>
        </NavigationContainer>
      </PlatformsProvider>
    </SafeAreaProvider>
  );
}
