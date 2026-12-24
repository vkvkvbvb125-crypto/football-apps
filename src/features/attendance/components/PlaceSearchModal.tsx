// 구장 찾기 — Kickday 시안 36(검색·목록)·37(구장 정보). 경기 만들기/수정과 구장 예약 기록이 같이 쓴다.
// '지도'를 누르면 같은 목록을 카카오 지도와 함께 본다 — 검색어·고른 구장은 두 보기가 같이 쓴다.
// 목록: 검색어가 없으면 팀이 저장한 구장 → 최근 이용 → 내 주변(위치 허용 시 가까운 순), 있으면 이름 일치 + 카카오 장소 검색.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, AppState, KeyboardAvoidingView, Linking, ScrollView, StyleSheet, View } from 'react-native';
import * as Location from 'expo-location';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Field } from '../../../components/Field';
import { ForestSurface } from '../../../components/ForestSurface';
import { ListGroup, ListRow, SectionTitle } from '../../../components/ListGroup';
import { Modal } from '../../../components/Modal';
import { Pressable } from '../../../components/Pressable';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { StackHeader } from '../../../components/StackHeader';
import { Text } from '../../../components/nativeText';
import { colors, font, size } from '../../../theme';
import type { FavoriteVenue } from '../../booking/bookingStore';
import { searchPlaces, type PlaceResult } from '../services/placeService';
import { venueMeta, type Venue } from '../services/venueService';
import type { MatchWithVotes } from '../services/attendanceService';
import { distanceKm, distanceLabel, isIndoorPlace, resolveLocation, sortByDistance, validCoords, type Coords, type LocationOutcome } from '../utils/venueFinder';
import type { MapPin } from '../utils/kakaoMapPage';
import { VenueDetailSheet } from './VenueDetailSheet';
import { VenueMap } from './VenueMap';

const NONE: never[] = []; // 매번 새 배열이면 목록을 다시 만든다
const NEARBY_QUERY = '풋살장';

/** 고를 수 있는 구장 하나 — 주소·좌표는 모르면 null */
export interface VenuePick {
  name: string;
  category: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
  /** 카카오 장소 번호 — 검색 결과에서 고른 구장만 안다 */
  placeId?: string;
  /** 팀이 저장한 구장이면 그 기록 (대관비·예약 링크) */
  favorite?: FavoriteVenue;
}
interface VenueItem extends VenuePick {
  key: string;
  sub: string;
}

/** 지난 경기에서 쓴 구장 — 최근 것부터, 같은 이름은 한 번 */
export function recentVenues(matches: MatchWithVotes[]): VenuePick[] {
  const seen = new Map<string, VenuePick>();
  for (const m of [...matches].sort((a, b) => Date.parse(b.match_date) - Date.parse(a.match_date))) {
    if (m.location && !seen.has(m.location)) seen.set(m.location, { name: m.location, category: m.place_category, address: m.address, latitude: m.latitude, longitude: m.longitude });
  }
  return [...seen.values()];
}

interface PickerProps {
  visible: boolean;
  onClose: () => void;
  onSelect: (v: VenuePick) => void;
  /** 구장 정보에서 예약 페이지를 열었다 — 그 구장을 고른 것으로 보고 onSelect 뒤에 부른다 */
  onBooked?: (v: VenuePick) => void;
  favorites?: FavoriteVenue[];
  recent?: VenuePick[];
  /** 제휴 구장 (자료가 없으면 빈 목록) */
  partners?: Venue[];
  /** 주면 바닥에 '장소 미정으로 진행' */
  onUndecided?: () => void;
}

export function VenuePicker({ visible, onClose, onSelect, onBooked, favorites = NONE, recent = NONE, partners = NONE, onUndecided }: PickerProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [answered, setAnswered] = useState(''); // 지금 results 가 어느 검색의 답인지 — 검색어가 바뀐 바로 그 순간부터 기다리는 중으로 본다
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [coords, setCoords] = useState<Coords | null>(null);
  const [locating, setLocating] = useState(false);
  // 권한 거부(denied)와 GPS 일시 실패(unavailable)를 구분해 안내·동작을 다르게 한다
  const [issue, setIssue] = useState<Exclude<LocationOutcome, { kind: 'ok' }> | null>(null);
  const [detail, setDetail] = useState<VenueItem | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
  const [map, setMap] = useState(false);
  const [mapOpened, setMapOpened] = useState(false); // 한 번 연 지도는 목록으로 돌아가도 닫을 때까지 둔다
  const scroll = useRef<ScrollView>(null);
  const listTop = useRef(0);
  const rowTop = useRef<Record<string, number>>({});
  const coordsRef = useRef<Coords | null>(null);
  coordsRef.current = coords;
  const seq = useRef(0);

  // 매번 권한을 새로 확인한다(이전 결과 캐시 안 씀). 마지막 호출 결과만 반영.
  const locate = useCallback(async (ask: boolean) => {
    const mine = ++seq.current;
    setLocating(true);
    const out = await resolveLocation(Location, { ask, cached: coordsRef.current });
    if (mine !== seq.current) return;
    setLocating(false);
    setCoords(out.kind === 'ok' ? out.coords : null);
    setIssue(out.kind === 'ok' ? null : out);
  }, []);

  useEffect(() => {
    if (!visible) return;
    setQuery('');
    setDetail(null);
    setDetailOpen(false);
    setMap(false);
    setMapOpened(false);
    locate(true);
    return () => {
      seq.current++;
      setLocating(false);
      setIssue(null);
    };
  }, [visible, locate]);

  // 설정 앱에서 허용하고 돌아오면 자동으로 다시 확인한다
  const hasIssue = !!issue;
  useEffect(() => {
    if (!visible || !hasIssue) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') locate(false);
    });
    return () => sub.remove();
  }, [visible, hasIssue, locate]);

  const trimmed = query.trim();
  const search = trimmed || (coords ? NEARBY_QUERY : '');
  useEffect(() => {
    setError(false);
    if (!visible || !search) {
      setResults([]);
      setAnswered(search);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const timer = setTimeout(() => {
      searchPlaces(search, coords ?? undefined)
        .then((places) => !cancelled && setResults(places))
        .catch(() => {
          if (cancelled) return;
          setError(true);
          setResults([]);
        })
        .finally(() => {
          if (cancelled) return;
          setAnswered(search);
          setLoading(false);
        });
    }, trimmed ? 300 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [visible, search, trimmed, coords, retry]);

  const items = useMemo(() => {
    const out = new Map<string, VenueItem>();
    const add = (v: VenueItem) => out.has(v.name) || out.set(v.name, v);
    const far = (v: VenuePick) => distanceLabel(distanceKm(coords, v));
    const known = (v: VenuePick) => !trimmed || `${v.name} ${v.address ?? ''}`.includes(trimmed);
    for (const f of favorites) {
      const used = recent.find((r) => r.name === f.name);
      const v = { name: f.name, category: used?.category ?? null, address: used?.address ?? null, latitude: used?.latitude ?? null, longitude: used?.longitude ?? null, favorite: f };
      if (known(v)) add({ ...v, key: f.id, sub: [v.address, f.default_fee != null ? `대관비 ${f.default_fee.toLocaleString()}원` : '팀이 저장한 구장', far(v)].filter(Boolean).join(' · ') });
    }
    for (const r of recent) if (known(r)) add({ ...r, key: `recent-${r.name}`, sub: [r.address, '최근 이용', far(r)].filter(Boolean).join(' · ') });
    for (const p of partners) if (!trimmed || `${p.name} ${p.address ?? ''}`.includes(trimmed)) add({ name: p.name, category: p.isIndoor ? '실내' : '실외', address: p.address, latitude: p.latitude, longitude: p.longitude, key: p.id, sub: [p.address, '제휴 구장', venueMeta(p), distanceLabel(distanceKm(coords, p))].filter(Boolean).join(' · ') });
    if (!loading) {
      const names = new Set(out.keys());
      for (const p of sortByDistance(results, coords)) {
        // 이름만 같은 다른 구장이 있어 검색 결과끼리는 카카오 장소 번호로 가른다
        if (!names.has(p.name)) out.set(p.id, { placeId: p.id, name: p.name, category: p.category || null, address: p.address, latitude: p.latitude, longitude: p.longitude, key: p.id, sub: [p.address, isIndoorPlace(p) && '실내', distanceLabel(p.distanceKm)].filter(Boolean).join(' · ') });
      }
    }
    return [...out.values()];
  }, [favorites, recent, partners, results, coords, trimmed, loading]);

  // 자주 가는 구장: 저장한 구장이 먼저, 없으면 최근 구장
  const home = trimmed ? undefined : items.find((v) => v.favorite) ?? (recent.length > 0 ? items[0] : undefined);
  const pick = (v: VenuePick) => {
    onSelect(v);
    onClose();
  };
  const busy = loading || locating || search !== answered;

  const pins = useMemo(() => items.flatMap((v): MapPin[] => { const c = validCoords(v); return c ? [{ id: v.key, name: v.name, ...c }] : []; }), [items]);
  const selected = items.find((v) => v.key === detail?.key) ?? null;
  const back = () => (map ? setMap(false) : onClose());
  const reveal = (key?: string) => {
    const y = key && rowTop.current[key];
    if (typeof y === 'number') scroll.current?.scrollTo({ y: listTop.current + y - 8, animated: false });
  };
  const choosePin = (id: string | null) => {
    setDetail(items.find((v) => v.key === id) ?? null);
    if (id) reveal(id);
  };
  const fixLocation = () => (issue?.kind === 'denied' && !issue.canAskAgain ? Linking.openSettings().catch(() => {}) : locate(true));

  const searchField = <Field value={query} onChangeText={setQuery} placeholder="구장명 검색" accessibilityLabel="구장명 검색" returnKeyType="search" />;
  const locationNotice = !locating && !trimmed && issue && (
    <Notice
      text={
        issue.kind === 'denied'
          ? '위치를 허용하면 내 주변 구장도 보여 드려요.'
          : issue.servicesOff
            ? '휴대폰 위치(GPS)가 꺼져 있어 주변 구장을 찾지 못했어요.'
            : '현재 위치를 가져오지 못했어요.'
      }
      action={issue.kind === 'unavailable' ? '다시 시도' : issue.canAskAgain ? '위치 허용' : '설정 열기'}
      onPress={fixLocation}
    />
  );

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={back}>
      <SafeAreaView style={styles.root}>
        <StackHeader
          title="구장 찾기"
          onBack={back}
          right={!map && <PrimaryButton compact quiet icon="map" label="지도" accessibilityLabel="지도로 보기" onPress={() => { setMap(true); setMapOpened(true); }} />}
        />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        {map && <View style={styles.search}>{searchField}</View>}
        {mapOpened && <VenueMap pins={pins} me={coords} selected={selected?.key ?? null} hidden={!map} busy={busy} onSelect={choosePin} onLocate={fixLocation} />}
        <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>
          {!map && searchField}
          {map && locationNotice}
          {!map && home && (
            <>
              <SectionTitle title="자주 가는 구장" />
              <ForestSurface>
                <Text style={styles.eyebrow}>HOME GROUND</Text>
                <Text style={styles.homeName}>{home.name}</Text>
                <Text style={styles.homeSub}>{home.sub}</Text>
                <PrimaryButton compact label="이 구장 선택" onPress={() => pick(home)} style={styles.homePick} />
              </ForestSurface>
            </>
          )}
          <SectionTitle title={trimmed ? '검색 결과' : '구장 목록'} />
          {items.length > 0 && (
            <View onLayout={(e) => { listTop.current = e.nativeEvent.layout.y; if (map) reveal(selected?.key); }}>
            <ListGroup>
              {items.map((v) => (
                <View key={v.key} onLayout={(e) => { rowTop.current[v.key] = e.nativeEvent.layout.y; }}>
                  <ListRow
                    icon="map-pin"
                    title={v.name}
                    sub={map && !validCoords(v) ? [v.sub, '지도에 표시할 위치 없음'].filter(Boolean).join(' · ') : v.sub}
                    selected={map ? v.key === selected?.key : undefined}
                    onPress={() => {
                      setDetail(v);
                      if (!map) setDetailOpen(true);
                    }}
                  />
                </View>
              ))}
            </ListGroup>
            </View>
          )}
          {busy && (
            <View style={styles.state}>
              <ActivityIndicator color={colors.green} />
              <Text style={styles.stateText}>{locating ? '현재 위치를 확인하고 있어요' : '구장을 찾고 있어요'}</Text>
            </View>
          )}
          {!busy && error && <Notice text="검색에 실패했어요. 잠시 뒤 다시 시도해 주세요." action="다시 시도" onPress={() => setRetry((n) => n + 1)} />}
          {!busy && !error && items.length === 0 && (
            <Text style={styles.empty}>{trimmed ? '검색 결과가 없어요.' : coords ? '근처 20km 안에 풋살장이 없어요. 이름이나 지역으로 검색해 보세요.' : '구장 이름이나 지역으로 검색해 보세요.'}</Text>
          )}
          {!map && locationNotice}
        </ScrollView>
        {map && selected && (
          <View style={[styles.footer, styles.choice]}>
            <PrimaryButton quiet label="구장 정보" onPress={() => setDetailOpen(true)} style={styles.half} />
            <PrimaryButton label="이 구장 선택" accessibilityLabel={`${selected.name} 선택`} onPress={() => pick(selected)} style={styles.half} />
          </View>
        )}
        {map && !selected && !onUndecided && <View style={styles.footer}><Text style={styles.hint}>핀이나 목록에서 구장을 골라 주세요</Text></View>}
        {onUndecided && !(map && selected) && (
          <View style={styles.footer}>
            <PrimaryButton
              quiet // 주 버튼은 구장을 고르는 쪽이다
              label="장소 미정으로 진행"
              onPress={() => {
                onUndecided();
                onClose();
              }}
            />
          </View>
        )}
        </KeyboardAvoidingView>
      </SafeAreaView>
      {detail && <VenueDetailSheet venue={detail} visible={detailOpen} onClose={() => setDetailOpen(false)} onSelect={() => pick(detail)} onBooked={() => { pick(detail); onBooked?.(detail); }} />}
    </Modal>
  );
}

function Notice({ text, action, onPress }: { text: string; action: string; onPress: () => void }) {
  return (
    <View style={styles.notice}>
      <Text style={styles.noticeText}>{text}</Text>
      <Pressable onPress={onPress} accessibilityRole="button" style={styles.noticeButton}><Text style={styles.noticeAction}>{action}</Text></Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
  content: { paddingHorizontal: size.inset, paddingBottom: 24 },
  eyebrow: { color: colors.iconTile, fontSize: 11, lineHeight: 16, fontWeight: '800', letterSpacing: 1.2 },
  homeName: { marginTop: 16, color: colors.text, fontSize: 18, lineHeight: 24, fontWeight: '700', letterSpacing: -0.7 },
  homeSub: { marginTop: 8, color: colors.textBody, ...font.sub, lineHeight: 16 },
  homePick: { alignSelf: 'flex-start', marginTop: 16 },
  state: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingVertical: 24 },
  stateText: { color: colors.textMuted, ...font.sub, lineHeight: 24 },
  empty: { color: colors.textMuted, ...font.body, lineHeight: 24, textAlign: 'center', paddingVertical: 24 },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 8, minHeight: 48 },
  noticeText: { flex: 1, color: colors.textMuted, ...font.sub, lineHeight: 24 },
  noticeButton: { alignItems: 'flex-end', justifyContent: 'center' },
  noticeAction: { color: colors.green, ...font.sub, lineHeight: 24, fontWeight: '700' },
  search: { paddingHorizontal: size.inset, paddingBottom: 8 },
  choice: { flexDirection: 'row', gap: 8 },
  half: { flex: 1 },
  hint: { color: colors.textMuted, ...font.sub, lineHeight: 48, textAlign: 'center' },
  footer: { paddingHorizontal: size.inset, paddingTop: 8, paddingBottom: 16 },
});
