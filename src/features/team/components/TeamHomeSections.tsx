// src/features/team/components/TeamHomeSections.tsx — 팀 탭 섹션들 (배너 / 총무 카드 / 멤버 / 공지 / 투표)
// 섹션들이 카드·제목 스타일을 같이 쓰므로 한 파일에 둔다.
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Text } from '../../../components/nativeText';
import { FieldBackground } from '../../../components/FieldBackground';
import { colors, radius, touch } from '../../../theme';
import { initialOf } from '../../../lib/format';
import { PlaceSearchModal } from '../../attendance/components/PlaceSearchModal';
import type { PlaceResult } from '../../attendance/services/placeService';
import type { TeamHomeLocation, TeamMemberWithProfile } from '../services/teamService';
import type { AnnouncementRow } from '../../announcements/services/announcementsService';
import { PollCard } from '../../polls/components/PollCard';
import type { PollWithResponses } from '../../polls/services/pollsService';

export function TeamBanner(p: {
  teamName: string;
  isAdmin: boolean;
  memberCount: number;
  createdAt: Date;
  onPickEmblem: () => void;
  onSignOut: () => void;
}) {
  const { teamName, isAdmin, memberCount, createdAt, onPickEmblem, onSignOut } = p;
  const emblemInitials = teamName.replace(/\s/g, '').slice(0, 2).toUpperCase();
  return (
    <View style={styles.banner}>
      <FieldBackground variant="night" />
      <View style={styles.bannerRow}>
        <View>
          <Pressable
            onPress={isAdmin ? onPickEmblem : undefined}
            style={({ pressed }) => [styles.emblem, pressed && isAdmin && styles.pressed]}
          >
            <Text style={styles.emblemInitials}>{emblemInitials}</Text>
            <Text style={styles.emblemHint}>EMBLEM</Text>
          </Pressable>
          {isAdmin && (
            <Pressable onPress={onPickEmblem} style={styles.emblemEdit} hitSlop={touch.iconSlop} accessibilityRole="button" accessibilityLabel="팀 엠블럼 지정">
              <Ionicons name="pencil" size={11} color={colors.bgRoot} />
            </Pressable>
          )}
        </View>

        <View style={styles.bannerBody}>
          <Text style={styles.teamName} numberOfLines={1}>
            {teamName}
          </Text>
          <View style={styles.bannerMetaRow}>
            <View style={styles.roleBadge}>
              <Text style={styles.roleBadgeText}>{isAdmin ? '총무' : '일반 멤버'}</Text>
            </View>
            <Text style={styles.bannerMeta}>
              멤버 {memberCount}명 · {createdAt.getFullYear()}.
              {String(createdAt.getMonth() + 1).padStart(2, '0')} 개설
            </Text>
          </View>
        </View>

        <Pressable onPress={onSignOut} hitSlop={touch.iconSlop} accessibilityRole="button" accessibilityLabel="로그아웃">
          <Ionicons name="log-out-outline" size={20} color="rgba(255,255,255,0.75)" />
        </Pressable>
      </View>
    </View>
  );
}

export function EmblemSettingCard({ onPickEmblem }: { onPickEmblem: () => void }) {
  return (
    <View style={styles.card}>
      <View style={styles.rowCard}>
        <View style={styles.rowIcon}>
          <Ionicons name="shield-outline" size={18} color={colors.green} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.rowTitle}>팀 엠블럼 설정</Text>
          <Text style={styles.rowSub}>앱 로고 대신 우리 팀 엠블럼이 표시돼요</Text>
        </View>
        <Pressable onPress={onPickEmblem} style={({ pressed }) => [styles.smallBtn, pressed && styles.pressed]}>
          <Text style={styles.smallBtnText}>지정</Text>
        </Pressable>
      </View>
    </View>
  );
}

export function InviteCodeCard(p: { inviteCode: string; copied: boolean; onCopy: () => void; onShare: () => void }) {
  const { inviteCode, copied, onCopy, onShare } = p;
  return (
    <View style={styles.card}>
      <View style={styles.inviteRow}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={styles.label}>초대 코드</Text>
          <Text style={styles.inviteCode}>{inviteCode}</Text>
        </View>
        <View style={styles.inviteButtons}>
          <Pressable
            onPress={onCopy}
            style={({ pressed }) => [styles.smallBtn, pressed && styles.pressed]}
          >
            <Text style={styles.smallBtnText}>{copied ? '복사됨' : '복사'}</Text>
          </Pressable>
          <Pressable
            onPress={onShare}
            style={({ pressed }) => [styles.smallBtnGhost, pressed && styles.pressed]}
          >
            <Text style={styles.smallBtnGhostText}>공유</Text>
          </Pressable>
        </View>
      </View>
    </View>
  );
}

export function TeamSettingsLink({ onPress }: { onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={styles.card}>
      <View style={styles.rowCard}>
        <View style={styles.rowIcon}>
          <Ionicons name="settings-outline" size={18} color={colors.green} />
        </View>
        <View style={{ flex: 1, gap: 2 }}>
          <Text style={styles.rowTitle}>팀 설정</Text>
          <Text style={styles.rowSub}>정기모임 · 회비 · 실력 레벨 · 게스트</Text>
        </View>
        <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
      </View>
    </Pressable>
  );
}

export function HomeLocationCard(p: { placeName: string | null; onChange: (location: TeamHomeLocation) => void }) {
  const { placeName, onChange } = p;
  return (
    <View style={[styles.card, { gap: 10 }]}>
      <Text style={styles.label}>팀 대표 지역</Text>
      <PlaceSearchModal
        value={placeName ? { name: placeName } : null}
        onSelect={(place: PlaceResult) =>
          onChange({
            placeName: place.name,
            address: place.address,
            latitude: place.latitude,
            longitude: place.longitude,
          })
        }
      />
      <Text style={styles.hint}>경기 없는 날의 예상 날씨를 이 위치 기준으로 보여줘요</Text>
    </View>
  );
}

export function MemberPreview(p: { members: TeamMemberWithProfile[]; myMembershipId: string; onOpenAll: () => void }) {
  const { members, myMembershipId, onOpenAll } = p;
  return (
    <View style={[styles.card, { gap: 12 }]}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>멤버 {members.length}명</Text>
        <Pressable onPress={onOpenAll} hitSlop={touch.linkSlop}>
          <Text style={styles.sectionLink}>전체보기 ›</Text>
        </Pressable>
      </View>
      <View>
        {members.slice(0, 5).map((m) => {
          const isMe = m.id === myMembershipId;
          const isTeamAdmin = m.role === 'admin';
          return (
            <View key={m.id} style={styles.memberRow}>
              <View style={styles.avatar}>
                <Text style={styles.avatarText}>{initialOf(m.displayName)}</Text>
              </View>
              <View style={{ flex: 1, gap: 1 }}>
                <Text style={styles.memberName} numberOfLines={1}>
                  {m.displayName}
                  {isMe ? ' (나)' : ''}
                </Text>
                <Text style={styles.memberMeta}>{m.skillTag ? `실력 ${m.skillTag}` : '실력 미지정'}</Text>
              </View>
              {isTeamAdmin ? (
                <View style={styles.adminBadge}>
                  <Text style={styles.adminBadgeText}>총무</Text>
                </View>
              ) : (
                <Text style={styles.memberRole}>멤버</Text>
              )}
            </View>
          );
        })}
        {members.length === 0 && <Text style={styles.empty}>아직 멤버가 없어요</Text>}
      </View>
    </View>
  );
}

export function AnnouncementSection(p: {
  announcements: AnnouncementRow[];
  loaded: boolean;
  isAdmin: boolean;
  onCreate: () => void;
  onOpenList: () => void;
  onSelect: (a: AnnouncementRow) => void;
}) {
  const { announcements, loaded, isAdmin, onCreate, onOpenList, onSelect } = p;
  return (
    <View style={[styles.card, { gap: 12 }]}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>공지사항</Text>
        <View style={styles.sectionHeadRight}>
          {isAdmin && (
            <Pressable
              hitSlop={touch.iconSlop}
              accessibilityRole="button"
              accessibilityLabel="공지 작성"
              onPress={onCreate}
            >
              <Ionicons name="add-circle-outline" size={20} color={colors.green} />
            </Pressable>
          )}
          <Pressable onPress={onOpenList} hitSlop={touch.linkSlop}>
            <Text style={styles.sectionLink}>전체보기 ›</Text>
          </Pressable>
        </View>
      </View>

      {!loaded ? (
        <ActivityIndicator color={colors.green} accessibilityLabel="공지 불러오는 중" />
      ) : announcements.length === 0 ? (
        <Text style={styles.empty}>등록된 공지가 없어요</Text>
      ) : (
        <View>
          {announcements.slice(0, 3).map((a) => (
            <Pressable
              key={a.id}
              onPress={() => onSelect(a)}
              style={({ pressed }) => [styles.noticeRow, pressed && styles.pressed]}
            >
              {a.is_pinned && (
                <View style={styles.pinBadge}>
                  <Text style={styles.pinBadgeText}>고정</Text>
                </View>
              )}
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={styles.noticeTitle} numberOfLines={1}>
                  {a.title}
                </Text>
                <Text style={styles.noticeBody} numberOfLines={1}>
                  {a.body}
                </Text>
              </View>
            </Pressable>
          ))}
        </View>
      )}
    </View>
  );
}

export function PollSection(p: {
  polls: PollWithResponses[];
  loaded: boolean;
  membershipId: string;
  isAdmin: boolean;
  onCreate: () => void;
  onVote: (pollId: string, optionIndex: number) => void;
  onDelete: (pollId: string) => void;
}) {
  const { polls, loaded, membershipId, isAdmin, onCreate, onVote, onDelete } = p;
  return (
    <View style={[styles.card, { gap: 12 }]}>
      <View style={styles.sectionHead}>
        <Text style={styles.sectionTitle}>투표</Text>
        {isAdmin && (
          <Pressable onPress={onCreate} hitSlop={touch.iconSlop} accessibilityRole="button" accessibilityLabel="투표 만들기">
            <Ionicons name="add-circle-outline" size={20} color={colors.green} />
          </Pressable>
        )}
      </View>
      {!loaded ? (
        <ActivityIndicator color={colors.green} accessibilityLabel="투표 불러오는 중" />
      ) : polls.length === 0 ? (
        <Text style={styles.empty}>등록된 투표가 없어요</Text>
      ) : (
        polls.map((poll) => (
          <PollCard
            key={poll.id}
            poll={poll}
            selfMemberId={membershipId}
            isAdmin={isAdmin}
            onVote={(optionIndex) => onVote(poll.id, optionIndex)}
            onDelete={() => onDelete(poll.id)}
          />
        ))
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.85 },
  banner: {
    marginHorizontal: 20,
    marginTop: 60,
    borderRadius: radius.hero,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#24352B',
  },
  bannerRow: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 20 },
  emblem: {
    width: 56,
    height: 56,
    borderRadius: 16,
    backgroundColor: 'rgba(7,16,13,0.55)',
    borderWidth: 1.5,
    borderColor: 'rgba(255,255,255,0.28)',
    borderStyle: 'dashed',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emblemInitials: { color: '#FFFFFF', fontSize: 17, fontWeight: '800', letterSpacing: -0.5 },
  emblemHint: { color: 'rgba(255,255,255,0.5)', fontSize: 8, fontWeight: '800' },
  emblemEdit: {
    position: 'absolute',
    right: -5,
    bottom: -5,
    width: 23,
    height: 23,
    borderRadius: 12,
    backgroundColor: colors.green,
    borderWidth: 2,
    borderColor: '#12211A',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bannerBody: { flex: 1, gap: 6 },
  teamName: { color: '#FFFFFF', fontSize: 21, fontWeight: '800', letterSpacing: -0.4 },
  bannerMetaRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  roleBadge: {
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(255,255,255,0.18)',
  },
  roleBadgeText: { color: '#FFFFFF', fontSize: 11, fontWeight: '800' },
  bannerMeta: { color: 'rgba(255,255,255,0.7)', fontSize: 11.5, fontWeight: '600' },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 16,
  },
  rowCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rowIcon: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.greenTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowTitle: { color: colors.text, fontSize: 13.5, fontWeight: '800' },
  rowSub: { color: colors.textMuted, fontSize: 11.5, fontWeight: '500' },
  inviteRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  label: { color: colors.textDim, fontSize: 11, fontWeight: '700' },
  inviteCode: {
    color: colors.text,
    fontSize: 21,
    fontWeight: '800',
    letterSpacing: 3,
    fontVariant: ['tabular-nums'],
  },
  inviteButtons: { flexDirection: 'row', gap: 8 },
  smallBtn: {
    height: 38,
    paddingHorizontal: 15,
    borderRadius: 12,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallBtnText: { color: colors.bgRoot, fontSize: 12.5, fontWeight: '800' },
  smallBtnGhost: {
    height: 38,
    paddingHorizontal: 15,
    borderRadius: 12,
    backgroundColor: 'rgba(255,255,255,0.05)',
    borderWidth: 1,
    borderColor: '#26332D',
    alignItems: 'center',
    justifyContent: 'center',
  },
  smallBtnGhostText: { color: colors.textStrong, fontSize: 12.5, fontWeight: '800' },
  hint: { color: colors.textFaint, fontSize: 11, fontWeight: '600' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionHeadRight: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  sectionTitle: { color: colors.text, fontSize: 14.5, fontWeight: '800' },
  sectionLink: { color: colors.textMuted, fontSize: 12, fontWeight: '600' },
  empty: { color: colors.textFaint, fontSize: 12, fontWeight: '600' },
  memberRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.borderSoft,
  },
  avatar: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: '#8FA69C', fontSize: 11, fontWeight: '800' },
  memberName: { color: colors.textStrong, fontSize: 13, fontWeight: '700' },
  memberMeta: { color: colors.textDim, fontSize: 11, fontWeight: '600' },
  memberRole: { color: colors.textFaint, fontSize: 10.5, fontWeight: '800' },
  adminBadge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: '#6B5426',
  },
  adminBadgeText: { color: colors.gold, fontSize: 10.5, fontWeight: '800' },
  noticeRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 9,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.borderSoft,
  },
  pinBadge: {
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 5,
    backgroundColor: 'rgba(74,222,128,0.14)',
    marginTop: 1,
  },
  pinBadgeText: { color: colors.green, fontSize: 9.5, fontWeight: '800' },
  noticeTitle: { color: colors.textStrong, fontSize: 13, fontWeight: '700' },
  noticeBody: { color: colors.textDim, fontSize: 11.5, fontWeight: '500' },
});
