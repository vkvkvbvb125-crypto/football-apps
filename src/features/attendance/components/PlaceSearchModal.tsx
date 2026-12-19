import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, Modal, StyleSheet, View } from 'react-native';
import { Pressable } from '../../../components/Pressable';
import { Text, TextInput } from '../../../components/nativeText';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import { searchPlaces, type PlaceResult } from '../services/placeService';
import { fetchRegionWeather } from '../services/weatherService';
import { toMatchWeatherBlockData, type MatchWeather } from './MatchWeatherBlock';
import { formatKm, isIndoorPlace, sortByDistance, type Coords } from '../utils/venueFinder';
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
  const [locationDenied, setLocationDenied] = useState(false);
  const [weather, setWeather] = useState<MatchWeather | null | 'none'>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 모달이 열릴 때 현재 위치를 가져와 근처 풋살장을 거리순으로 보여 준다. 권한 거부·실패 시 검색으로만 찾는다.
  useEffect(() => {
    if (!modalVisible || coords || locationDenied) return;
    let cancelled = false;
    setLocating(true);
    (async () => {
      try {
        const { status } = await Location.requestForegroundPermissionsAsync();
        if (status !== 'granted') throw new Error('denied');
        const position = await Location.getCurrentPositionAsync({});
        if (!cancelled) setCoords({ latitude: position.coords.latitude, longitude: position.coords.longitude });
      } catch {
        if (!cancelled) setLocationDenied(true);
      } finally {
        if (!cancelled) setLocating(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [modalVisible, coords, locationDenied]);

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

  // 날씨는 구장마다가 아니라 지역 단위로 한 번: 내 위치(없으면 첫 결과)의 지역 + 경기 시각
  const weatherAt = coords ?? sorted[0] ?? null;
  const regionLabel = coords ? '내 주변' : sorted[0]?.address.split(' ').slice(0, 2).join(' ') ?? '';
  const weatherLat = weatherAt?.latitude;
  const weatherLon = weatherAt?.longitude;
  useEffect(() => {
    if (!modalVisible || !matchDateIso || weatherLat == null || weatherLon == null) {
      setWeather(null);
      return;
    }
    let cancelled = false;
    setWeather(null);
    fetchRegionWeather({ latitude: weatherLat, longitude: weatherLon }, matchDateIso)
      .then((w) => !cancelled && setWeather(toMatchWeatherBlockData(w) ?? 'none'))
      .catch(() => !cancelled && setWeather('none'));
    return () => {
      cancelled = true;
    };
  }, [modalVisible, matchDateIso, weatherLat, weatherLon]);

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

  const showWeather = !!matchDateIso && !!weatherAt && sorted.length > 0;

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

            {locationDenied && (
              <Text style={styles.hintText}>
                위치 권한이 꺼져 있어 근처 구장을 보여 드릴 수 없어요. 구장 이름이나 지역(예: 마포 풋살장)으로 검색해 주세요
              </Text>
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
                return (
                  <Pressable style={styles.placeRow} onPress={() => handleSelect(item)}>
                    <View style={styles.placeRowTop}>
                      <Text style={styles.placeName} numberOfLines={2}>
                        {item.name}
                      </Text>
                      {item.distanceKm != null && <Text style={styles.distance}>{formatKm(item.distanceKm)}</Text>}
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
                      {showWeather && !indoor && weather && weather !== 'none' && (
                        <View style={styles.categoryTag}>
                          <Text style={styles.weatherTagText}>
                            {weather.emoji} {weather.stateText}
                          </Text>
                        </View>
                      )}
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
