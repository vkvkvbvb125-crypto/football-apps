// src/features/team/components/TeamHomeTab.tsx
// 팀 홈 탭 — 멤버 미리보기, 내 기록, 팀 설정 진입, 팀 나가기.
//
// TeamHomeScreen에서 갈라져 나왔다. 옮기기만 했고 내용은 손대지 않았다.
// tab === 'home' 조건은 부모가 이미 보장하므로 이 안에서는 상수가 됐다.
//
// 가로 로스터(rosterRow)는 STEP 3의 제거 후보다 — 스탯 바의 「멤버 N명」과 역할이
// 겹치는지 판단이 남아 있어서, 지금은 옮기기만 하고 다듬지 않았다.
import { Ionicons } from '@expo/vector-icons';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { SoftTint } from '../../../components/BentoCard';
import { Text, TextInput } from '../../../components/nativeText';
import { font, radius, shadow, type Palette } from '../../../theme';
import { useThemeName, useThemed } from '../../../lib/useThemed';
import { POSITION_INFO, positionLabel, toPosition } from '../positions';
import { avatarTint } from '../avatarTint';
/* 「14일 전」 — 게시판 카드와 목록이 같은 함수를 쓴다. 한쪽만 「어제」면 같은 글이
   화면마다 다르게 보인다(relativeTime.ts 머리말) */
import { relativeTime } from '../../../lib/relativeTime';
import type { RecentPost } from '../../board/services/boardService';
import { initialOf } from '../initials';
import {
  type AttendanceRate,
  formatRate,
  memberAttendanceRate,
  type MemberRateMatch,
} from '../../attendance/utils/attendanceRate';
import type { TeamMembership, TeamMemberWithProfile } from '../services/teamService';

/**
 * 팀 화면 하단의 진입 타일 넷.
 *
 * 한 번 걷어냈다가 되살렸다. 걷어낸 근거는 「넷 다 다른 화면으로 보내기라 팀 화면에서
 * 끝나는 일이 없다」였는데, 두 가지가 그 판단을 뒤집었다.
 *
 *   하나. 팀 화면은 팀에 관한 화면들의 허브다. 나가는 것이 결함이 아니라 그 역할이다.
 *   둘.  그 근거가 사실과 반쯤 달랐다. 공지사항은 나가지 않는다 —
 *        같은 화면의 내부 탭(setTab)이라 여기서 끝난다.
 *
 * 색은 초록 하나다. 아래는 타일이 있던 시절 TeamHomeScreen에 적혀 있던 판단을 그대로
 * 옮겨 온 것이다. 타일은 지워졌는데 판단만 그 파일에 남아 있었다 —
 * 판단과 그 판단이 적용되는 코드가 다른 파일에 있으면 다음 사람이 못 본다.
 *
 *   칸마다 색을 달리 쓰던 것을 초록 하나로 모았다.
 *
 *   예전 의도는 「색으로 입구를 기억하게 한다」였는데, 실제로는 gold·blue·회색이 앱의 다른
 *   의미와 부딪혔다 — gold는 확인 대기 배지, blue는 정보성 표시, 회색은 비활성이다.
 *   팀 홈 네 칸만 그 규칙 밖에서 놀아서, 이 화면에서 색이 무엇을 뜻하는지 알 수 없었다.
 *
 *   구분은 색이 아니라 아이콘 모양과 그 아래 글자가 맡는다 — 확성기·말풍선·톱니바퀴·사람은
 *   이미 서로 안 닮았고, 라벨까지 붙어 있다. 색까지 동원할 일이 아니었다.
 *
 * 「경기운영」은 붙여 쓴다. 그 화면이 스스로를 그렇게 부르고(AssignmentScreen의 TabHeader),
 * 하단 탭에는 라벨이 없어서 이 타일이 그 이름을 처음 보여주는 자리다.
 *
 * 역할 조건을 걸지 않는다. 넷 다 팀원이 들어갈 수 있는 화면이고, isAdmin은 그 안의
 * 쓰기 동작에만 걸려 있다. 여기서 가리면 팀원이 볼 수 있는 화면을 못 보게 된다 —
 * 팀 설정 진입을 총무 전용으로 감쌌다가 팀원이 팀을 나갈 수 없게 됐던 것과 같은 실수다.
 */

/*
  하단 4버튼이 가는 곳 — 레퍼런스에 맞춰 항목을 갈았다.

  전: 일정 · 경기운영 · 정산 · 공지사항
  후: 게시판 · 공지사항 · 멤버 관리 · 팀 설정

  앞의 셋(일정 · 경기운영 · 정산)이 빠진 이유는 **하단 탭에 이미 그 셋이 있다**는
  것이다. 팀 화면 안에 하단 탭과 같은 문을 또 두면, 누르는 사람은 두 길이 다른 곳으로
  가는 줄 안다. 남는 넷은 전부 팀 안쪽 화면이라 하단 탭에 자리가 없다.

  ⚠ 「팀 설정」은 히어로의 알약과 도착지가 같다. 레퍼런스가 둘 다 두었으니 둘 다 둔다 —
    위는 히어로를 보다가 바로 여는 길이고 여기는 네 기능을 훑다가 여는 길이라
    오는 맥락이 다르다.
  ⚠ 「공지사항」은 notices 탭의 유일한 문이다. 그 탭은 STEP 1에서 갈라 두고 진입로가
    없었다 — 「공지는 홈이 맡는다」로 적어 뒀던 자리인데, 홈이 맡는 것은 **최근 공지
    미리보기**이고 목록·작성·읽음은 이 탭이 맡는다. 그래서 문이 필요하다.
*/
export type TileKey = 'board' | 'notices' | 'members' | 'settings';

const TILES: { key: TileKey; icon: keyof typeof Ionicons.glyphMap; label: string }[] = [
  { key: 'board', icon: 'chatbubbles-outline', label: '게시판' },
  { key: 'notices', icon: 'megaphone-outline', label: '공지사항' },
  { key: 'members', icon: 'people-outline', label: '멤버 관리' },
  { key: 'settings', icon: 'settings-outline', label: '팀 설정' },
];

interface Props {
  activeTeam: TeamMembership;
  /** 「Since YYYY.MM」에 쓴다 — 부모가 만든 Date를 그대로 받는다 */
  createdAt: Date;
  /** 팀명 두 글자. 사람 이름 규칙(initialOf)과 다르다 — 팀명은 성을 뗄 것이 없다 */
  emblemInitials: string;
  logoUploading: boolean;
  sloganEditing: boolean;
  sloganText: string;
  /** 4자리씩 끊은 초대 코드. 복사·QR은 원문을 쓴다 */
  inviteCodeDisplay: string;
  /** invite-redirect 함수 URL — 카드의 QR에 담긴다. 시트가 쓰는 것과 같은 값이다 */
  copied: boolean;
  onPickEmblem: () => void;
  onClearEmblem: () => void;
  onEditSlogan: (v: boolean) => void;
  onChangeSloganText: (v: string) => void;
  onSaveSlogan: () => void;
  onCopyInviteCode: () => void;
  onOpenInvite: () => void;
  members: TeamMemberWithProfile[];
  /** 미리보기용으로 부모가 추린 목록 */
  visibleMembers: TeamMemberWithProfile[];
  me: TeamMemberWithProfile | null;
  /** 내 team_members.id — 「(나)」 표시에 쓴다 (멤버 탭과 같은 표현) */
  selfMemberId: string;
  isAdmin: boolean;
  /** 팀 프로필에서 채워진 항목. 비어 있으면 총무에게 채우라고 권한다 */
  profileBits: (string | null)[];
  memberRateMatches: MemberRateMatch[];
  onOpenMemberList: () => void;
  onGoMembers: () => void;
  onOpenTeamSettings: () => void;
  /**
   * 타일이 갈 곳. 어디로 가는지는 부모가 정한다 — 셋은 하단 탭으로 나가고 공지사항만
   * 이 화면 안에 머물러서, 그 분기를 한 곳에 둔다. 타일마다 onPress를 따로 두면
   * 넷이 같은 모양인데 하나만 다르게 동작하는 것이 어디서 갈리는지 안 보인다.
   */
  /** 이번 달 팀 지표 — 「경기 N회」와 그 참여율 */
  thisMonthRate: AttendanceRate;
  /** 지난 달 — 보조줄의 비교값. 값이 하나뿐이면 많은지 적은지 알 수 없다 */
  lastMonthRate: AttendanceRate;
  /** 이번 달 내가 참석한 횟수 */
  myMonthCount: number;
  onGoSchedule: () => void;
  /** 다음 경기 — 없으면 null. 카드는 그래도 그린다 */
  nextMatch: { location: string | null } | null;
  /** 구장 이름을 눌러 지도를 연다. **좌표가 없으면 부모가 안 넘긴다** */
  onOpenPlace?: () => void;
  /** 「8월 30일 (토) 20:00」 */
  nextMatchWhenLabel: string;
  nextAttend: number;
  nextPending: number;
  nextAbsent: number;
  onOpenRoster: () => void;
  /** 최근 글 셋 — 카드가 그리는 요약 */
  recentPosts: RecentPost[];
  onGoTile: (key: TileKey) => void;
  /** 안 읽은 공지가 있는가 — 「공지사항」 타일의 붉은 점 */
  hasUnreadNotice: boolean;
}

export function TeamHomeTab({
  activeTeam,
  createdAt,
  emblemInitials,
  logoUploading,
  sloganEditing,
  sloganText,
  inviteCodeDisplay,
  copied,
  onPickEmblem,
  onClearEmblem,
  onEditSlogan,
  onChangeSloganText,
  onSaveSlogan,
  onCopyInviteCode,
  onOpenInvite,
  members,
  visibleMembers,
  me,
  selfMemberId,
  isAdmin,
  profileBits,
  memberRateMatches,
  onOpenMemberList,
  onGoMembers,
  onOpenTeamSettings,
  thisMonthRate,
  lastMonthRate,
  myMonthCount,
  onGoSchedule,
  nextMatch,
  onOpenPlace,
  nextMatchWhenLabel,
  nextAttend,
  nextPending,
  nextAbsent,
  onOpenRoster,
  recentPosts,
  onGoTile,
  hasUnreadNotice,
}: Props) {
  const themeName = useThemeName();
  const { colors, styles } = useThemed(makeStyles);
  /* 기준 안내는 ⓘ를 눌러 편다 — 레퍼런스가 값 옆에 아이콘만 두기 때문이다 */

  /* 나를 맨 앞에 — 명단에서 자기를 먼저 찾는다. 나머지는 원래 순서 그대로 */
  const orderedMembers = [
    ...visibleMembers.filter((m) => m.id === selfMemberId),
    ...visibleMembers.filter((m) => m.id !== selfMemberId),
  ];

  return (
    <>
        {/* ── 배너: 엠블럼 + 팀명 + 초대 코드 ── 팀 홈에서만 */}
        {(
        <View style={styles.banner}>
          {/*
            배경.

            팀 로고가 있으면 그걸 깔고 검정 60%를 덮는다 — 별도 배경 이미지 컬럼이 없어서
            이미 있는 값을 쓴다. 로고는 정사각 엠블럼이라 cover로 채우면 가장자리가 잘리는데,
            어차피 60%에 덮여 색감만 남는 자리라 구도가 문제되지 않는다.

            로고가 없으면(대부분의 팀이 그렇다) 짙은 그린 그라데이션이다. 대각선으로 흐르게
            둬서 카드가 평평한 색 한 장으로 보이지 않게 한다.

            오버레이가 없으면 로고 색에 따라 글자가 읽히지 않는다. 평평한 검정 60%로 시작했는데
            채도 높은 로고(카카오 노랑으로 시험)에서 아래쪽 지역·정기모임 줄이 그대로 묻혔다 —
            위아래로 글자 밝기가 다른데 덮개가 균일해서다. 위 45% → 아래 85%로 흐르게 바꿨다.
            팀명은 위쪽이라 이미지가 남고, 작고 흐린 글자가 오는 아래는 거의 검정이 된다.
            그라데이션 폴백에는 덮개가 없다 — 이미 어둡다.
          */}
          {activeTeam.team.logo_url ? (
            <View style={StyleSheet.absoluteFill}>
              <Image source={{ uri: activeTeam.team.logo_url }} style={styles.bannerBg} blurRadius={12} />
              <LinearGradient
                colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0.85)']}
                style={styles.bannerScrim}
                pointerEvents="none"
              />
            </View>
          ) : (
            <View style={[StyleSheet.absoluteFill, styles.court]} pointerEvents="none">
              {/*
                ── 코트. 질감이 아니라 **선**이다 ──────────────────────────

                한때 여기는 그라데이션 두 겹이었다: 밑색(greenDeep → cardRaised)에
                우상단에서 뻗는 초록 빛줄기(알파 0.40)를 얹었다. 그 알파는 재서 정한
                값이었고 기록도 남겼는데, **세다**는 판단이 났다(2026-10-02).

                ⚠ **「잔디 질감」으로 가지 않는다.** 스펙 §02가 「모든 배경에 Green 금지」고,
                  포메이션 코트에서 이미 같은 문제를 풀었다 —
                  **가라앉은 초록 면(greenTrack) + 선(greenLine)**이 그 답이다.
                  같은 답을 쓰면 팀 히어로와 포메이션 화면의 시각 언어가 하나가 되고,
                  **강조 초록(green)은 CTA에만** 남는다.

                ⚠ **하프라인이 세로다.** 포메이션 코트는 세로 화면이라 가로줄이지만
                  이 카드는 **가로**다 — 가로 코트의 하프웨이 라인은 세로로 선다.
                  가로로 그으면 축구장이 아니라 그냥 줄이 되고, 글자 위를 지난다.

                ⚠ 대비는 재고 바꿨다(두 테마, greenTrack 위):
                    팀명 text        14.74 / 16.13   AA
                    메타 textDim      3.92 /  4.84
                    배지 textFaint    3.76 /  4.70
                    배지(총무) gold    6.38 /  5.39   AA
                    팀설정 textStrong 12.34 / 13.38   AA
                    엠블럼 테두리 green  6.47 /  5.27   AA
                  선 자신은 1.80 / 1.61이다 — **낮아야 맞다.** 포메이션과 같은 판단으로,
                  선이 이름보다 튀면 안 된다.
              */}
              <View style={styles.courtHalf} />
            </View>
          )}
          {/* 이 카드에만 있던 SoftTint를 뺐다 — 지금은 앱의 모든 카드에 같은 결이 깔려 있어서
              여기만 따로 강조할 이유가 없어졌다. 혼자 빛이 두 겹이라 팀 탭만 톤이 튀었다. */}
          <View style={styles.bannerRow}>
            <View>
              <Pressable
                onPress={isAdmin ? onPickEmblem : undefined}
                accessibilityRole={isAdmin ? 'button' : 'image'}
                accessibilityLabel={isAdmin ? '팀 엠블럼 변경' : '팀 엠블럼'}
                style={({ pressed }) => [styles.emblem, pressed && isAdmin && styles.pressed]}
              >
                {activeTeam.team.logo_url ? (
                  <Image source={{ uri: activeTeam.team.logo_url }} style={styles.emblemImage} />
                ) : (
                  <>
                    <Text style={styles.emblemInitials}>{emblemInitials}</Text>
                    <Text style={styles.emblemHint}>{logoUploading ? '올리는 중' : 'EMBLEM'}</Text>
                  </>
                )}
              </Pressable>
              {isAdmin && (
                // 길게 누르면 지운다 — 지우기 버튼을 따로 세우면 배너가 복잡해지고,
                // 로고를 내리는 일은 자주 있는 동작이 아니다
                <Pressable
                  onPress={onPickEmblem}
                  onLongPress={activeTeam.team.logo_url ? onClearEmblem : undefined}
                  style={styles.emblemEdit}
                  hitSlop={14}
                  accessibilityRole="button"
                  accessibilityLabel="팀 엠블럼 변경"
                  accessibilityHint={
                    activeTeam.team.logo_url ? '길게 누르면 엠블럼을 내립니다' : undefined
                  }
                >
                  <Ionicons name="pencil" size={11} color={colors.bgRoot} />
                </Pressable>
              )}
            </View>

            {/* 로고 오른쪽엔 이름만 — 긴 팀명이 지표를 밀어내지 않게 지표는 아래 전체 폭으로 뺐다 */}
            <View style={styles.bannerBody}>
              <View style={styles.teamNameRow}>
                {/*
                  ⚠ **두 줄까지 허용한다.** 한 줄이면 「강남 수요풋살 클럽 FC」가
                    「강남 수요풋살…」로 잘린다 — 같은 행에 역할 뱃지와 「팀 설정 ›」이
                    붙어 있어 **이름이 먼저 줄어든다**(flexShrink).
                    행을 나누는 방법도 있지만 그래도 한 줄에 14자쯤이라 긴 이름은 또 잘린다.
                    세로로 늘리는 쪽이 용량이 더 크다(두 줄이면 스무 자 넘게 들어간다).
                  ⚠ 짧은 이름에는 **아무 변화가 없다** — 한 줄이면 그대로 한 줄이다.
                */}
                <Text style={[styles.teamName, { flexShrink: 1 }]} numberOfLines={2}>
                  {activeTeam.team.name}
                </Text>
                {/* 내 역할 — 팀 화면 어디에도 「나는 여기서 무엇인가」가 없었다.
                    총무는 금색, 팀원은 무채색이다. 총무만 색을 쓰는 건 할 수 있는 일이
                    달라서고, 팀원 뱃지까지 물들이면 둘 다 강조가 아니게 된다 */}
                <View style={[styles.roleTag, isAdmin && styles.roleTagAdmin]}>
                  <Text style={[styles.roleTagText, isAdmin && styles.roleTagTextAdmin]}>
                    {isAdmin ? '총무' : '팀원'}
                  </Text>
                </View>
              </View>
              {/*
                Since를 지역·풋살에서 떼어 낸다.

                셋을 「·」로 이으면 「언제부터 있는 팀인가」가 장소·종목과 같은 무게로 읽힌다.
                팀을 처음 보는 사람에게 그 셋은 층위가 다르다 — 앞의 둘은 어디서 무엇을 하는지고,
                Since는 얼마나 됐는지다.

                ⚠ 이미지 대조 전 임시값이다. 두 줄 다 기존 teamMeta 토큰을 그대로 쓰고 새 값을
                  정하지 않았다. 크기·색·간격과 지역·풋살 줄의 자리는 레퍼런스를 읽고 맞춘다 —
                  레퍼런스 히어로에는 지역·풋살 줄이 아예 없어서 순서를 여기서 단정하지 않는다.
              */}
              <Text style={styles.teamMeta} numberOfLines={1}>
                {`Since ${createdAt.getFullYear()}.${String(createdAt.getMonth() + 1).padStart(2, '0')}`}
              </Text>
              {/*
                소속 구장 · 종목 줄이 히어로로 돌아왔다 — 레퍼런스에 맞춰 뒤집었다.

                한때 이 줄을 통째로 뺐다. 근거는 「「풋살」은 상수라 정보가 0이다 — 이 앱에
                풋살 아닌 팀은 없고 종목 컬럼도 고를 자리도 없다」였고, 구장명은 지표 카드의
                소개 줄로 보냈다. 그 사실(종목이 상수라는 것)은 지금도 맞다.

                레퍼런스는 「한국체대…강동점 · 풋살」로 둘 다 히어로에 둔다. 상수라도 그
                자리에 있어야 네 줄의 리듬이 서고, 구장명 혼자 남으면 「· 풋살」이 없어
                줄이 짧아 헐렁해진다. 정보량이 아니라 형태로 두는 줄이다.

                구장명은 소개 줄(profileBits)에서 뺐다 — 두 곳에 같은 값이 있으면
                고칠 때 한쪽만 고친다.
              */}
              {[activeTeam.team.home_place_name, '풋살'].filter(Boolean).length > 0 && (
                <Text style={styles.teamMeta} numberOfLines={1}>
                  {[activeTeam.team.home_place_name, '풋살'].filter(Boolean).join(' · ')}
                </Text>
              )}
              {/*
                소개는 팀명 바로 아래다 — 헤더 블록에 속한다.
                예전엔 엠블럼 아래 별도 줄이라 통계 3칸과 붙어서, 팀 소개인지
                지표의 설명인지 자리로는 알 수 없었다.
              */}

              {/*
                소개 줄과 「팀 설정」이 한 행이다. 소개가 없는 팀원에게도 이 행은 남는다 —
                링크가 소개 유무에 따라 자리를 옮기면 그 화면으로 가는 문이 매번 다른 데 있다.
              */}
              <View style={styles.sloganLine}>
                <View style={{ flex: 1 }}>
              {/* 슬로건 — 총무만 고친다. 비어 있으면 총무에게만 "한 줄 소개" 자리를 보여주고,
                  팀원에게는 아예 안 띄운다(빈 줄이 있는지도 알 필요가 없다). */}
              {sloganEditing ? (
                <View style={styles.sloganEditRow}>
                  <TextInput
                    style={styles.sloganInput}
                    value={sloganText}
                    onChangeText={onChangeSloganText}
                    placeholder="한 줄 소개"
                    placeholderTextColor={colors.textFaint}
                    maxLength={40}
                    autoFocus
                  />
                  <Pressable
                    onPress={onSaveSlogan}
                    hitSlop={14}
                    accessibilityRole="button"
                    accessibilityLabel="한 줄 소개 저장"
                  >
                    <Ionicons name="checkmark" size={18} color={colors.green} />
                  </Pressable>
                </View>
              ) : (
                (!!activeTeam.team.slogan || isAdmin) && (
                  <Pressable
                    disabled={!isAdmin}
                    onPress={() => {
                      onChangeSloganText(activeTeam.team.slogan ?? '');
                      onEditSlogan(true);
                    }}
                    style={styles.sloganRow}
                    hitSlop={10}
                    accessibilityRole={isAdmin ? 'button' : undefined}
                    accessibilityLabel={isAdmin ? '한 줄 소개 수정' : undefined}
                  >
                    <Text style={styles.slogan} numberOfLines={1}>
                      {activeTeam.team.slogan || '한 줄 소개를 적어보세요'}
                    </Text>
                    {/* 톱니를 뺐다 — 줄 전체가 이미 눌리는데 12px 아이콘을 옆에 두면
                        그 아이콘만 표적처럼 보인다. 헤더 우측 톱니와도 뜻이 겹쳤다. */}
                  </Pressable>
                )
              )}
                </View>
              </View>
            </View>
            {/*
              팀 설정 — 히어로 오른쪽, 세로로 가운데보다 조금 아래다.

              4버튼 그리드를 걷어낼 때 「설정」 타일을 헤더 톱니와 중복으로 보고 지웠는데,
              헤더 톱니는 개인 설정(MySettings)이고 그 타일은 팀 운영 설정이었다.
              서로 다른 화면이라 진입로가 통째로 사라졌다 — 라우트와 호출부는 살아 있고
              그 호출부에 갈 방법만 없는 상태였다.

              되살릴 때 isAdmin으로 감쌌던 것이 두 번째 구멍이었다. 그 뒤 팀 나가기를
              팀 설정 맨 아래로 옮겼는데, 그 화면으로 가는 문이 여기 하나뿐이라
              팀원은 팀을 나갈 방법이 없었다. 조건을 걸지 않는다 — 총무·팀원 모두 연다.

              ⚠ 이제 문이 둘이다. 아래 4버튼에도 「팀 설정」이 있다. 레퍼런스가 둘 다
                두었으니 둘 다 둔다 — 위는 히어로를 보다가 바로 여는 길이고, 아래는
                네 기능을 훑다가 여는 길이라 도착지만 같고 오는 맥락이 다르다.
                (teamsettings.check이 진입로 개수를 세고 있어서 그 수도 같이 갱신했다)

              자리가 팀명 줄 → 소개 줄 → 행 오른쪽 칸으로 두 번 옮겼다. 팀명 줄에 있을
              때는 우상단이라 빛줄기가 가장 밝은 자리와 겹쳐 초록 글자의 대비가
              3.96:1까지 떨어졌다(본문 기준 4.5:1). 지금 자리는 그 밝은 구석에서 멀다.

              모양이 링크에서 아웃라인 알약으로 바뀌었다 — 레퍼런스가 버튼이다.
              히어로 안에서 유일하게 누를 수 있는 것이라(엠블럼·소개는 총무만) 테두리가
              있는 편이 「이건 버튼」을 말한다.
            */}
            <View style={styles.settingsSlot}>
              <Pressable
                onPress={onOpenTeamSettings}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel="팀 설정"
                style={({ pressed }) => [styles.settingsPill, pressed && styles.pressed]}
              >
                <Text style={styles.settingsPillText}>팀 설정 ›</Text>
              </Pressable>
            </View>
          </View>


          {/* 초대 코드 공유는 총무 전용이 아니다 — 홈의 "친구 초대하기"가 멤버를 여기로 보내는데
              총무만 볼 수 있으면 멤버는 눌러도 아무것도 못 하는 막다른 길이 된다. */}
          {/* 「초대 공유 / 팀 설정」 버튼 줄은 뺐다 — 바로 아래 상자의 설정·멤버 관리와 겹친다.
              초대는 멤버 관리 화면의 + 버튼이 맡는다. */}

        </View>

        )}

      {/* 배너는 content 밖이다 — banner의 marginHorizontal 20이 content의 padding 20과
          겹치면 여백이 두 겹이 된다. 초대 카드도 같은 이유로 여기 있었는데, 순서를 바꾸며
          content 안으로 들어가면서 자기 여백을 뺐다. 지금 밖에 있는 것은 배너 하나다. */}
      <View style={styles.content}>
        {/*
          팀 지표 카드 — 히어로 밖이다.

          히어로 안에 있을 때 카드 높이 211px 중 아래 80px을 이 블록이 먹었다. 그 위에
          팀명·역할·설정·Since·구장·소개까지 다섯 줄이 쌓여서, 무엇이 주인공인지 자리로는
          알 수 없었다. 히어로는 「이 팀이 누구인가」고 여기는 「어떻게 굴러가는가」다.

          팀 소개 줄(지역·정기·평균·실력)도 같이 왔다. 히어로에서 그 줄은 혼자만 전체 폭인
          데다 바로 아래 스탯 바가 훨씬 무거워서, 두 덩어리 사이에 낀 자투리로 보였다 —
          카드 밖으로 넘친 게 아니라(재 봤다: 카드 top 50/bottom 261, 그 줄 153~181)
          속한 데가 없어서 떠 보인 것이다. 지표와 한 카드에 두면 성격이 같아 붙는다.
        */}
        {/*
          ── 팀 소개 줄. **카드가 아니라 평문이다** (2026-10-02) ──────────────

          한때 히어로 안에 있었고, 그다음 「지표 카드」로 나왔고(누적 스트립과 한 묶음),
          스트립을 걷어내자 **한 줄만 든 카드**가 남았다. 한 줄에 카드 하나는 무겁다 —
          테두리와 그림자가 그 줄을 「따로 봐야 할 덩어리」로 만드는데 그럴 값이 아니다.

          ⚠ 이건 범위를 넓힌 게 아니라 **H-1 정리의 마무리**다. 스트립을 지운 순간
            그 카드는 존재 이유를 잃었는데, 지우는 작업이 거기서 멈춰 있었다.

          히어로 바로 아래에 평문으로 둔다. 히어로가 「이 팀이 누구인가」고
          이 줄은 그 설명이라 붙어 있는 것이 맞다.
        */}
        {profileBits.length > 0 && (
          <Text style={styles.profileLine} numberOfLines={2}>
            {profileBits.join(' · ')}
          </Text>
        )}

          {/* 다음 경기 카드를 걷어냈다 — 홈이 같은 경기를 더 자세히(참여 현황·CTA까지) 보여준다.
              팀 화면의 주인공은 멤버다. */}

        {/* 팀 홈에서는 카드 껍데기를 벗긴다. 배너 아래로 똑같은 상자만 쌓이면
            화면에 리듬이 없다 — 가로로 흐르는 아바타 줄이 상자들 사이에서 숨통이 된다.
            (멤버 탭은 목록이 주인공이라 카드를 유지한다) */}
        <View style={[styles.rosterStrip, { gap: 12 }]}>
                <View style={styles.sectionHead}>
                  {/*
                    홈에서는 제목이 멤버 탭으로 가는 문이다.

                    멤버 탭에 들어가는 길이 가로 로스터 아바타(3명 이상)와 +N 타일(6명
                    이상)뿐이었다. 즉 2명 이하 팀은 멤버 탭에 도달할 방법이 아예 없었고,
                    하필 초대가 제일 급한 갓 만든 팀이 정확히 거기 걸렸다. 초대 진입을
                    그 목록 끝에 넣었으니 더더욱 막히면 안 된다.

                    그래서 멤버 수를 조건으로 걸지 않는다 — 3명이든 6명이든 임계값을
                    두면 같은 함정이 다시 생긴다. 0명이어도 열린다.

                    멤버 탭에서는 제목이 그냥 제목이다. 이미 그 화면이라 갈 곳이 없다.

                    「전체보기」 글자를 붙였다. 셰브론만 있으면 표적이 18px이 되는데,
                    홈에서 같은 문제를 한 번 겪고 sectionLinkRow가 44px를 만들게 고쳤다.
                    앱에 이미 있는 표현이라 새 종류를 만드는 것도 아니다.
                  */}
                    {/*
                      숫자를 제목에 적는다 — 레퍼런스에 맞춰 뒤집은 판단이다.

                      한때 뺐다. 근거는 「스탯 바가 같은 수를 이미 말한다」였고 그것도
                      사실이다. 레퍼런스는 겹침을 알면서 둘 다 뒀고, 재보니 두 수가
                      다른 것을 말한다 — 스탯 바의 「멤버 6」은 팀 지표고, 여기 「6명」은
                      바로 옆 「전체보기 ›」가 여는 목록의 크기다. 아바타 줄이 다섯에서
                      끊기고 「+N」으로 접히는 구조라, 전체 수를 말하는 자리가 제목뿐이다.
                    */}
                    <Text style={styles.sectionTitle}>멤버 {members.length}명</Text>
                    <Pressable
                      onPress={onGoMembers}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel="멤버 전체 보기"
                      style={({ pressed }) => [styles.sectionHeadLink, pressed && styles.pressed]}
                    >
                      <Text style={styles.moreText}>전체보기</Text>
                      <Ionicons name="chevron-forward" size={15} color={colors.textFaint} />
                    </Pressable>
                </View>

                {/*
                  멤버 줄 — 가로 스크롤, 칸마다 아바타 · 이름 · 포지션 세 층이다.

                  두 가지를 뒤집었고 근거를 둘 다 남긴다.

                  ① 겹침을 없앴다. 「앱의 첫 겹침 UI다. 음수 마진이 사라지면 아바타가
                     그냥 나란히 선다」로 만든 줄이었고, 겹침 천장을 세 번 다시 계산했다
                     (두 글자 6.9 / 한 글자 12.45 / 아이콘 9). 레퍼런스는 칸마다 간격이
                     있고 각 칸이 이름과 포지션을 이고 있다 — 겹치면 그 글자들이 갈 데가
                     없다. 겹침은 「누가 있는지만 훑는 줄」의 모양이고, 이건 명단이다.

                  ② 「내 행 강조」를 없앴다. 전체 폭 한 줄로 나만 크게 그리던 것이었고,
                     근거는 「1명 팀에서 62px 아바타 하나가 폭에 혼자 놓이면 오른쪽이
                     통째로 빈다」였다. 지금은 모두가 같은 크기의 칸이고, 1명 팀이면
                     내 칸 하나 + 초대 칸이라 줄이 비지 않는다 — 그 원인이 사라졌다.
                     내 칸은 크기가 아니라 초록 링과 좌상단 뱃지로 구분한다.

                  가로 스크롤이라 인원이 늘어도 줄이 안 접힌다. 「+N」이 없어진 것도
                  그래서다 — 접어서 감출 이유가 없다.
                */}
                <ScrollView
                  horizontal
                  showsHorizontalScrollIndicator={false}
                  contentContainerStyle={styles.memberStrip}
                >
                  {orderedMembers.map((m) => {
                    const isMe = m.id === selfMemberId;
                    const tint = avatarTint(m.id, themeName);
                    const pos = toPosition(m.position);
                    return (
                      <Pressable
                        key={m.id}
                        onPress={isMe ? onOpenMemberList : onGoMembers}
                        accessibilityRole="button"
                        accessibilityLabel={isMe ? `${m.displayName} 내 정보 보기` : `${m.displayName} 멤버 보기`}
                        style={({ pressed }) => [styles.memberCell, pressed && styles.pressed]}
                      >
                        <View>
                          <View style={[styles.memberAvatar, { backgroundColor: tint.bg }, isMe && styles.memberAvatarMe]}>
                            {m.avatarUrl ? (
                              <Image source={{ uri: m.avatarUrl }} style={styles.avatarPhoto} />
                            ) : (
                              /* 레퍼런스는 사람마다 다른 일러스트다. 자산이 없어서 사람 아이콘 +
                                 사람마다 다른 배경색(avatarTint, id에서 뽑아 늘 같다)으로 근사한다 */
                              <Ionicons name="person" size={24} color={tint.fg} />
                            )}
                          </View>
                          {/* 내 칸 표시 — 크기가 아니라 뱃지다. 좌상단이라 이름·포지션을 안 가린다 */}
                          {isMe && (
                            <View style={styles.memberSelfBadge}>
                              <Ionicons name="star" size={9} color={colors.bgRoot} />
                            </View>
                          )}
                        </View>
                        <Text style={[styles.memberName, isMe && styles.memberNameMe]} numberOfLines={1}>
                          {isMe ? `${m.displayName} (나)` : m.displayName}
                        </Text>
                        {/* 포지션이 없으면 줄 자체를 안 그린다 — 「미지정」은 정보가 아니라 빈칸이다 */}
                        {!!pos && (
                          <Text style={styles.memberPos} numberOfLines={1}>
                            {POSITION_INFO[pos].ko}
                          </Text>
                        )}
                      </Pressable>
                    );
                  })}

                  {/* 줄 끝의 초대 — 명단의 마지막 칸이 「한 명 더」다. 별도 버튼을 세우면
                      멤버 줄과 초대가 서로 다른 블록이 되어 그 연결이 사라진다 */}
                  <Pressable
                    onPress={onOpenInvite}
                    accessibilityRole="button"
                    accessibilityLabel="팀원 초대하기"
                    style={({ pressed }) => [styles.memberCell, pressed && styles.pressed]}
                  >
                    <View style={styles.memberInviteCircle}>
                      <Ionicons name="add" size={26} color={colors.green} />
                    </View>
                    <Text style={styles.memberInviteText}>초대</Text>
                  </Pressable>
                </ScrollView>


                {/*
                  「팀 기록」 카드와 「내 정보」 행을 걷어냈다 — 레퍼런스에 없다.

                  ⚠ 미납 금액이 팀 화면에서 완전히 빠진다. 그 값을 여기 되살렸던 근거는
                    「점은 알림(볼 것이 있다), 칸은 확인(얼마인지)」이었다. 알림 쪽은
                    그대로다 — 하단 탭 정산 뱃지의 빨간 점은 안 건드렸다. 액수를 확인하는
                    자리가 정산 화면 하나로 줄어든다.

                  「내 정보」의 값(포지션·실력·등번호)은 사라지지 않았다. 포지션은 위
                  멤버 줄의 내 칸에 있고, 셋 다 고치는 곳은 멤버 목록의 내 행이다 —
                  이 행이 하던 일은 「그 화면으로 보내기」였고 그 문은 「전체보기 ›」와
                  내 칸이 이미 갖고 있다.

                  성적 빈 칸도 같이 사라진다. 「빈 칸을 만들지 않는다」를 접고 레퍼런스에
                  맞춰 만들었던 것인데, 레퍼런스가 그 카드를 통째로 뺐으니 근거가 없어졌다.
                  점수↔배정 교집합이 0이라 채울 수 없다는 사실은 그대로다(서랍 ⑥).
                */}
                {/*
                  이번 달 활동 — 경기 · 참여 · 다음 경기.

                  세 칸이 서로 다른 것을 센다. 앞의 둘은 팀과 나를 나란히 놓는 자리다 —
                  「팀이 4번 모였고 나는 3번 갔다」가 한 줄에서 읽혀야 한다.

                  보조줄이 각 값의 기준이다. 값만 있으면 「4회가 많은 건가」를 알 수 없다:
                    경기   지난 달과 비교한다 — 팀이 더 자주 모이는지 덜 모이는지
                    참여   내 참여율 — 횟수는 팀 경기 수에 딸리므로 비율이 있어야 검산된다
                    다음   시간·구장 — 날짜만 있으면 준비할 수가 없다

                  ⚠ 창이 셋이 됐다: 이번 달(경기·참여) · 지난 달(보조줄) · 최근 3개월
                    (멤버 줄의 「참여율」). 셋 다 근거가 다르다 — 앞 둘은 달을 비교하려는
                    것이고, 최근 3개월만 개인 표본이 작아서다.
                    「참여」의 참여율은 이번 달 기준이라 멤버 줄의 최근 3개월과 다르다.
                    같은 화면에 두 참여율이 있으니 라벨이 그 차이를 져야 한다 —
                    여기는 카드 제목이 「이번 달 활동」이라 그 아래 값은 전부 이번 달이다.
                */}
                <Pressable
                  onPress={onGoSchedule}
                  accessibilityRole="button"
                  accessibilityLabel="이번 달 활동 자세히 보기"
                  style={({ pressed }) => [styles.card, pressed && styles.pressed]}
                >
                  <SoftTint tone="green" radius={radius.card} />
                  <View style={styles.sectionHead}>
                    <View style={styles.cardHeadLeft}>
                      <Ionicons name="calendar-outline" size={15} color={colors.green} />
                      <Text style={styles.sectionTitle}>이번 달 활동</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
                  </View>

                  <View style={styles.monthCols}>
                    <View style={styles.monthCol}>
                      <View style={styles.cardHeadLeft}>
                        <Ionicons name="football-outline" size={13} color={colors.textMuted} />
                        <Text style={styles.monthLabel}>경기</Text>
                      </View>
                      <Text style={styles.monthValue}>{thisMonthRate.matchCount}회</Text>
                      <Text style={styles.monthSub}>지난 달 {lastMonthRate.matchCount}회</Text>
                    </View>

                    <View style={styles.monthCol}>
                      <View style={styles.cardHeadLeft}>
                        <Ionicons name="person-outline" size={13} color={colors.textMuted} />
                        <Text style={styles.monthLabel}>참여</Text>
                      </View>
                      <Text style={styles.monthValue}>{myMonthCount}회</Text>
                      <Text style={styles.monthSub}>참여율 {formatRate(thisMonthRate)}</Text>
                    </View>

                    {/*
                      ⚠ **세 번째 칸(다음 경기)을 뺐다** (2026-10-02). 바로 아래 「다음 경기」
                        카드가 같은 말을 더 자세히 한다(시간 · 구장 · 참석 현황까지).
                        두 칸만 남으면 「팀이 N번 모였고 나는 M번 갔다」가 한 줄로 읽히고,
                        간격도 같이 풀린다 — 셋째 칸이 들어오면서 어긋나 있었다.
                    */}
                  </View>
                </Pressable>

                {/*
                  다음 경기 — 레퍼런스에 맞춰 되살렸다.

                  걷어냈던 근거는 「홈이 같은 경기를 더 자세히(참여 현황·CTA까지)
                  보여준다 · 팀 화면의 주인공은 멤버다」였다. 그 사실은 지금도 맞다 —
                  홈 카드가 더 자세하고, 이 카드는 날짜·구장·응답 세 수만 말한다.
                  레퍼런스가 팀 화면에도 두었으니 되살리되 **얕게** 둔다:
                  깊은 것은 홈이 맡고 여기는 「언제 어디」와 「몇 명인지」다.

                  ⚠ 구장 사진 자리가 플레이스홀더다. 재 봤다 — matches에 사진 컬럼이
                    없고, venues 테이블에도 사진 컬럼이 없으며(name·주소·좌표·편의시설),
                    프로덕션 venues는 0행이고 경기의 venue_id도 전부 null이다.
                    구장 이름이 matches.location 텍스트에만 있다.
                    사진을 쓰려면 venues.photo_url + venues에 행이 쌓이는 경로 +
                    경기 생성 때 venue_id를 채우는 경로 셋이 필요하다(서랍에 있다).
                    그때까지 초록 그라데이션 위에 구장 아이콘을 둔다 — 빈 회색 사각은
                    「이미지를 못 불러왔다」로 읽힌다.

                  예정 경기가 없어도 카드를 숨기지 않는다. 숨기면 화면 구성이 팀마다
                  달라지고, 「다음 경기가 없다」는 것 자체가 알아야 할 상태다.
                */}
                <View style={styles.card}>
                  <SoftTint tone="green" radius={radius.card} />
                  <View style={styles.sectionHead}>
                    <Text style={styles.sectionTitle}>다음 경기</Text>
                    {!!nextMatch && (
                      <Pressable
                        onPress={onOpenRoster}
                        hitSlop={10}
                        accessibilityRole="button"
                        accessibilityLabel="참석 현황 보기"
                        style={({ pressed }) => [styles.sectionHeadLink, pressed && styles.pressed]}
                      >
                        <Text style={styles.moreText}>참석 현황 ›</Text>
                      </Pressable>
                    )}
                  </View>

                  {nextMatch ? (
                    <>
                      <View style={styles.nextRow}>
                        {/*
                          ⚠ **여기는 지도가 아니다.** 한때 그라데이션을 깐 92×64 상자에
                            핀 하나였다 — 「구장 사진이 올 자리」처럼 보이는데 그런 컬럼이 없다.
                            플레이스홀더가 제품에 남아 있던 것이다.

                          진짜 지도를 넣는 길은 재 봤고 **안 넣는다**(2026-10-02):
                            ⑴ 카카오에 **정적 지도 이미지 URL이 없다.** StaticMap은 JS SDK의
                               클래스다 — `<Image>` 한 장으로 끝낼 방법이 카카오에는 없다.
                            ⑵ WebView + JS SDK는 **이미 돈다**(PlaceDetailModal). 그런데 그건
                               구장 이름을 **눌러야** 열린다. 이 카드는 팀 탭을 열 때마다
                               **자동으로** 뜬다 — 같은 지도가 쿼터를 사용자당 몇 배로 먹는다
                               (JS SDK 일 30만 건 무료, 초과 0.1원/건).
                            ⑶ 카카오 타일은 **밝다.** 다크에서 카드 안에 흰 사각형이 박힌다.
                               광고 소재에서는 「덧칠하지 않고 모서리만 자른다」로 갔는데,
                               그건 **우리가 못 정하는 소재**라서다. 지도는 우리가 그리는 것이고
                               어둡게 덮으면 읽기 어려워진다 — 푸는 게 아니라 **안 만든다.**

                          지도를 **진짜 보고 싶은 사람**에게는 이미 길이 있다 —
                          일정 탭에서 구장 이름을 누르면 지도와 길찾기가 나온다.
                          같은 것을 두 자리에 두면 쿼터는 두 배가 되고 값은 안 는다.
                        */}
                        <View style={styles.nextThumb}>
                          <Ionicons name="location" size={18} color={colors.green} />
                        </View>
                        <View style={styles.nextBody}>
                          <Text style={styles.nextWhen}>{nextMatchWhenLabel}</Text>
                          {/*
                            구장 이름이 지도로 가는 문이다.

                            ⚠ **지도를 걷어낸 자리의 보상 경로다.** 썸네일을 평면 핀으로
                              줄이면서(쿼터·다크 때문에 자동 노출을 안 한다) 팀 탭에서
                              지도로 가는 길이 **아예 없어졌다.** 눌러서 여는 것이라
                              쿼터는 안 먹는다 — 피했던 이유가 자동 노출이었다.

                            ⚠ **좌표가 없으면 안 누르게 둔다.** 판단은 부모가 한다 —
                              `MatchDetailCard`가 같은 모양이고, 좌표 없이 열면
                              「눌렀더니 아무것도 없다」가 된다(placemap.check ②).
                          */}
                          {onOpenPlace ? (
                            <Pressable
                              onPress={onOpenPlace}
                              hitSlop={4}
                              accessibilityRole="button"
                              /* 안의 글자가 구장 이름뿐이라 그것만 읽으면 무엇을 하는 버튼인지 모른다 */
                              accessibilityLabel={`${nextMatch.location ?? '구장'} 지도 보기`}
                              style={({ pressed }) => [styles.nextWhereRow, pressed && styles.pressed]}
                            >
                              <Ionicons name="location-outline" size={12} color={colors.green} />
                              <Text style={[styles.nextWhere, styles.nextWhereLink]} numberOfLines={1}>
                                {nextMatch.location ?? '구장 미정'}
                              </Text>
                            </Pressable>
                          ) : (
                            <View style={styles.nextWhereRow}>
                              <Ionicons name="location-outline" size={12} color={colors.textMuted} />
                              <Text style={styles.nextWhere} numberOfLines={1}>
                                {nextMatch.location ?? '구장 미정'}
                              </Text>
                            </View>
                          )}
                        </View>
                      </View>

                      {/* 세 수 — 점 색이 라벨을 대신하지 않는다. 색맹인 사람에게는 글자만 남는다 */}
                      <View style={styles.nextCounts}>
                        {(
                          [
                            ['참석', nextAttend, colors.green],
                            ['미정', nextPending, colors.textMuted],
                            ['불참', nextAbsent, colors.danger],
                          ] as const
                        ).map(([label, n, dot]) => (
                          <View key={label} style={styles.nextCount}>
                            <View style={[styles.nextDot, { backgroundColor: dot }]} />
                            <Text style={styles.nextCountText}>
                              {label} {n}명
                            </Text>
                          </View>
                        ))}
                      </View>
                    </>
                  ) : (
                    <Text style={styles.nextEmpty}>예정된 경기가 없어요</Text>
                  )}
                </View>

                {/*
                  최근 게시글 — 게시판을 화면에서 걷어냈다가 레퍼런스에 맞춰 되살렸다.

                  걷어낼 때 「코드와 DB는 그대로 둔다: 이미 쌓인 글이 있고, 되살릴 때
                  마이그레이션부터 다시 보게 되면 비용이 훨씬 크다」고 적어 뒀는데
                  그 판단이 값을 했다 — 되살리는 데 든 것이 TeamBoardTab의 주석 두 줄이다.

                  카드는 요약만 그린다. 좋아요·고정·카테고리는 게시판 탭이 맡는다 —
                  여기서 다 그리면 탭에 들어갈 이유가 없어지고, 카드가 목록이 된다.
                */}
                <View style={styles.card}>
                  <SoftTint tone="green" radius={radius.card} />
                  <View style={styles.sectionHead}>
                    <Text style={styles.sectionTitle}>최근 게시글</Text>
                    <Pressable
                      onPress={() => onGoTile('board')}
                      hitSlop={10}
                      accessibilityRole="button"
                      accessibilityLabel="게시글 전체보기"
                      style={({ pressed }) => [styles.sectionHeadLink, pressed && styles.pressed]}
                    >
                      <Text style={styles.moreText}>전체보기 ›</Text>
                    </Pressable>
                  </View>

                  {recentPosts.length === 0 ? (
                    /* ⚠ 문구를 BoardPanel에 맞춘다. 같은 「글이 없다」를 두 화면이
                       다르게 말하고 있었다 — 여기는 「아직 게시글이 없어요」,
                       게시판은 「첫 글을 남겨보세요」. 게시판이 기준이다:
                       그 화면이 글을 쓰는 자리라 문구가 곧 다음 할 일이 된다.
                       boardempty.check가 둘을 마주 보게 한다. */
                    <Text style={styles.nextEmpty}>첫 글을 남겨보세요</Text>
                  ) : (
                    recentPosts.map((p) => (
                      <Pressable
                        key={p.id}
                        onPress={() => onGoTile('board')}
                        accessibilityRole="button"
                        accessibilityLabel={`게시글 ${p.firstLine}`}
                        style={({ pressed }) => [styles.postRow, pressed && styles.pressed]}
                      >
                        <View style={styles.postBody}>
                          {/*
                            posts에 title이 없어서 body 첫 줄이 제목 자리다(boardService의
                            fetchRecentPosts 주석에 근거가 있다). 길이는 안 자르고
                            numberOfLines로 말줄임에 맡긴다 — 문자열을 직접 자르면
                            글자 폭이 기기마다 달라 어떤 화면에서는 여백이 남는다.
                          */}
                          <Text style={styles.postTitle} numberOfLines={1}>
                            {p.firstLine}
                          </Text>
                          <Text style={styles.postMeta} numberOfLines={1}>
                            {`${p.authorName} · ${relativeTime(p.createdAt)}`}
                          </Text>
                        </View>

                        {/* 이미지가 없으면 썸네일 자리를 안 만든다 — 빈 사각은
                            「이미지를 못 불러왔다」로 읽힌다 */}
                        {!!p.imageUrl && <Image source={{ uri: p.imageUrl }} style={styles.postThumb} />}

                        <View style={styles.postComments}>
                          <Ionicons name="chatbubble-outline" size={12} color={colors.textFaint} />
                          <Text style={styles.postCommentText}>{p.commentCount}</Text>
                        </View>
                      </Pressable>
                    ))
                  )}
                </View>

                {/*
                  초대 카드 — 납작해졌다. QR이 카드에서 빠지고 시트로 갔다.

                  QR을 카드에 실물로 박아 뒀던 근거는 이랬다: 「대면 초대는 여기서 끝난다 —
                  상대가 그 자리에서 찍으면 되고 시트를 한 번 더 열 이유가 없다. 그래서
                  카드는 대면, 시트는 원격 공유로 역할이 갈린다.」 그때 「카드 QR이 스캔
                  가능하면 시트 QR은 무엇을 하는가」를 물었고, 답은 「시트 QR도 남긴다」였다.

                  레퍼런스는 카드에 QR을 안 둔다. 그래서 그 물음의 답이 뒤집힌다 —
                  **시트가 QR 전담이 된다.** 카드는 코드·링크(원격)를 맡고, 대면은
                  「QR 보기」 한 번을 거친다. 대면 초대에 탭이 하나 늘어나는 것이
                  이 구조의 값이고, 돌려받는 것은 카드 높이다: QR 124px + 흰 판 여백이
                  빠지면서 카드가 227px에서 절반 아래로 줄어 아래 4버튼이 첫 화면에 들어온다.

                  초대 블록이 팀 프로필 카드 밖인 것은 그대로다. 안에 있으면 카드 안에
                  카드가 되어 경계가 어디까지인지 알 수 없었다 — 엠블럼·팀명·통계는
                  「이 팀은 무엇인가」이고 초대는 「지금 할 일」이라 성격도 다르다.
                */}
                <View style={styles.inviteCard}>
                  {/* 초록 기운 — 앱의 다른 카드가 쓰는 것과 같은 방식이다 */}
                  <SoftTint tone="green" radius={radius.card} />

                  <View style={styles.inviteTop}>
                    <View style={styles.inviteIcon}>
                      <Ionicons name="person-add" size={18} color={colors.green} />
                    </View>
                    <View style={styles.inviteCopy}>
                      <Text style={styles.inviteTitle}>친구를 초대해보세요!</Text>
                      <Text style={styles.inviteDesc}>
                        초대 코드나 링크를 공유하면 친구가 바로 팀에 참여할 수 있어요
                      </Text>
                    </View>
                  </View>

                  <Pressable
                    onPress={onCopyInviteCode}
                    style={({ pressed }) => [styles.inviteCodeBox, pressed && styles.pressed]}
                    accessibilityRole="button"
                    accessibilityLabel={`초대 코드 ${activeTeam.team.invite_code} 복사`}
                  >
                    <Text style={styles.inviteCode} numberOfLines={1}>
                      {inviteCodeDisplay}
                    </Text>
                    <Ionicons
                      name={copied ? 'checkmark' : 'copy-outline'}
                      size={15}
                      color={copied ? colors.green : colors.textDim}
                    />
                  </Pressable>

                  {/*
                    둘 다 같은 시트를 연다. 나누는 것은 「무엇을 하러 가는가」다 —
                    원격이면 링크, 대면이면 QR. 시트가 둘 다 갖고 있어서 도착지는 같지만,
                    버튼이 하나뿐이면 대면 초대를 하려는 사람이 「링크 공유」를 눌러야 한다.
                  */}
                  <View style={styles.inviteActions}>
                    <Pressable
                      onPress={onOpenInvite}
                      accessibilityRole="button"
                      accessibilityLabel="초대 링크 공유하기"
                      style={({ pressed }) => [styles.inviteAction, pressed && styles.pressed]}
                    >
                      <Ionicons name="link-outline" size={15} color={colors.green} />
                      <Text style={styles.inviteActionText}>링크 공유 ›</Text>
                    </Pressable>
                    <Pressable
                      onPress={onOpenInvite}
                      accessibilityRole="button"
                      accessibilityLabel="초대 QR 보기"
                      style={({ pressed }) => [styles.inviteAction, pressed && styles.pressed]}
                    >
                      <Ionicons name="qr-code-outline" size={15} color={colors.green} />
                      <Text style={styles.inviteActionText}>QR 보기</Text>
                    </Pressable>
                  </View>
                </View>

                {/* 팀 나가기는 팀 설정 맨 아래로 옮겼다 — 되돌리기 어려운 동작이라
                    매일 보는 홈에 둘 이유가 없다. 나가기 확인에서 미납액도 함께 경고한다 */}

                {/*
                  멤버가 적을 때 아래가 비는 것에 대한 안내.
                  구조를 늘려 채우지 않는다 — 지금 비어 보이는 건 레이아웃이 아니라
                  데이터가 없어서다. 왜 비었는지만 한 줄로 말한다.
                */}
                {/*
                  프로필이 비었을 때. 총무에게만 보인다 — 팀원은 채울 권한이 없고,
                  고칠 수 없는 빈칸을 알려주면 할 일처럼 보이기만 한다.
                */}
                {isAdmin && profileBits.length === 0 && (
                  <Pressable
                    onPress={onOpenTeamSettings}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.adminRow, pressed && styles.pressed]}
                  >
                    <Ionicons name="sparkles-outline" size={17} color={colors.green} />
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={styles.rowTitle}>팀 정보를 채워주세요</Text>
                      <Text style={styles.rowSub}>지역 · 정기 일정 · 평균 인원 · 실력</Text>
                    </View>
                    <Ionicons name="chevron-forward" size={16} color={colors.textFaint} />
                  </Pressable>
                )}

                {/* 정의는 파일 위 TILES에 있다. 넷을 같은 모양으로 그린다 */}
                <View style={styles.tiles}>
                  {TILES.map((t) => (
                    <Pressable
                      key={t.key}
                      onPress={() => onGoTile(t.key)}
                      accessibilityRole="button"
                      accessibilityLabel={t.label}
                      style={({ pressed }) => [styles.tile, pressed && styles.pressed]}
                    >
                      <View>
                        <Ionicons name={t.icon} size={22} color={colors.green} />
                        {/* 안 읽은 공지가 있을 때만. 점은 개수를 안 적는다 —
                            「볼 것이 있다」만 말하고 몇 개인지는 그 화면이 말한다 */}
                        {t.key === 'notices' && hasUnreadNotice && <View style={styles.tileDot} />}
                      </View>
                      <Text style={styles.tileLabel}>{t.label}</Text>
                    </Pressable>
                  ))}
                </View>

                {members.length <= 3 && (
                  <Text style={styles.growHint}>멤버가 모이면 참석률과 기록이 쌓여요</Text>
                )}
        </View>
      </View>
    </>
  );
}

const makeStyles = (colors: Palette) =>
  StyleSheet.create({
  /*
    카드 사이 10, 카드 안 20. 레퍼런스가 그 비율이다 — 카드가 붙어 있고 안이 넓다.

    14였을 때는 20:14 = 1.4라 안팎이 비슷해서, 카드 여럿이 쌓인 화면이 「상자 목록」으로
    읽혔다. 10이면 2.0이 되어 각 카드가 자기 안에서 숨 쉬고 카드끼리는 한 덩어리가 된다.

    안쪽(padding)을 올려서 같은 비를 만드는 방법도 있는데 안 골랐다 — 320px 기기에서
    내용 폭을 좌우 합쳐 8px 더 깎는다. 바깥을 줄이는 쪽은 아무것도 안 깎는다.

    paddingTop만 8이다. 히어로는 이 컨테이너 밖이라(자기 marginHorizontal이 있다)
    이 값이 곧 히어로와 첫 카드 사이가 되는데, 레퍼런스에서 스탯 바는 히어로에 붙어
    한 덩어리로 읽힌다 — 원래 히어로 안에 있던 블록이고 뜻도 이어진다.
    20이면 다른 카드 사이(10)보다 오히려 넓어서 둘이 남처럼 떨어져 있었다.
  */
  /*
    gap 10은 홈 화면의 16과 **다른 것이 맞다.** 통일하지 마라.

    여기는 카드 여덟이 한 화면에 이어진다 — 히어로 · 스탯 · 멤버 줄 · 이번 달 활동 ·
    다음 경기 · 최근 게시글 · 초대 · 4버튼. 안쪽 20 : 바깥 10 = 2.0이라야 각 카드가
    자기 안에서 숨 쉬고 카드끼리는 한 덩어리로 읽힌다. 14였을 때는 20:14 = 1.4로
    안팎이 비슷해서 「상자 목록」이 됐다(6248817).

    홈은 1.25다. 카드가 넷이고 종류가 뚜렷이 달라 같은 위험이 없다 —
    그래서 그 커밋이 HomeScreen을 일부러 안 건드렸다.

    세 화면이 다른 것을 scripts/screengap.check.ts가 붙들고 있다.
  */
  content: { paddingHorizontal: 20, paddingTop: 8, paddingBottom: 20, gap: 10 },
  banner: {
    ...shadow.raised,
    // 배경 레이어가 절대배치로 깔린다 — 안 막으면 모서리 밖으로 칠해져 radius가 사라진다
    overflow: 'hidden',
    marginHorizontal: 20,
    marginTop: 4,
    borderRadius: radius.hero,
    backgroundColor: colors.cardRaised,
  },
  bannerBg: { width: '100%', height: '100%' },
  /* 검정 60% — 밝은 로고 위에서도 흰 글자가 읽히는 최소선이다 */
  bannerScrim: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: colors.scrim },
  /* 팀명 · 역할 뱃지 · 팀 설정 링크. 링크만 오른쪽 끝으로 민다 (marginLeft: 'auto') */
  teamNameRow: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  roleTag: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
  },
  roleTagAdmin: { borderColor: colors.goldLine },
  roleTagText: { color: colors.textFaint, fontSize: 10, fontWeight: '800' },
  roleTagTextAdmin: { color: colors.gold },
  /*
    상하 여백이 대칭이다. paddingTop만 20이고 아래가 0이던 시절엔 엠블럼과 소개 줄이
    카드 바닥에 그대로 닿았다(재 봤다: 카드 y50~136, 엠블럼 바닥 136 — 여백 0px).
    카드가 낮아서 빽빽했던 게 아니라 아래가 잘려 있었다.
  */
  bannerRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingHorizontal: 20, paddingVertical: 20 },
  /* 6은 세 줄이 한 덩어리로 뭉쳐 보였다. 12면 줄마다 숨이 생기고 엠블럼 높이와도 맞는다 */
  bannerBody: { flex: 1, gap: 12 },
  emblem: {
    /*
      원이다 — 레퍼런스에 맞춰 뒤집었다.

      한때 rounded-square였고 근거가 있었다: 「원형은 인스타 프로필을 그대로 옮긴
      모양인데 이건 사람 사진이 아니라 팀 로고다 — 엠블럼은 방패·사각이 원형보다
      자연스럽고, 아래 Bento 격자의 사각 타일들과도 모양이 맞는다.」
      그 근거를 지우지 않는 이유는, 지우면 다음 사람이 「엠블럼인데 왜 원이지」로
      되돌리기 때문이다. 격자와 안 맞는 것도 사실이다.

      레퍼런스가 원이고, 원이면 우하단 체크 뱃지가 테두리에 얹히는 자리가 자연스러워진다
      (사각에서는 모서리와 뱃지가 서로 방향이 달라 겹침이 어색했다).
      radius를 pill로 두면 크기를 바꿔도 계속 원이다 — 76/2 같은 계산을 안 남긴다.
    */
    width: 76,
    height: 76,
    borderRadius: radius.pill,
    overflow: 'hidden',
    /*
      ⚠ **하드코딩 알파였다**(rgba(7,16,13,0.55)). 히어로가 코트 면(greenTrack)으로
        바뀌면서 라이트에서 **민트 위 검은 덩어리**가 됐다(L*49.5, 안의 글자 3.88).
        테마 토큰으로 바꾼다 — 다크에서 어두운 원, 라이트에서 흰 원이고
        글자 대비는 17.65 / 17.71이다. 분리는 바탕색이 아니라 green 테두리가 한다.
    */
    backgroundColor: colors.card,
    // 내 행 아바타(selfAvatar)와 같은 링이다 — 값도 같다. 앱에서 「이 동그라미가
    // 주인공이다」를 이미 그렇게 말하고 있어서 새 어휘를 만들 이유가 없다.
    //
    // dashed였다. 이 앱에서 dashed는 「비었으니 채워라」라는 뜻을 이미 갖고 있고
    // (HomeScreen의 emptyNoteBtn, 멤버 탭·팀 전환 시트의 빈 자리), 엠블럼도 그 뜻으로
    // 읽혔다. 문제는 로고가 **있을 때까지** dashed였다는 것이다 — 다 채운 자리에
    // 채우라는 표시가 남았다. 빈 상태의 안내는 안에 있는 EMBLEM 글자가 이미 하고 있다.
    borderWidth: 2,
    borderColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emblemImage: { width: '100%', height: '100%' },
  emblemInitials: { color: colors.text, fontSize: 17, fontWeight: '800', letterSpacing: -0.5 },
  emblemHint: { color: colors.textMuted, fontSize: 10, fontWeight: '800' },
  emblemEdit: {
    position: 'absolute',
    right: -5,
    bottom: -5,
    width: 24,
    height: 24,
    borderRadius: 12,
    backgroundColor: colors.green,
    borderWidth: 2,
    borderColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  /* ⚠ lineHeight를 적는다 — 두 줄이 될 수 있는데 기본 간격이면 줄이 붙어 읽힌다 */
  teamName: {
    color: colors.text,
    fontSize: 21,
    lineHeight: 26,
    fontWeight: '800',
    letterSpacing: -0.4,
  },
  teamMeta: { color: colors.textDim, fontSize: 11, fontWeight: '600' },
  slogan: { color: colors.textBody, fontSize: 12, fontWeight: '600' },
  sloganRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  /* 소개 줄. 「팀 설정」이 행 오른쪽 칸으로 빠지면서 이 행에는 소개만 남았다 */
  sloganLine: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  /*
    팀 설정 칸 — 세로로 가운데보다 조금 아래다.

    flex-end로 바닥에 붙이면 소개 줄과 같은 높이가 되어 둘이 한 줄로 읽힌다.
    center면 팀명 줄 쪽으로 올라붙어 우상단(빛줄기가 가장 밝은 자리)에 가까워진다.
    가운데에서 12만큼 내린 자리가 그 둘 사이다.
  */
  settingsSlot: { alignSelf: 'center', marginTop: 12 },
  settingsPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
    /* 채우지 않는다 — 히어로 배경의 빛줄기가 알약 뒤로 그대로 흘러야 한 카드로 읽힌다 */
    /*
      ⚠ **흰색 22%를 박아 뒀다.** 라이트 테마에서 바탕과 대비 **1.02** —
        있으나 마나였다(다크에서도 2.02). 코트로 바뀐 김에 **코트 선과 같은 토큰**을 쓴다:
        1.80 / 1.61로 여전히 조용하지만 두 테마에서 **같은 정도로** 보인다.
      ⚠ 3:1을 넘기려면 greenCore·green뿐인데, 그 초록은 CTA 자리다 —
        이 알약은 안의 「팀 설정 ›」이 12.34 / 13.38로 또렷해서 테두리가 대비를 질 필요가 없다.
    */
    borderColor: colors.greenLine,
  },
  settingsPillText: { color: colors.textStrong, fontSize: 12, fontWeight: '700' },
  sloganEditRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  sloganInput: {
    flex: 1,
    height: 32,
    paddingHorizontal: 10,
    borderRadius: 8,
    /*
      ⚠ **하드코딩 알파였다**(rgba(0,0,0,0.35)). 라이트에서 민트 위 **회색 덩어리**가
        됐고 안의 글자가 탁했다 — 기기에서 보고 알았다(2026-10-02).
      ⚠ **수치로는 통과였다**: 라이트에서 글자 대비 6.67로 AA를 넘는다.
        그런데 눈에는 안 맞았다 — 결함은 대비가 아니라 **테마를 안 따라오는 것**이다.
        대비만 재고 「통과」로 적었으면 못 잡았다.
      card를 쓴다(글자 17.65 / 17.71). inputBg가 의미상 맞지만 라이트에서 면과
      분리가 1.03이라 입력칸이 민트에 묻힌다 — card는 1.10에 **흰 면**이라 보인다.
    */
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    color: colors.text,
    fontSize: 12,
  },
  /*
    카드에서 나온 줄이라 **좌우 여백을 스스로 갖는다** — 카드의 padding 16이 사라졌다.
    히어로(marginHorizontal 20)와 왼쪽 끝을 맞춘다. 안 맞추면 바로 위 카드와
    글자 시작점이 어긋나 「왜 들쭉날쭉하지」가 된다.
  */
  profileLine: {
    color: colors.textDim,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 18,
    marginHorizontal: 20,
  },
  /* 히어로 코트 — 면은 가라앉은 초록, 선은 greenLine (FormationView와 같은 어휘) */
  court: { backgroundColor: colors.greenTrack },
  /*
    ⚠ 가로 카드다 — 하프웨이 라인은 **세로**로 선다.
    ⚠ **센터서클은 뺐다** (2026-10-02, 기기에서 보고). 원의 왼쪽 호가 「Since」·「풋살」
      글자 위를 지나 어수선했고, **라이트에서 더 걸렸다**(선 대비는 1.61로 다크 1.80보다
      낮은데 눈에는 더 보인다).
    ⚠ **오른쪽으로 옮기는 것은 답이 아니다.** 센터서클은 가운데 있을 때만 센터서클로
      읽힌다 — 옮기면 그냥 원이고, 「코트라는 걸 알린다」는 목적을 잃은 채 어수선함만 남는다.
      하프라인 하나로도 코트는 읽힌다. **포메이션과 어휘가 같은 것**이 핵심이지 요소 개수가 아니다.
  */
  courtHalf: { position: 'absolute', top: 0, bottom: 0, left: '50%', width: 1, backgroundColor: colors.greenLine },
  /* 초대 카드 — 아이콘+글 / 코드 / 두 동작. QR은 시트가 맡아 카드에서 빠졌다 */
  inviteCard: {
    /* content(padding 20, gap 10) 안으로 들어왔다 — 자기 marginHorizontal·marginTop을
       그대로 두면 여백이 두 겹이 된다 */
    padding: 14,
    gap: 12,
    borderRadius: radius.card,
    borderCurve: 'continuous',
    borderWidth: 1,
    /* 테두리에도 초록이 돈다 — 면의 SoftTint와 같은 계열이라야 카드가 한 덩어리로 읽힌다 */
    borderColor: colors.greenDeep,
    backgroundColor: colors.cardAlt,
    overflow: 'hidden',
  },
  /* 상단 — 좌 아이콘, 우 글. 아이콘은 제목 높이에 맞춰 위로 붙인다 */
  inviteTop: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  inviteIcon: {
    width: 34,
    height: 34,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.greenTint,
  },
  inviteCopy: { flex: 1, gap: 4 },
  inviteTitle: { ...font.section, color: colors.textStrong },
  inviteDesc: { color: colors.textMuted, fontSize: 11, fontWeight: '600', lineHeight: 16 },
  /* 코드 전체가 복사 버튼이다 — 표적이 버튼만큼 커야 한다 */
  inviteCodeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: radius.button,
    borderCurve: 'continuous',
    backgroundColor: colors.inputBg,
  },
  /* 두 동작 — 채우지 않는다. 초대 카드 자체가 이미 초록 테두리라 안이 또 초록이면 겹친다 */
  inviteActions: { flexDirection: 'row', gap: 10 },
  inviteAction: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: radius.button,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors.greenDeep,
  },
  inviteActionText: { color: colors.green, fontSize: 13, fontWeight: '800' },
  inviteCode: {
    flex: 1,
    color: colors.green,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 1.5,
    fontVariant: ['tabular-nums'],
  },
  moreText: { color: colors.green, fontSize: 12, fontWeight: '700' },
  card: {
    ...shadow.card,
    backgroundColor: colors.card,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderCurve: 'continuous',
    padding: 20,
  },
  /*
    내 정보 — 카드가 아니라 한 줄 행이다.

    카드였을 때 「내 기록」 바로 아래 같은 어두운 상자가 연달아 서서, 이 파일이 이미
    적어 둔 「배너 아래로 똑같은 상자만 쌓이면 리듬이 없다」가 그대로 벌어졌다.
    면을 갈라 구분하는 수단은 이미 썼다 — 둘 다 SoftTint tone="green"이라 또 가르려면
    새 톤을 만들어야 하고, 그러면 「모든 카드에 같은 결」이라는 판단이 무너진다.
    합치는 것도 아니다: 「내 기록」은 쌓인 값이고 이쪽은 내가 설정하는 값이다.

    행으로 낮춘 근거는 주 동작이 하나라는 것이다. 안에 있던 세 값(포지션·실력·등번호)은
    전부 여기서 못 고치고 여는 화면에서 고친다 — 카드 안에서 칸을 차지할 이유가 없었다.
  */
  /* 값이 남는 폭을 다 쓰고 셰브론 앞에서 끊는다 */
  rosterStrip: { paddingHorizontal: 4, paddingTop: 4 },
  /*
    멤버 줄 — 가로 스크롤. 칸마다 아바타 · 이름 · 포지션.

    겹침 아바타 줄을 대신한다. 그쪽은 「누가 있는지만 훑는 줄」이라 원이 서로 파고들어도
    됐지만, 이 줄은 칸마다 이름과 포지션을 이고 있어서 겹치면 글자가 갈 데가 없다.
    (겹침 천장을 세 번 다시 계산한 이력은 커밋 로그에 있다 — 두 글자 6.9 / 한 글자
    12.45 / 아이콘 9. 내용이 바뀔 때마다 다시 재야 하는 값이었다.)

    paddingHorizontal 4는 스크롤 양끝의 숨통이다. 0이면 첫 칸이 카드 모서리에 붙고,
    스크롤 중간에 멈췄을 때 칸이 잘린 건지 끝난 건지 안 보인다.
  */
  memberStrip: { flexDirection: 'row', gap: 14, paddingHorizontal: 4, paddingVertical: 2 },
  /* 칸 폭을 고정한다 — 이름 길이에 따라 칸이 들쭉날쭉하면 줄이 흔들린다 */
  memberCell: { width: 56, alignItems: 'center', gap: 6 },
  memberAvatar: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  /* 내 칸 — 크기가 아니라 링으로 구분한다. 히어로 엠블럼·예전 내 행과 같은 값이다 */
  memberAvatarMe: { borderWidth: 2, borderColor: colors.green },
  /* 좌상단 뱃지. 아바타 바깥으로 조금 나와야 링과 안 겹쳐 보인다 */
  memberSelfBadge: {
    position: 'absolute',
    top: -2,
    left: -2,
    width: 16,
    height: 16,
    borderRadius: radius.pill,
    backgroundColor: colors.green,
    alignItems: 'center',
    justifyContent: 'center',
  },
  memberName: { color: colors.textStrong, fontSize: 11, fontWeight: '800' },
  memberNameMe: { color: colors.green },
  memberPos: { color: colors.textMuted, fontSize: 10, fontWeight: '600' },
  /* 초대 칸 — 아바타 자리에 점선 원. 이 앱에서 dashed는 「비었으니 채워라」다 */
  memberInviteCircle: {
    width: 48,
    height: 48,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.greenDeep,
    backgroundColor: colors.greenTint,
  },
  memberInviteText: { color: colors.green, fontSize: 11, fontWeight: '800' },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionHeadLink: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  sectionTitle: { color: colors.text, ...font.section },
  /* 카드 제목 앞 아이콘 — 제목과 한 줄로 붙는다 */
  cardHeadLeft: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  /* 세 칸 — 서로 다른 것을 센다. 라벨 · 큰 값 · 기준 줄 */
  monthCols: { flexDirection: 'row', gap: 10 },
  monthCol: { flex: 1, gap: 4 },
  monthLabel: { color: colors.textMuted, fontSize: 11, fontWeight: '700' },
  monthValue: { color: colors.green, ...font.title, ...font.num },
  monthSub: { color: colors.textFaint, fontSize: 11, fontWeight: '600' },
  /* 좌 썸네일, 우 언제·어디. 썸네일은 카드 폭의 1/3쯤 */
  nextRow: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  /* 핀 한 칸. 지도가 아니므로 사진 비율(92×64)을 흉내 낼 이유가 없다 — 정사각으로 줄였다 */
  nextThumb: {
    width: 56,
    height: 56,
    backgroundColor: colors.greenTrack,
    borderWidth: 1,
    /*
      ⚠ **테두리가 상자를 그린다 — 면이 못 그린다.** 재 보니 면으로 쓸 수 있는 토큰 중
        카드와 3:1을 넘는 것이 **하나도 없다**(최대 greenDeep 1.72 / 1.40).
        greenTrack은 카드와 1.20 / 1.10이라 **라이트에서 상자가 카드에 묻혔다**
        (기기에서 보고 알았다) — A에서 고친 「한 테마에서 면이 사라진다」와 같은 모양이다.

      greenCore는 카드와 **4.25 / 9.11**로 두 테마 다 비텍스트 기준(3:1)을 넘는다.
      green(7.75 / 5.79)도 넘지만 그건 **CTA 자리**라 안 쓴다.

      ⚠ 히어로 코트는 greenLine인데 여기만 greenCore인 것이 어휘가 갈리는 게 아니다 —
        코트는 **큰 면**이라 선이 약해도 면이 자기를 말하고, 이건 **56px 상자**라
        테두리 말고 자기를 말할 것이 없다. 크기가 다르면 같은 역할에 다른 세기가 든다.
    */
    borderColor: colors.greenCore,
    borderRadius: radius.button,
    borderCurve: 'continuous',
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextBody: { flex: 1, gap: 4 },
  nextWhen: { color: colors.textStrong, fontSize: 15, fontWeight: '800' },
  nextWhereRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  nextWhereLink: { color: colors.green },
  nextWhere: { color: colors.textMuted, fontSize: 12, fontWeight: '600', flexShrink: 1 },
  /* 세 수 — 카드 아래 한 줄 */
  nextCounts: { flexDirection: 'row', gap: 14 },
  nextCount: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  nextDot: { width: 6, height: 6, borderRadius: radius.pill },
  nextCountText: { color: colors.textDim, fontSize: 12, fontWeight: '700' },
  nextEmpty: { color: colors.textFaint, fontSize: 12, fontWeight: '600' },
  /* 글 한 줄 — 좌 제목·작성자, 우 썸네일·댓글 수 */
  postRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  postBody: { flex: 1, gap: 2 },
  postTitle: { color: colors.textStrong, fontSize: 13, fontWeight: '800' },
  postMeta: { color: colors.textFaint, fontSize: 11, fontWeight: '600' },
  postThumb: { width: 36, height: 36, borderRadius: radius.chip },
  postComments: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  postCommentText: { color: colors.textFaint, fontSize: 11, fontWeight: '700' },
  /*
    내 행 — 전체 폭 한 줄. 카드보다 한 단계 밝은 면이라 명단에서 떠 있다.
    soloList(2명 이하 전용)를 대신한다: 그건 「62px 아바타 하나가 폭에 혼자 놓이면
    오른쪽이 빈다」를 풀려던 것이었고, 이 행이 항상 폭을 다 쓰므로 그 원인이 사라졌다.
  */
  /* 아바타 줄(36)보다 확실히 크다 — 대략 1.5배. 초록 링으로 「나」를 표시한다 */

  /*
    아바타 줄 — 서로 파고든다.

    앱의 첫 겹침 UI다. absolute + left 누적이 아니라 음수 마진을 쓴다 — row 안에서
    그냥 흐르게 두고 마진만 당기면 되고, absolute는 개수마다 좌표를 계산해야 한다.

    -9는 지름 36의 25%다. 그 이상 당기면 이니셜 두 글자가 가려지기 시작한다.

    각 칸에 배경색과 같은 테두리를 두른다. 안 두르면 뒤 아바타의 원이 앞 아바타에
    그대로 얹혀 경계가 사라진다 — 겹침이 「겹쳤다」가 아니라 「뭉갰다」로 보인다.

    쌓임 방향은 **뒤 칸이 위**다. 나중에 그린 형제가 위로 오는 게 기본이라 zIndex를
    따로 주지 않아도 그렇게 된다 — 화면에서 확인했다(서준 위에 도윤이 얹힌다).
    반대로 하려면(앞이 위) 각 칸에 내림차순 zIndex를 줘야 하는데, 그렇게 하면 왼쪽
    끝 사람만 온전히 보이고 오른쪽으로 갈수록 잘린다. 지금 방향이 명단 순서와 맞는다.
  */
  /*
    -9는 지름 36의 25%다.

    ⚠ 이 값은 고정값이 아니다. **칸 안에 무엇이 들어 있느냐가 바뀌면 다시 계산해야 한다.**
      세 번 바뀌었고 그때마다 천장이 움직였다:

        두 글자 22.1px  천장 6.9   이니셜이 name.slice(1)이라 두 글자였다.
                                   -9는 이미 천장을 넘고 있었고, 인접한 칸의 글자끼리
                                   맞닿아 줄 전체가 「이름 태그」로 보였다
        한 글자 11.05   천장 12.45 avatarLetterOf로 첫 글자만 남기며 -12로 당겼다
        아이콘  18      천장 9     레퍼런스의 일러스트 아바타를 사람 아이콘으로
                                   근사하면서 -9로 돌아왔다

    계산은 하나다. 뒤 칸이 위로 얹혀 각 칸은 **오른쪽부터** 가려지고 내용은 칸 가운데
    놓이므로, 보이는 폭(36 - |m|)이 내용의 오른쪽 끝(18 + 내용폭/2)보다 커야 한다.

    글자와 아이콘의 차이가 천장을 더 내렸다. **글자는 조금 잘려도 남은 획으로 읽히지만,
    아이콘은 실루엣이라 오른쪽이 잘리면 「깨진 그림」이 된다.** 글자일 때는 천장에
    여유를 두고 잡아도 됐지만 아이콘은 정확히 지켜야 한다.

    사진(avatarUrl)이 있는 칸은 full-bleed라 잘려도 괜찮은데, 한 줄에 사진과 아이콘이
    섞이므로 값은 더 빡빡한 쪽(아이콘)에 맞춘다.

    아바타 내용을 또 바꾸는 사람은 이 값도 같이 봐야 한다 —
    memberstrip.check이 아이콘 크기와 겹침을 한 단언으로 묶어 두고 있다.
  */
  avatarPhoto: { width: '100%', height: '100%' },

  /* 좌우 두 칸 — 레퍼런스 구성이다. 성적(빈 칸)과 미납 */
  /* 빈 칸의 글자는 값이 아니라 안내다 — 숫자 자리의 크기·색을 쓰지 않는다 */
  /* 값 아래 한 줄. 레퍼런스의 「최근 30일 기준」 자리인데 문장은 사실로 적는다 */
  /* 기준 안내 — 스탯 바 바로 아래. 값보다 물러나야 하므로 가장 옅은 글자색이다 */

  /*
    1×4다. 한 줄에 넷.

    2×2였고 근거가 「1×4는 412px에서 칸당 88px이라 「공지사항」 네 글자가 잘린다」였다.
    재 봤더니 안 잘린다 — 그 88px은 맞는데 글자 폭을 안 잰 값이었다.

      그리드 폭 372, gap 10  →  칸 폭 (372 - 30) / 4 = 85.5px
      「공지사항」 실제 렌더 폭 = 45px (13px / weight 800, Noto Sans KR)
      여유 40.5px — 칸의 절반이 남는다

    타일이 세로 배치(아이콘 위, 글자 아래)라 글자는 자기 폭만 필요하다. 가로 배치였다면
    아이콘 22 + gap 8 + 글자 45 = 75로 빠듯했겠지만 그건 지금 모양이 아니다.

    paddingVertical을 18에서 14로 줄였다. 칸이 좁아지면서 85×85 정사각이 되는데,
    네 개가 나란한 줄에서는 칸이 세로로 긴 것보다 납작한 쪽이 한 덩어리로 읽힌다.

    칸 크기는 비율로 잡는다 — 고정 px를 두면 폭이 다른 기기에서 한 칸이 밀린다.
    flexBasis 0 + flexGrow 1이면 넷이 남는 폭을 똑같이 나눈다.
  */
  tiles: { flexDirection: 'row', gap: 10 },
  tile: {
    flexBasis: 0,
    flexGrow: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 14,
    borderRadius: radius.card,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.cardRaised,
  },
  tileLabel: { color: colors.text, fontSize: 13, fontWeight: '800' },
  /* 아이콘 우상단의 점 — 하단 탭 정산 뱃지와 같은 어휘다 */
  tileDot: {
    position: 'absolute',
    top: -2,
    right: -4,
    width: 8,
    height: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.danger,
  },

  adminRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginHorizontal: 20,
    marginTop: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
    borderRadius: radius.control,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.cardAlt,
  },
  rowTitle: { color: colors.text, fontSize: 13, fontWeight: '800' },
  rowSub: { color: colors.textMuted, fontSize: 11, fontWeight: '500' },
  growHint: {
    marginHorizontal: 20,
    marginTop: 14,
    color: colors.textMuted,
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  pressed: { opacity: 0.85 },
  });
