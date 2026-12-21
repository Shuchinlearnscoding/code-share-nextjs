import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { colors } from '@/components/theme';
import { PlatformsProvider } from '@/lib/platforms';

export default function RootLayout() {
  return (
    <PlatformsProvider>
      <StatusBar style="light" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.navy },
          headerTintColor: '#FFFFFF',
          headerTitleStyle: { fontWeight: '700' },
          contentStyle: { backgroundColor: colors.background },
          headerBackButtonDisplayMode: 'minimal',
        }}
      >
        <Stack.Screen name="index" options={{ title: 'PromoHorse' }} />
        <Stack.Screen name="p/[slug]" options={{ title: '' }} />
      </Stack>
    </PlatformsProvider>
  );
}
