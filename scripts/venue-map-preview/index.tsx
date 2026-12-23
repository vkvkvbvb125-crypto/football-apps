// 풋살장 찾기(지도 탐색) 캡처용 웹 미리보기 진입점 — 앱 번들에는 들어가지 않는다 (앱 진입점은 index.ts).
// 실제 VenueExploreScreen 을 띄운다. Supabase 주소가 닿지 않으면 화면이 샘플 구장을 쓴다. 실행: capture.mjs 참고.
import { registerRootComponent } from 'expo';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { VenueExploreScreen } from '../../src/features/venues/VenueExploreScreen';
import { useAppFonts } from '../../src/lib/fonts';
import { colors } from '../../src/theme';

const Stack = createNativeStackNavigator();
function Preview() {
  useAppFonts();
  return (
    <SafeAreaProvider>
      <NavigationContainer theme={{ ...DarkTheme, colors: { ...DarkTheme.colors, background: colors.bgRoot, card: colors.bgRoot } }}>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="VenueExplore" component={VenueExploreScreen} />
        </Stack.Navigator>
      </NavigationContainer>
    </SafeAreaProvider>
  );
}
registerRootComponent(Preview);
