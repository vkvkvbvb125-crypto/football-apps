// 구장 찾기 — Kickday 시안 36(검색·목록)·37(구장 정보). 경기 만들기/수정과 팀 대표 지역이 같이 쓴다.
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
import { Icon } from '../../../kickday/Icon';
import { colors, font, size } from '../../../theme';
import type { FavoriteVenue } from '../../booking/bookingStore';
import { searchPlaces, type PlaceResult } from '../services/placeService';
import { venueMeta, type Venue } from '../services/venueService';
import type { MatchWithVotes } from '../services/attendanceService';
import { distanceLabel, isIndoorPlace, resolveLocation, sortByDistance, type Coords, type LocationOutcome } from '../utils/venueFinder';
import { VenueDetailSheet } from './VenueDetailSheet';

const NONE: never[] = []; // 매번 새 배열이면 목록을 다시 만든다
const NEARBY_QUERY = '풋살장';

/** 고를 수 있는 구장 하나 — 주소·좌표는 모르면 null */
export interface VenuePick {
  name: string;
  category: string | null;
  address: string | null;
  latitude: number | null;
  longitude: number | null;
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
  favorites?: FavoriteVenue[];
  recent?: VenuePick[];
  /** 제휴 구장 (자료가 없으면 빈 목록) */
  partners?: Venue[];
  /** 주면 바닥에 '장소 미정으로 진행' */
  onUndecided?: () => void;
}

export function VenuePicker({ visible, onClose, onSelect, favorites = NONE, recent = NONE, partners = NONE, onUndecided }: PickerProps) {
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<PlaceResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [retry, setRetry] = useState(0);
  const [coords, setCoords] = useState<Coords | null>(null);
  const [locating, setLocating] = useState(false);
  // 권한 거부(denied)와 GPS 일시 실패(unavailable)를 구분해 안내·동작을 다르게 한다
  const [issue, setIssue] = useState<Exclude<LocationOutcome, { kind: 'ok' }> | null>(null);
  const [detail, setDetail] = useState<VenueItem | null>(null);
  const [detailOpen, setDetailOpen] = useState(false);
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
    setDetailOpen(false);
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
        .finally(() => !cancelled && setLoading(false));
    }, trimmed ? 300 : 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [visible, search, trimmed, coords, retry]);

  const items = useMemo(() => {
    const out = new Map<string, VenueItem>();
    const add = (v: VenueItem) => out.has(v.name) || out.set(v.name, v);
    const known = (v: VenuePick) => !trimmed || `${v.name} ${v.address ?? ''}`.includes(trimmed);
    for (const f of favorites) {
      const used = recent.find((r) => r.name === f.name);
      const v = { name: f.name, category: used?.category ?? null, address: used?.address ?? null, latitude: used?.latitude ?? null, longitude: used?.longitude ?? null, favorite: f };
      if (known(v)) add({ ...v, key: f.id, sub: [v.address, f.default_fee != null ? `대관비 ${f.default_fee.toLocaleString()}원` : '팀이 저장한 구장'].filter(Boolean).join(' · ') });
    }
    for (const r of recent) if (known(r)) add({ ...r, key: `recent-${r.name}`, sub: [r.address, '최근 이용'].filter(Boolean).join(' · ') });
    for (const p of partners) if (!trimmed || `${p.name} ${p.address ?? ''}`.includes(trimmed)) add({ name: p.name, category: p.isIndoor ? '실내' : '실외', address: p.address, latitude: p.latitude, longitude: p.longitude, key: p.id, sub: [p.address, '제휴 구장', venueMeta(p)].filter(Boolean).join(' · ') });
    if (!loading) {
      for (const p of sortByDistance(results, coords)) {
        add({ name: p.name, category: p.category || null, address: p.address, latitude: p.latitude, longitude: p.longitude, key: p.id, sub: [p.address, isIndoorPlace(p) && '실내', distanceLabel(p.distanceKm)].filter(Boolean).join(' · ') });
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
  const busy = loading || locating;

  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <SafeAreaView style={styles.root}>
        <StackHeader title="구장 찾기" onBack={onClose} />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}>
          <Field value={query} onChangeText={setQuery} placeholder="구장명 검색" accessibilityLabel="구장명 검색" returnKeyType="search" />
          {home && (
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
            <ListGroup>
              {items.map((v) => (
                <ListRow
                  key={v.key}
                  icon="map-pin"
                  title={v.name}
                  sub={v.sub}
                  onPress={() => {
                    setDetail(v);
                    setDetailOpen(true);
                  }}
                />
              ))}
            </ListGroup>
          )}
          {busy && (
            <View style={styles.state}>
              <ActivityIndicator color={colors.green} />
              <Text style={styles.stateText}>{locating ? '현재 위치를 확인하고 있어요' : '구장을 찾고 있어요'}</Text>
            </View>
          )}
          {!busy && error && <Notice text="검색에 실패했어요. 잠시 뒤 다시 시도해 주세요." action="다시 시도" onPress={() => setRetry((n) => n + 1)} />}
          {!busy && !error && items.length === 0 && (trimmed || coords) && (
            <Text style={styles.empty}>{trimmed ? '검색 결과가 없어요.' : '근처 20km 안에 풋살장이 없어요. 이름이나 지역으로 검색해 보세요.'}</Text>
          )}
          {!locating && !trimmed && issue && (
            <Notice
              text={
                issue.kind === 'denied'
                  ? '위치를 허용하면 내 주변 구장도 보여 드려요.'
                  : issue.servicesOff
                    ? '휴대폰 위치(GPS)가 꺼져 있어 주변 구장을 찾지 못했어요.'
                    : '현재 위치를 가져오지 못했어요.'
              }
              action={issue.kind === 'unavailable' ? '다시 시도' : issue.canAskAgain ? '위치 허용' : '설정 열기'}
              onPress={() => (issue.kind === 'denied' && !issue.canAskAgain ? Linking.openSettings().catch(() => {}) : locate(true))}
            />
          )}
        </ScrollView>
        {onUndecided && (
          <View style={styles.footer}>
            <PrimaryButton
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
      {detail && <VenueDetailSheet venue={detail} visible={detailOpen} onClose={() => setDetailOpen(false)} onSelect={() => pick(detail)} />}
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

/** 칸을 누르면 구장 찾기가 열리는 입력 — 팀 대표 지역에서 쓴다 */
export function PlaceSearchModal({ value, onSelect }: { value: { name: string } | null; onSelect: (v: VenuePick) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={`장소, ${value?.name ?? '검색하기'}`} scaleOnPress={false} style={styles.field}>
        <Text style={[styles.fieldText, !value && { color: colors.placeholder }]}>{value?.name ?? '장소 검색'}</Text>
        <Icon name="search" size={20} color={colors.iconTile} />
      </Pressable>
      <VenuePicker visible={open} onClose={() => setOpen(false)} onSelect={onSelect} />
    </>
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
  footer: { paddingHorizontal: size.inset, paddingTop: 8, paddingBottom: 16 },
  field: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: size.control, paddingHorizontal: 16, borderRadius: 13, borderWidth: 1, borderColor: colors.fieldLine, backgroundColor: colors.fieldBg },
  fieldText: { flex: 1, color: colors.text, ...font.input, lineHeight: 24 },
});
