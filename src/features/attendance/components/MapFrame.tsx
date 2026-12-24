// 지도 페이지를 담는 틀 — 앱은 WebView. 웹은 MapFrame.web.tsx(iframe).
import { useImperativeHandle, useMemo, useRef, type Ref } from 'react';
import { StyleSheet } from 'react-native';
import { WebView } from 'react-native-webview';
import { colors } from '../../../theme';
import { MAP_BASE_URL } from '../utils/kakaoMapPage';

export interface MapFrameHandle {
  send: (json: string) => void;
}
export interface MapFrameProps {
  ref: Ref<MapFrameHandle>;
  html: string;
  onMessage: (data: unknown) => void;
  /** 지도를 그리던 프로세스가 꺼졌다 (오래 뒤에 두었거나 메모리 부족) */
  onCrash: () => void;
}

/** 지도 문서 자신만 연다. 그 밖의 주소는 WebView 안에서도, 다른 앱으로도 열지 않는다 */
export const staysOnMap = ({ url }: { url: string }) => url === 'about:blank' || url.replace(/\/$/, '') === MAP_BASE_URL;

export function MapFrame({ ref, html, onMessage, onCrash }: MapFrameProps) {
  const web = useRef<WebView>(null);
  useImperativeHandle(ref, () => ({ send: (json) => web.current?.postMessage(json) }), []);
  const source = useMemo(() => ({ html, baseUrl: MAP_BASE_URL }), [html]); // 새 객체가 되면 지도를 처음부터 다시 부른다
  return (
    <WebView
      ref={web}
      source={source}
      originWhitelist={['*']}
      onShouldStartLoadWithRequest={staysOnMap}
      setSupportMultipleWindows={false}
      onMessage={(e) => onMessage(e.nativeEvent.data)}
      onError={onCrash}
      onRenderProcessGone={onCrash}
      onContentProcessDidTerminate={onCrash}
      thirdPartyCookiesEnabled={false}
      mixedContentMode="never"
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
      textZoom={100}
      style={styles.web}
    />
  );
}

const styles = StyleSheet.create({ web: { flex: 1, backgroundColor: colors.card } });
