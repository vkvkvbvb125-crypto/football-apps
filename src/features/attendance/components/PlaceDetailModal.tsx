import { Linking, Platform, StyleSheet, View } from 'react-native';
import { Modal } from '../../../components/Modal';
import { Pressable } from '../../../components/Pressable';
import { Text } from '../../../components/nativeText';
import { WebView } from 'react-native-webview';
import { Ionicons } from '@expo/vector-icons';
import { colors } from '../../../theme';

const KAKAO_MAPS_JS_KEY = process.env.EXPO_PUBLIC_KAKAO_MAPS_JS_KEY;

function buildMapHtml(latitude: number, longitude: number) {
  return `
<!DOCTYPE html>
<html>
  <head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
    <style>html, body, #map { margin: 0; padding: 0; width: 100%; height: 100%; background: #0F1512; }</style>
  </head>
  <body>
    <div id="map"></div>
    <script src="https://dapi.kakao.com/v2/maps/sdk.js?appkey=${KAKAO_MAPS_JS_KEY}&autoload=false"></script>
    <script>
      kakao.maps.load(function () {
        var center = new kakao.maps.LatLng(${latitude}, ${longitude});
        new kakao.maps.StaticMap(document.getElementById('map'), {
          center: center,
          level: 3,
          marker: { position: center }
        });
      });
    </script>
  </body>
</html>`;
}

interface KakaoMapPreviewProps {
  latitude: number;
  longitude: number;
  name: string;
}

function KakaoMapPreview({ latitude, longitude, name }: KakaoMapPreviewProps) {
  const openDirections = () => {
    const url = `https://map.kakao.com/link/to/${encodeURIComponent(name)},${latitude},${longitude}`;
    Linking.openURL(url);
  };

  // react-native-webview는 웹 플랫폼을 지원하지 않아서(자체적으로 에러 문구만 렌더링),
  // 웹에서는 지도 미리보기 대신 카카오맵으로 바로 여는 버튼만 보여준다. 앱(iOS/Android)에서는 지도 미리보기가 뜬다.
  if (Platform.OS === 'web') {
    return (
      <Pressable style={styles.webFallback} onPress={openDirections}>
        <Ionicons name="map-outline" size={20} color={colors.green} />
        <Text style={styles.webFallbackText}>지도 미리보기는 앱에서 볼 수 있어요{'\n'}여기를 눌러 카카오맵으로 열기</Text>
      </Pressable>
    );
  }

  return (
    <View style={styles.mapContainer}>
      <WebView
        source={{ html: buildMapHtml(latitude, longitude) }}
        style={styles.mapWebview}
        scrollEnabled={false}
        pointerEvents="none"
        javaScriptEnabled
        originWhitelist={['*']}
      />
      <Pressable scaleOnPress={false} style={StyleSheet.absoluteFill} onPress={openDirections} />
    </View>
  );
}

interface PlaceDetailModalProps {
  visible: boolean;
  onClose: () => void;
  name: string;
  category: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
}

export function PlaceDetailModal({ visible, onClose, name, category, address, latitude, longitude }: PlaceDetailModalProps) {
  const showMap = latitude != null && longitude != null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable scaleOnPress={false} style={styles.overlay} onPress={onClose}>
        <Pressable scaleOnPress={false} style={styles.card} onPress={() => {}}>
          <View style={styles.titleRow}>
            <Text style={styles.title}>경기 장소</Text>
            <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="닫기">
              <Ionicons name="close" size={22} color={colors.textMuted} />
            </Pressable>
          </View>

          <Text style={styles.placeName}>{name}</Text>
          {!!category && (
            <View style={styles.categoryTag}>
              <Text style={styles.categoryTagText}>{category}</Text>
            </View>
          )}
          {!!address && <Text style={styles.address}>{address}</Text>}

          {showMap && <KakaoMapPreview latitude={latitude as number} longitude={longitude as number} name={name} />}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    width: 320,
    backgroundColor: colors.modal,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.borderModal,
    padding: 24,
    gap: 8,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  title: {
    color: colors.text,
    fontSize: 16,
    fontWeight: '700',
  },
  placeName: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '700',
    marginTop: 8,
  },
  categoryTag: {
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: colors.modalRaised,
  },
  categoryTagText: {
    color: colors.green,
    fontSize: 11,
    fontWeight: '700',
  },
  address: {
    color: colors.textMuted,
    fontSize: 13,
  },
  mapContainer: {
    marginTop: 16,
    height: 180,
    borderRadius: 12,
    overflow: 'hidden',
    backgroundColor: colors.bgScreen,
  },
  mapWebview: {
    flex: 1,
    backgroundColor: 'transparent',
  },
  webFallback: {
    marginTop: 16,
    height: 96,
    borderRadius: 12,
    backgroundColor: colors.bgScreen,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  webFallbackText: {
    color: colors.textMuted,
    fontSize: 11,
    textAlign: 'center',
    lineHeight: 16,
  },
});
