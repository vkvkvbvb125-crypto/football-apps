import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, FlatList, Linking, Modal, StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text, TextInput } from '../../../components/nativeText';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { searchPlaces, type PlaceResult } from '../services/placeService';
import { fetchRegionWeather } from '../services/weatherService';
import { toMatchWeatherBlockData, type MatchWeather } from './MatchWeatherBlock';
import {
  distanceLabel,
  isIndoorPlace,
  resolveLocation,
  sortByDistance,
  validCoords,
  weatherKey,
  type Coords,
  type LocationOutcome,
  type MaybeCoords,
} from '../utils/venueFinder';
import { colors, font } from '../../../theme';

const CATEGORIES = ['풋살장', '축구장', '운동장', '체육관'];
/** 검색어가 없을 때 현재 위치 주변으로 보여 줄 기본 목록 */
const NEARBY_QUERY = '풋살장';

interface PlaceSearchModalProps {
  value: { name: string } | null;
  onSelect: (place: PlaceResult) => void;
  /** 경기 시각(ISO). 주면 그 날 날씨를 지역 단위 공통 칩으로 보여 준다. */
  matchDateIso?: string;
}

export function PlaceSearchModal({ value, onSelect, matchDateIso }: PlaceSearchModalProps) {
  const [modalVisible, setModalVisible] = useState(false);
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [coords, setCoords] = useState<Coords | null>(null);
  const [locating, setLocating] = useState(false);
  // 위치 실패 원인: 권한 거부(denied)와 GPS 일시 실패(unavailable)를 구분해 안내·동작을 다르게 한다
  const [locationIssue, setLocationIssue] = useState<Exclude<LocationOutcome, { kind: 'ok' }> | null>(null);
  // 구장마다 그 구장 지역(weatherKey) 기준 날씨. 키로만 조회하므로 늦게 온 이전 응답이 다른 구장에 붙지 않는다.
  const [weatherByKey, setWeatherByKey] = useState<Record<string, MatchWeather | 'none'>>({});
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const coordsRef = useRef<Coords | null>(null);
  coordsRef.current = coords;
  const locateSeq = useRef(0);

  // 매번 권한을 새로 확인한다(이전 결과 캐시 안 씀). 마지막 호출 결과만 반영.
  const locate = useCallback(async (ask: boolean) => {
    const seq = ++locateSeq.current;
    setLocating(true);
    const out = await resolveLocation(Location, { ask, cached: coordsRef.current });
    if (seq !== locateSeq.current) return;
    setLocating(false);
    if (out.kind === 'ok') {
      setCoords(out.coords);
      setLocationIssue(null);
    } else {
      setCoords(null);
      setLocationIssue(out);
    }
  }, []);

  // 모달을 열 때마다 권한부터 다시 확인해 근처 풋살장을 거리순으로 보여 준다. 닫으면 진행 중 확인 결과는 버린다.
  useEffect(() => {
    if (!modalVisible) return;
    locate(true);
    return () => {
      locateSeq.current++;
      setLocating(false);
      setLocationIssue(null);
    };
  }, [modalVisible, locate]);

  // 거부·위치 서비스 꺼짐 상태에서 설정 앱에 다녀오면(active) 다시 확인해 허용됐으면 자동 복구한다
  const hasIssue = !!locationIssue;
  useEffect(() => {
    if (!modalVisible || !hasIssue) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') locate(false);
    });
    return () => sub.remove();
  }, [modalVisible, hasIssue, locate]);

  const trimmed = query.trim();
  const nearbyMode = !trimmed && !!coords;
  const effectiveQuery = trimmed || (coords ? NEARBY_QUERY : '');

  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!modalVisible || !effectiveQuery) {
      setResults([]);
      setError(null);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    debounceRef.current = setTimeout(() => {
      searchPlaces(effectiveQuery, coords ?? undefined)
        .then((places) => {
          if (cancelled) return;
          setResults(places);
          setError(null);
        })
        .catch(() => {
          if (cancelled) return;
          setError('검색에 실패했어요. 잠시 뒤 다시 시도해 주세요');
          setResults([]);
        })
        .finally(() => {
          if (!cancelled) setLoading(false);
        });
    }, trimmed ? 300 : 0);
    return () => {
      cancelled = true;
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [modalVisible, effectiveQuery, trimmed, coords]);

  const sorted = useMemo(() => sortByDistance(results, coords), [results, coords]);

  // 날씨는 각 구장 좌표의 지역 단위로 조회(같은 지역은 한 번). 내 위치 날씨는 쓰지 않는다.
  useEffect(() => {
    if (!modalVisible || !matchDateIso) return;
    const seen = new Set<string>();
    for (const p of sorted) {
      const c = validCoords(p);
      const key = weatherKey(c, matchDateIso);
      if (!c || !key || seen.has(key)) continue;
      seen.add(key);
      fetchRegionWeather(c, matchDateIso)
        .then((w) => toMatchWeatherBlockData(w) ?? ('none' as const))
        .catch(() => 'none' as const)
        .then((v) => setWeatherByKey((prev) => (prev[key] === v ? prev : { ...prev, [key]: v })));
    }
  }, [modalVisible, matchDateIso, sorted]);

  const weatherOf = (c: MaybeCoords) => {
    const key = matchDateIso ? weatherKey(c, matchDateIso) : null;
    return key ? weatherByKey[key] : undefined;
  };
  // 상단 칩: 첫 결과(위치가 있으면 가장 가까운) 구장의 지역 날씨
  const headPlace = sorted[0];
  const weather = weatherOf(headPlace);
  const regionLabel = headPlace?.address.split(' ').slice(0, 2).join(' ') ?? '';

  const close = () => {
    setQuery('');
    setResults([]);
    setError(null);
    setModalVisible(false);
  };

  const handleSelect = (place: PlaceResult) => {
    onSelect(place);
    close();
  };

  const showWeather = !!matchDateIso && sorted.length > 0;

  return (
    <>
      <Pressable style={styles.field} onPress={() => setModalVisible(true)}>
        <Ionicons name="location-outline" size={16} color={value ? colors.green : colors.placeholder} />
        <Text style={[styles.fieldText, !value && styles.fieldTextPlaceholder]}>{value?.name ?? '장소 검색'}</Text>
      </Pressable>

      <Modal visible={modalVisible} transparent animationType="fade" onRequestClose={close}>
        <Pressable style={styles.overlay} onPress={close}>
          <Pressable style={styles.card} onPress={() => {}}>
            <Text style={styles.title}>경기 장소 검색</Text>

            <View style={styles.searchRow}>
              <Ionicons name="search" size={14} color={colors.placeholder} />
              <TextInput
                style={styles.searchInput}
                placeholder="구장 이름이나 지역으로 검색"
                placeholderTextColor={colors.placeholder}
                value={query}
                onChangeText={setQuery}
              />
            </View>

            <View style={styles.chipRow}>
              {CATEGORIES.map((cat) => (
                <Pressable
                  key={cat}
                  style={[styles.chip, query === cat && styles.chipActive]}
                  onPress={() => setQuery(cat)}
                >
                  <Text style={[styles.chipText, query === cat && styles.chipTextActive]}>{cat}</Text>
                </Pressable>
              ))}
            </View>

            {locationIssue && !locating && (
              <>
                <Text style={styles.hintText}>
                  {locationIssue.kind === 'denied'
                    ? '위치 권한이 꺼져 있어 근처 구장을 보여 드릴 수 없어요. 권한을 허용하거나 구장 이름·지역(예: 마포 풋살장)으로 검색해 주세요'
                    : locationIssue.servicesOff
                      ? '휴대폰 위치 서비스(GPS)가 꺼져 있어요. 켜고 다시 시도하거나 구장 이름·지역으로 검색해 주세요'
                      : '현재 위치를 잠시 가져오지 못했어요. 다시 시도하거나 구장 이름·지역으로 검색해 주세요'}
                </Text>
                <Pressable
                  style={[styles.chip, styles.hintAction]}
                  onPress={() =>
                    locationIssue.kind === 'denied' && !locationIssue.canAskAgain
                      ? Linking.openSettings().catch(() => {})
                      : locate(true)
                  }
                >
                  <Text style={styles.chipText}>
                    {locationIssue.kind === 'unavailable'
                      ? '다시 시도'
                      : locationIssue.canAskAgain
                        ? '위치 권한 허용'
                        : '설정 열기'}
                  </Text>
                </Pressable>
              </>
            )}

            {showWeather && weather && (
              <View style={styles.weatherChip}>
                {weather === 'none' ? (
                  <Text style={styles.weatherMuted}>경기일 날씨 정보가 아직 없어요</Text>
                ) : (
                  <Text style={styles.weatherText}>
                    {weather.emoji} 경기일 {regionLabel} {weather.stateText} · {weather.temp} · 강수 {weather.rain}
                  </Text>
                )}
              </View>
            )}

            {nearbyMode && !loading && !error && sorted.length > 0 && (
              <Text style={styles.sectionLabel}>내 주변 풋살장 · 가까운 순</Text>
            )}

            {(loading || locating) && <ActivityIndicator style={styles.loading} color={colors.green} />}
            {locating && !loading && <Text style={styles.emptyText}>현재 위치를 확인하고 있어요</Text>}
            {!loading && !locating && error && <Text style={styles.emptyText}>{error}</Text>}
            {!loading && !locating && !error && !effectiveQuery && (
              <Text style={styles.emptyText}>카테고리를 선택하거나 검색해보세요</Text>
            )}
            {!loading && !locating && !error && !!effectiveQuery && sorted.length === 0 && (
              <Text style={styles.emptyText}>
                {nearbyMode ? '근처 20km 안에 풋살장이 없어요. 이름이나 지역으로 검색해 보세요' : '검색 결과가 없어요'}
              </Text>
            )}

            <FlatList
              data={loading ? [] : sorted}
              keyExtractor={(p) => p.id}
              style={styles.list}
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => {
                const indoor = isIndoorPlace(item);
                const distance = distanceLabel(item.distanceKm); // 좌표 없는 구장은 거리 숨김
                return (
                  <Pressable style={styles.placeRow} onPress={() => handleSelect(item)}>
                    <View style={styles.placeRowTop}>
                      <Text style={styles.placeName} numberOfLines={2}>
                        {item.name}
                      </Text>
                      {distance != null && <Text style={styles.distance}>{distance}</Text>}
                    </View>
                    <Text style={styles.placeAddress} numberOfLines={2}>
                      {item.address}
                    </Text>
                    <View style={styles.tagRow}>
                      {!!item.category && (
                        <View style={styles.categoryTag}>
                          <Text style={styles.categoryTagText}>{item.category}</Text>
                        </View>
                      )}
                      {showWeather && indoor && (
                        <View style={styles.indoorTag}>
                          <Text style={styles.indoorTagText}>실내 · 날씨 영향 없음</Text>
                        </View>
                      )}
                      {showWeather && !indoor && (() => {
                        const w = weatherOf(item);
                        return w && w !== 'none' ? (
                          <View style={styles.categoryTag}>
                            <Text style={styles.weatherTagText}>
                              {w.emoji} {w.stateText}
                            </Text>
                          </View>
                        ) : null;
                      })()}
                    </View>
                  </Pressable>
                );
              }}
            />
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  field: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.borderModal,
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    backgroundColor: colors.bgScreen,
  },
  fieldText: {
    color: colors.text,
    fontSize: 15,
    fontWeight: '600',
  },
  fieldTextPlaceholder: {
    color: colors.placeholder,
    fontWeight: '400',
  },
  overlay: {
    flex: 1,
    backgroundColor: colors.overlay,
    justifyContent: 'center',
    alignItems: 'center',
  },
  card: {
    width: 320,
    maxHeight: '75%',
    backgroundColor: colors.modal,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.borderModal,
    padding: 20,
  },
  title: {
    color: colors.text,
    ...font.sheetTitle,
    textAlign: 'center',
    marginBottom: 14,
  },
  searchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.borderModal,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: colors.bgScreen,
  },
  searchInput: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    padding: 0,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 12,
  },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    backgroundColor: colors.modalRaised,
    borderWidth: 1,
    borderColor: colors.borderModal,
  },
  chipActive: {
    backgroundColor: colors.green,
    borderColor: colors.green,
  },
  chipText: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  chipTextActive: {
    color: colors.bgScreen,
  },
  hintText: {
    marginTop: 10,
    color: colors.textMuted,
    fontSize: 11,
    textAlign: 'center',
  },
  hintAction: {
    alignSelf: 'center',
    marginTop: 8,
  },
  loading: {
    marginTop: 16,
  },
  list: {
    marginTop: 8,
  },
  placeRow: {
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.modalRaised,
  },
  placeRowTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  placeName: {
    flex: 1,
    color: colors.text,
    fontSize: 14,
    fontWeight: '700',
  },
  distance: {
    color: colors.green,
    fontSize: 12,
    fontWeight: '700',
  },
  tagRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 6,
  },
  indoorTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: colors.blueSoft,
  },
  indoorTagText: {
    color: colors.blue,
    fontSize: 11,
    fontWeight: '700',
  },
  weatherTagText: {
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  weatherChip: {
    marginTop: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
    backgroundColor: colors.bgScreen,
    borderWidth: 1,
    borderColor: colors.borderModal,
  },
  weatherText: {
    color: colors.text,
    fontSize: 12,
    fontWeight: '700',
  },
  weatherMuted: {
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
  },
  sectionLabel: {
    marginTop: 12,
    color: colors.textMuted,
    fontSize: 11,
    fontWeight: '700',
  },
  categoryTag: {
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
  placeAddress: {
    marginTop: 3,
    color: colors.textMuted,
    fontSize: 12,
  },
  emptyText: {
    color: colors.placeholder,
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 20,
  },
});
