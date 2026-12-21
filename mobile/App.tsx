import { NavigationContainer } from '@react-navigation/native';
import { useMemo } from 'react';
import { StatusBar } from 'react-native';
import { initialWindowMetrics, SafeAreaProvider } from 'react-native-safe-area-context';
import { FEATURES, type Features } from '@/config/features';
import { PlatformsProvider } from '@/lib/platforms';
import { AppNavigator, linkingFor } from '@/navigation/AppNavigator';

const fallbackSafeAreaMetrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

/** `features` is for tests; the app always uses src/config/features.ts. */
export default function App({ features = FEATURES }: { features?: Features }) {
  const linking = useMemo(() => linkingFor(features), [features]);
  return (
    <SafeAreaProvider initialMetrics={initialWindowMetrics ?? fallbackSafeAreaMetrics}>
      <PlatformsProvider>
        <StatusBar barStyle="dark-content" />
        <NavigationContainer linking={linking}>
          <AppNavigator features={features} />
        </NavigationContainer>
      </PlatformsProvider>
    </SafeAreaProvider>
  );
}
