// 풋살장 찾기 — 지도 탐색. 핀을 누르면 사진·정보 카드, 저장(북마크), 지도 ↔ 목록 전환.
// 구장: venues 테이블(fetchExploreVenues) — 비어 있으면 샘플 구장(카드에 '샘플').
// 거리·위치 권한: venueFinder(resolveLocation·sortByDistance) — 일정의 장소 검색과 같은 규칙.
// ponytail: 지도는 react-native-svg 로 그린 약도(실제 지도 타일 아님, 이동·확대 없음). 실제 지도는 react-native-maps(+Android Google Maps API 키)
//           또는 카카오맵을 붙일 때 MapCanvas 만 바꾸면 된다 — 핀 좌표는 fitToBox 로 이미 위경도에서 계산한다.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AppState, FlatList, Image, Linking, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import * as Location from 'expo-location';
import { useNavigation } from '@react-navigation/native';
import { ScreenGradient } from '../../components/ScreenGradient';
import { Pressable } from '../../components/Pressable';
import { Text } from '../../components/nativeText';
import { Chip } from '../../components/Chip';
import { Segmented } from '../../components/Segmented';
import { ToneChip } from '../../components/ToneChip';
import { EmptyState, LoadingState } from '../../components/EmptyState';
import { colors, font, radius, raised, shadow, size, glass } from '../../theme';
import { fetchExploreVenues, SAMPLE_VENUES, type Venue } from '../attendance/services/venueService';
import { distanceLabel, fitToBox, resolveLocation, sortByDistance, type Coords, type LocationOutcome } from '../attendance/utils/venueFinder';
import { useSavedVenues } from './savedVenues';

type Mode = 'map' | 'list';
type Filter = 'all' | 'indoor' | 'saved';
type Place = Venue & { distanceKm: number | null };

const MODES = [
  { key: 'map', label: '지도' },
  { key: 'list', label: '목록' },
] as const;

/** 내 위치가 가장 가까운 구장에서 이만큼(km) 안일 때만 지도에 같이 맞춘다 — 멀리 있으면 구장들이 한 점으로 뭉친다 */
const ME_ON_MAP_KM = 20;

export function VenueExploreScreen() {
  const navigation = useNavigation();
  const [venues, setVenues] = useState<Venue[] | null>(null);
  const [coords, setCoords] = useState<Coords | null>(null);
  const [locationIssue, setLocationIssue] = useState<Exclude<LocationOutcome, { kind: 'ok' }> | null>(null);
  const [mode, setMode] = useState<Mode>('map');
  const [filter, setFilter] = useState<Filter>('all');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const savedIds = useSavedVenues((s) => s.ids);
  const toggleSaved = useSavedVenues((s) => s.toggle);

  useEffect(() => {
    fetchExploreVenues().catch(() => SAMPLE_VENUES).then(setVenues);
    useSavedVenues.getState().load();
  }, []);

  const locate = useCallback(async (ask: boolean) => {
    const out = await resolveLocation(Location, { ask });
    if (out.kind === 'ok') {
      setCoords(out.coords);
      setLocationIssue(null);
    } else setLocationIssue(out);
  }, []);
  useEffect(() => {
    locate(true);
  }, [locate]);
  // 설정 앱에서 권한을 켜고 돌아오면 다시 확인
  useEffect(() => {
    if (!locationIssue) return;
    const sub = AppState.addEventListener('change', (s) => s === 'active' && locate(false));
    return () => sub.remove();
  }, [locationIssue, locate]);

  const places = useMemo(() => sortByDistance(venues ?? [], coords), [venues, coords]);
  const shown = useMemo(
    () => places.filter((p) => (filter === 'indoor' ? p.isIndoor : filter === 'saved' ? savedIds.includes(p.id) : true)),
    [places, filter, savedIds]
  );
  const selected = shown.find((p) => p.id === selectedId) ?? null;
  const isSample = !!venues?.some((v) => v.isSample);

  const openOnMap = (id: string) => {
    setSelectedId(id);
    setMode('map');
  };

  return (
    <ScreenGradient>
      <View style={styles.header}>
        {navigation.canGoBack() && (
          <Pressable onPress={() => navigation.goBack()} style={styles.back} accessibilityRole="button" accessibilityLabel="뒤로">
            <Ionicons name="chevron-back" size={24} color={colors.text} />
          </Pressable>
        )}
        <Text style={styles.title}>풋살장 찾기</Text>
        <Segmented options={MODES} value={mode} onChange={setMode} accessibilityLabel="보기 방식" style={styles.modes} />
      </View>

      <View style={styles.filters} role="radiogroup" aria-label="구장 거르기">
        <Chip role="radio" label="전체" selected={filter === 'all'} onPress={() => setFilter('all')} style={styles.filterChip} />
        <Chip role="radio" label="실내" selected={filter === 'indoor'} onPress={() => setFilter('indoor')} style={styles.filterChip} />
        <Chip role="radio" label={`저장 ${savedIds.length}`} selected={filter === 'saved'} onPress={() => setFilter('saved')} style={styles.filterChip} />
      </View>

      {locationIssue && (
        <View style={styles.notice}>
          <Ionicons name="navigate-outline" size={16} color={colors.textMuted} />
          <Text style={styles.noticeText}>
            {locationIssue.kind === 'denied'
              ? '위치 권한이 꺼져 있어 거리 없이 보여 드려요'
              : locationIssue.servicesOff
                ? '위치 서비스(GPS)가 꺼져 있어 거리 없이 보여 드려요'
                : '현재 위치를 가져오지 못해 거리 없이 보여 드려요'}
          </Text>
          <Pressable
            onPress={() => (locationIssue.kind === 'denied' && !locationIssue.canAskAgain ? Linking.openSettings().catch(() => {}) : locate(true))}
            style={styles.noticeAction}
            accessibilityRole="button"
          >
            <Text style={styles.noticeActionText}>
              {locationIssue.kind === 'unavailable' ? '다시 시도' : locationIssue.canAskAgain ? '권한 허용' : '설정 열기'}
            </Text>
          </Pressable>
        </View>
      )}

      {!venues ? (
        <LoadingState />
      ) : shown.length === 0 ? (
        <EmptyState
          title={filter === 'saved' ? '저장한 구장이 없어요' : '보여 줄 구장이 없어요'}
          subtitle={filter === 'saved' ? '구장 카드의 책갈피를 누르면 여기 모아 둘게요' : '다른 조건으로 다시 찾아보세요'}
          actionLabel="전체 구장 보기"
          onAction={() => setFilter('all')}
        />
      ) : mode === 'map' ? (
        <View style={styles.mapWrap}>
          <MapCanvas places={shown} me={coords} selectedId={selected?.id ?? null} savedIds={savedIds} onSelect={setSelectedId} />
          <View style={styles.mapTop} pointerEvents="none">
            <Text style={styles.countPill}>
              {coords ? '가까운 순 ' : ''}
              {shown.length}곳{isSample ? ' · 샘플' : ''}
            </Text>
          </View>
          <View style={styles.mapBottom} pointerEvents="box-none">
            {selected ? (
              <VenueCard place={selected} saved={savedIds.includes(selected.id)} onToggleSave={() => toggleSaved(selected.id)} floating />
            ) : (
              <View style={styles.hint}>
                <Ionicons name="hand-left-outline" size={16} color={colors.textMuted} />
                <Text style={styles.hintText}>핀을 누르면 구장 정보를 볼 수 있어요</Text>
              </View>
            )}
          </View>
        </View>
      ) : (
        <FlatList
          data={shown}
          keyExtractor={(p) => p.id}
          contentContainerStyle={styles.list}
          renderItem={({ item }) => (
            <VenueCard place={item} saved={savedIds.includes(item.id)} onToggleSave={() => toggleSaved(item.id)} onPress={() => openOnMap(item.id)} />
          )}
        />
      )}
    </ScreenGradient>
  );
}

// ── 지도(약도) ──
function MapCanvas({ places, me, selectedId, savedIds, onSelect }: { places: Place[]; me: Coords | null; selectedId: string | null; savedIds: string[]; onSelect: (id: string | null) => void }) {
  const [box, setBox] = useState({ w: 0, h: 0 });
  const meOnMap = !!me && places.some((p) => p.distanceKm != null && p.distanceKm <= ME_ON_MAP_KM);
  // 아래 카드(약 150)에 핀이 가리지 않게 아래 여백을 더 둔다
  const project = useMemo(() => {
    const fit = fitToBox([...places, meOnMap ? me : null], box.w, Math.max(0, box.h - 120), 48);
    return fit;
  }, [places, me, meOnMap, box]);
  const { w, h } = box;

  return (
    <View style={styles.map} onLayout={(e) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <Pressable scaleOnPress={false} style={StyleSheet.absoluteFill} onPress={() => onSelect(null)} accessibilityLabel="지도">
        {w > 0 && (
          <Svg width={w} height={h}>
            <Rect width={w} height={h} fill={colors.cardAlt} />
            {/* 공원 */}
            <Rect x={w * 0.08} y={h * 0.1} width={w * 0.26} height={h * 0.16} rx={14} fill={colors.greenTrack} opacity={0.7} />
            <Rect x={w * 0.62} y={h * 0.74} width={w * 0.3} height={h * 0.12} rx={14} fill={colors.greenTrack} opacity={0.7} />
            {/* 강 */}
            <Path d={`M-20 ${h * 0.6} C ${w * 0.3} ${h * 0.5}, ${w * 0.55} ${h * 0.74}, ${w + 20} ${h * 0.58}`} stroke={colors.bgRoot} strokeWidth={38} fill="none" />
            {/* 골목 격자 */}
            {Array.from({ length: 12 }, (_, i) => (
              <Line key={`v${i}`} x1={(w / 11) * i} y1={0} x2={(w / 11) * i + 30} y2={h} stroke={colors.borderSoft} strokeWidth={1} opacity={0.6} />
            ))}
            {Array.from({ length: 16 }, (_, i) => (
              <Line key={`h${i}`} x1={0} y1={(h / 15) * i} x2={w} y2={(h / 15) * i - 24} stroke={colors.borderSoft} strokeWidth={1} opacity={0.6} />
            ))}
            {/* 큰길 */}
            <Path d={`M0 ${h * 0.3} L ${w} ${h * 0.22}`} stroke={colors.divider} strokeWidth={7} />
            <Path d={`M${w * 0.42} 0 L ${w * 0.5} ${h}`} stroke={colors.divider} strokeWidth={7} />
            <Path d={`M0 ${h * 0.86} Q ${w * 0.4} ${h * 0.8} ${w} ${h * 0.95}`} stroke={colors.divider} strokeWidth={5} fill="none" />
            {meOnMap &&
              (() => {
                const p = project(me);
                return p ? (
                  <>
                    <Circle cx={p.x} cy={p.y} r={22} fill={colors.green} opacity={0.12} />
                    <Circle cx={p.x} cy={p.y} r={7} fill={colors.text} stroke={colors.green} strokeWidth={3} />
                  </>
                ) : null;
              })()}
          </Svg>
        )}
      </Pressable>
      {w > 0 &&
        // 선택한 핀을 마지막에 그려 다른 핀 위로
        [...places].sort((a, b) => Number(a.id === selectedId) - Number(b.id === selectedId)).map((p) => {
          const pt = project(p);
          if (!pt) return null;
          const on = p.id === selectedId;
          const d = on ? 46 : 36;
          return (
            <Pressable
              key={p.id}
              onPress={() => onSelect(p.id)}
              style={[styles.pin, { left: pt.x - d / 2, top: pt.y - d }]}
              accessibilityRole="button"
              accessibilityLabel={`${p.name}${on ? ', 선택됨' : ''}`}
            >
              <View style={[styles.pinHead, { width: d, height: d, borderRadius: d / 2 }, on ? styles.pinHeadOn : null]}>
                <Ionicons name="football" size={on ? 22 : 17} color={on ? colors.onGreen : colors.green} />
              </View>
              <View style={[styles.pinTail, on && styles.pinTailOn]} />
              {savedIds.includes(p.id) && (
                <View style={styles.pinSaved}>
                  <Ionicons name="bookmark" size={10} color={colors.onGreen} />
                </View>
              )}
            </Pressable>
          );
        })}
      <Text style={styles.mapNote} pointerEvents="none">
        약도 · 실제 지도 아님
      </Text>
    </View>
  );
}

// ── 구장 카드 (지도 위 카드·목록 공용) ──
function VenueCard({ place, saved, onToggleSave, onPress, floating }: { place: Place; saved: boolean; onToggleSave: () => void; onPress?: () => void; floating?: boolean }) {
  const distance = distanceLabel(place.distanceKm);
  const Wrap = onPress ? Pressable : View;
  const meta = [place.hourlyPrice != null ? `시간당 ${place.hourlyPrice.toLocaleString()}원` : null, place.maxPlayers != null ? `최대 ${place.maxPlayers}명` : null]
    .filter(Boolean)
    .join(' · ');
  return (
    // 지도 위 카드는 누를 곳이 저장 버튼뿐이라 View — 비활성 버튼 안에 버튼을 넣으면 웹에서 저장 버튼까지 막힌다
    <Wrap {...(onPress ? { onPress, accessibilityRole: 'button' as const } : {})} style={[styles.card, floating && styles.cardFloating]}>
      {place.photoUrl ? <Image source={{ uri: place.photoUrl }} style={styles.photo} /> : <PitchArt />}
      <View style={styles.cardBody}>
        <View style={styles.cardTop}>
          <Text style={styles.name} numberOfLines={1}>
            {place.name}
          </Text>
          <Pressable onPress={onToggleSave} style={styles.save} accessibilityRole="button" accessibilityLabel={saved ? '저장 취소' : '저장'} aria-pressed={saved} hitSlop={6}>
            <Ionicons name={saved ? 'bookmark' : 'bookmark-outline'} size={22} color={saved ? colors.green : colors.textMuted} />
          </Pressable>
        </View>
        {!!place.address && (
          <Text style={styles.address} numberOfLines={1}>
            {place.address}
          </Text>
        )}
        <Text style={styles.meta} numberOfLines={1}>
          {distance != null && <Text style={styles.distance}>{distance}  </Text>}
          {meta}
        </Text>
        <View style={styles.tags}>
          <ToneChip tone={place.isIndoor ? 'green' : 'neutral'} label={place.isIndoor ? '실내' : '야외'} />
          {place.amenities
            .filter((a) => a !== '실내')
            .slice(0, 2)
            .map((a) => (
              <ToneChip key={a} tone="neutral" label={a} />
            ))}
          {place.isSample && <ToneChip tone="neutral" label="샘플" />}
        </View>
      </View>
    </Wrap>
  );
}

/** 사진이 없는 구장의 기본 그림 — 위에서 본 풋살 코트 */
function PitchArt() {
  return (
    <View style={styles.photo}>
      <Svg width="100%" height="100%" viewBox="0 0 88 88">
        <Rect width={88} height={88} fill={colors.greenTrack} />
        <Rect x={8} y={8} width={72} height={72} rx={3} stroke={colors.greenLine} strokeWidth={1.5} fill="none" />
        <Line x1={8} y1={44} x2={80} y2={44} stroke={colors.greenLine} strokeWidth={1.5} />
        <Circle cx={44} cy={44} r={11} stroke={colors.greenLine} strokeWidth={1.5} fill="none" />
        <Rect x={28} y={8} width={32} height={12} stroke={colors.greenLine} strokeWidth={1.5} fill="none" />
        <Rect x={28} y={68} width={32} height={12} stroke={colors.greenLine} strokeWidth={1.5} fill="none" />
        <Circle cx={44} cy={44} r={2.5} fill={colors.green} />
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingTop: 8, paddingBottom: 10 },
  back: { width: size.touch, height: size.touch, alignItems: 'center', justifyContent: 'center', marginLeft: -10 },
  title: { flex: 1, color: colors.text, ...font.screenTitle },
  modes: { width: 132 },
  filters: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, paddingBottom: 10 },
  filterChip: { paddingHorizontal: 16 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginBottom: 10, paddingLeft: 12, paddingRight: 6, minHeight: size.touch, ...glass, borderRadius: radius.tile },
  noticeText: { flex: 1, color: colors.textBody, ...font.meta },
  noticeAction: { minHeight: 36, paddingHorizontal: 12, justifyContent: 'center', borderRadius: radius.control, borderWidth: 1, borderColor: colors.greenLine },
  noticeActionText: { color: colors.green, ...font.label },
  mapWrap: { flex: 1 },
  map: { flex: 1, overflow: 'hidden', borderTopWidth: 1, borderColor: colors.borderSoft },
  mapTop: { position: 'absolute', top: 12, left: 16 },
  countPill: { color: colors.textStrong, ...font.label, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: colors.modal, borderWidth: 1, borderColor: colors.borderModal, overflow: 'hidden' },
  mapNote: { position: 'absolute', right: 10, top: 14, color: colors.textFaint, fontSize: 10, fontWeight: '600' },
  mapBottom: { position: 'absolute', left: 12, right: 12, bottom: 16 },
  hint: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, alignSelf: 'center', paddingHorizontal: 14, minHeight: 40, borderRadius: radius.pill, backgroundColor: colors.modal, borderWidth: 1, borderColor: colors.borderModal },
  hintText: { color: colors.textMuted, ...font.meta },
  pin: { position: 'absolute', alignItems: 'center' },
  pinHead: { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.modal, borderWidth: 2, borderColor: colors.green },
  pinHeadOn: { backgroundColor: colors.greenFill, borderColor: colors.greenNav, ...shadow.floating },
  pinTail: { width: 2, height: 6, backgroundColor: colors.green },
  pinTailOn: { height: 8, width: 3 },
  pinSaved: { position: 'absolute', top: -4, right: -6, width: 18, height: 18, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.green, borderWidth: 2, borderColor: colors.cardAlt },
  list: { paddingHorizontal: 16, paddingTop: 4, paddingBottom: size.tabBarClearance, gap: 10 },
  card: { flexDirection: 'row', gap: 12, padding: 12, ...glass },
  cardFloating: { backgroundColor: colors.modal, ...raised, borderRadius: radius.card, ...shadow.floating },
  photo: { width: 88, height: 88, borderRadius: radius.tile, overflow: 'hidden', backgroundColor: colors.greenTrack },
  cardBody: { flex: 1, minWidth: 0 },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  name: { flex: 1, color: colors.text, ...font.section },
  save: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center', marginRight: -8, marginTop: -6, marginBottom: -6 },
  address: { color: colors.textMuted, ...font.meta, marginTop: 2 },
  meta: { color: colors.textBody, ...font.meta, marginTop: 4 },
  distance: { color: colors.green, fontWeight: '800' },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: 4, marginTop: 8 },
});
