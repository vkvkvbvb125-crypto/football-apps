// 구장 찾기의 지도 — 카카오 지도 페이지(utils/kakaoMapPage)를 띄우고 핀·선택·내 위치를 맞춘다. 못 띄우면 안내와 다시 시도.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { IconButton } from '../../../components/IconButton';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Text } from '../../../components/nativeText';
import { colors, font, size } from '../../../theme';
import { mapPage, parseMapMessage, type MapPin, type MapState } from '../utils/kakaoMapPage';
import { mapFocus, type Coords } from '../utils/venueFinder';
import { MapFrame, type MapFrameHandle } from './MapFrame';

const TIMEOUT_MS = 15_000;

interface Props {
  pins: MapPin[];
  me: Coords | null;
  selected: string | null;
  /** 목록 보기 — 지도를 끄지 않고 숨긴다. 다시 켤 때 새로 불러오지 않게 */
  hidden: boolean;
  /** 검색 중 — 답이 올 때까지 앞의 핀을 그대로 둔다 */
  busy: boolean;
  onSelect: (id: string | null) => void;
  /** 내 위치를 모를 때 '내 위치' 버튼 */
  onLocate: () => void;
}

export function VenueMap({ pins, me, selected, hidden, busy, onSelect, onLocate }: Props) {
  const key = process.env.EXPO_PUBLIC_KAKAO_MAPS_JS_KEY; // 빌드에 없으면 지도를 부르지 않고 바로 안내한다
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>(key ? 'loading' : 'failed');
  const [attempt, setAttempt] = useState(0);
  const frame = useRef<MapFrameHandle>(null);
  const html = useMemo(() => (key ? mapPage(key, { bg: colors.bgRoot, accent: colors.green, onAccent: colors.onGreen, text: colors.text }) : ''), [key]);

  // 지도에 마지막으로 보낸 상태 — 지도가 늦게 뜨거나 다시 뜨면 이것부터 보낸다
  const last = useRef<MapState | null>(null);
  const send = (m: object) => frame.current?.send(JSON.stringify(m));
  useEffect(() => {
    const prev = last.current;
    if (prev && hidden) return;
    // 답을 기다리는 동안에는 앞의 핀을 두고 고른 구장만 옮긴다
    last.current = prev && busy ? { ...prev, selected: prev.pins.some((p) => p.id === selected) ? selected : null } : { type: 'state', pins, fit: mapFocus(pins, me), me, selected };
    send(last.current);
  }, [pins, me, selected, busy, hidden]);

  useEffect(() => {
    if (status !== 'loading') return;
    const t = setTimeout(() => setStatus('failed'), TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [status, attempt]);

  const reload = () => {
    if (!key) return;
    setStatus('loading');
    setAttempt((n) => n + 1);
  };
  const select = useRef(onSelect);
  select.current = onSelect;
  const onMessage = useCallback((raw: unknown) => {
    const m = parseMapMessage(raw, new Set(last.current?.pins.map((p) => p.id)));
    if (m?.type === 'map') send(last.current!);
    else if (m?.type === 'ready') setStatus('ready'); // 시간 초과 뒤에 늦게 떠도 받아 준다
    else if (m?.type === 'failed') setStatus('failed');
    else if (m?.type === 'select') select.current(m.id);
  }, []);

  return (
    <View style={hidden ? styles.hidden : styles.map}>
      {!!key && <MapFrame key={attempt} ref={frame} html={html} onMessage={onMessage} onCrash={() => (status === 'ready' ? reload() : setStatus('failed'))} />}
      {status === 'ready' && (
        <View style={styles.tools} pointerEvents="box-none">
          <IconButton icon="locate" label="내 위치로 이동" onPress={() => (me ? send({ type: 'me' }) : onLocate())} />
          <IconButton icon="plus" label="지도 확대" onPress={() => send({ type: 'zoom', by: -1 })} />
          <IconButton icon="minus" label="지도 축소" onPress={() => send({ type: 'zoom', by: 1 })} />
        </View>
      )}
      {status === 'loading' && (
        <View style={styles.cover} accessibilityLiveRegion="polite">
          <ActivityIndicator color={colors.green} />
          <Text style={styles.sub}>지도를 불러오고 있어요</Text>
        </View>
      )}
      {status === 'failed' && (
        <View style={styles.cover} accessibilityLiveRegion="polite">
          <Text accessibilityRole="header" style={styles.title}>지도를 불러오지 못했어요</Text>
          <Text style={styles.sub}>목록과 검색은 그대로 쓸 수 있어요.</Text>
          <PrimaryButton compact quiet icon="refresh-cw" label="다시 시도" accessibilityLabel="지도 다시 시도" onPress={reload} style={styles.retry} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  map: { flex: 1, overflow: 'hidden', backgroundColor: colors.card },
  hidden: { display: 'none' },
  // 카카오 로고·저작권은 지도 아래쪽에 있다 — 버튼은 오른쪽 위에만 둔다
  tools: { position: 'absolute', top: 8, right: size.inset, gap: 8 },
  cover: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: size.inset, backgroundColor: colors.card },
  title: { color: colors.text, ...font.section, textAlign: 'center' },
  sub: { color: colors.textMuted, ...font.sub, lineHeight: 24, textAlign: 'center' },
  retry: { marginTop: 8 },
});
