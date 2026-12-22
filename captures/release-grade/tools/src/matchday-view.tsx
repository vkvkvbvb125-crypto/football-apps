    const tint = (s: string, i: number) => (s === OPP ? colors.blue : TEAM[i % TEAM.length]);
    const labels = sides.map((s) => sideLabel(s, external, match.opponent_name));
    const arrived = cap.confirmed.filter((id) => checkedIn.has(id)).length;
    // 지금 할 일에 맞는 탭이 저절로 열린다 (판정은 현재 앱 nextAction 그대로)
    const auto: Record<NextActionKey, Tab> = { vote: 'attend', checkin: 'attend', split: 'split', wait: external ? 'attend' : 'split', record: 'record', mvp: 'result', settle: 'result', report: 'result' };
    const tab = picked ?? auto[action!];
    const splitList = [...(external ? [] : [match]), ...otherSplits];
    const splitMatch = splitList.find((m) => m.id === splitId) ?? splitList[0];
    const sizeOf = (s: string) => matchAssignments.filter((a) => a.group_label === s).length;
    const total = sides.reduce((n, s) => n + (score[s] ?? 0), 0);
    const top = Math.max(...sides.map((s) => score[s] ?? 0));
    const leaders = sides.filter((s) => (score[s] ?? 0) === top);
    const result = total === 0 ? '기록된 골이 없어요' : leaders.length > 1 ? '무승부' : `${sideLabel(leaders[0], external, match.opponent_name)} 승리`;

    const screen = (timer: TimerSlots | null) => {
      const footer =
        tab === 'split' ? (isAdmin && splitMatch ? <SplitBar match={splitMatch} /> : null)
        : tab === 'record' && phase === 'day' ? (isAdmin ? timer?.controls : null)
        : tab === 'result' && phase === 'post' ? (
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {isAdmin && match.status !== 'completed' && (
              <Pressable onPress={() => updateMatchStatus(match.id, 'completed')} style={styles.ghost}><Text style={styles.ghostText}>경기 종료 처리</Text></Pressable>
            )}
            <Pressable onPress={() => navigation.navigate('Settlement')} style={styles.ghost}>
              <Ionicons name="card-outline" size={17} color={colors.textStrong} />
              <Text style={styles.ghostText}>정산 화면으로</Text>
            </Pressable>
          </View>
        )
        : tab === 'attend' && phase === 'pre' && !voteClosed ? (
          <SplitVote myVote={myVote} attendLabel={attendButtonLabel(cap, myVote)} waiting={cap.myWaitPosition > 0} onVote={(st) => voteWithToast(match.id, st)} />
        )
        : tab === 'attend' && action === 'checkin' && me ? (
          <Pressable onPress={() => rec.toggleCheckin(me)} style={[styles.ghost, styles.solid]}><Text style={[styles.ghostText, { color: colors.bgRoot }]}>체크인</Text></Pressable>
        ) : null;
      // 고정줄 위 한 줄 안내: 왼쪽 할 일, 오른쪽 기한
      const note: [string, string] | null =
        tab === 'attend' && phase === 'pre' && !voteClosed ? [action === 'vote' ? copy.title : actionSub.wait, match.vote_deadline ? `투표 마감 ${ddayLabel(match.vote_deadline)}` : '']
        : tab === 'result' && phase === 'post' ? [settlement
            ? `${settlement.status === 'done' ? '정산 완료' : '정산 진행 중'} · 1인 ${settlement.perPerson.toLocaleString()}원 · 미납 ${settlement.shares.filter((x) => !x.paid).length}명`
            : isAdmin ? '아직 정산이 없어요 · 확정 참석자 기준으로 만들어요' : '총무가 정산을 만들면 알려드릴게요', '']
        : null;

      return (
        <>
          {/* 경기 헤더: 팀 — 상태·시각 — 팀. 세 단계 모두 같은 자리, 값만 바뀐다 */}
          {/* ponytail: 두 팀 기준. 세 팀 이상 자체전은 앱에 옮길 때 배치를 따로 정한다 */}
          <View style={styles.head}>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              {[0, 2, 1].map((slot) => slot === 2 ? (
                <View key="mid" style={styles.mid}>
                  <View style={styles.state}>
                    <View style={styles.badge}><Text style={styles.badgeText}>{ddayLabel(match.match_date)}</Text></View>
                    <Text style={[styles.stateText, phase === 'post' && { color: colors.textMuted }]}>{phase === 'day' ? timer?.state : phase === 'pre' ? '경기 전' : '경기 후'}</Text>
                  </View>
                  <Text style={[styles.main, phase === 'post' && { color: colors.green, fontSize: result.length > 8 ? 17 : 26, letterSpacing: -0.8 }]} numberOfLines={1}>{phase === 'day' ? timer?.clock : phase === 'pre' ? timeLabel : result}</Text>
                  <Text style={styles.sub}>{dateLabel}{phase === 'pre' ? '' : ` ${timeLabel}`}</Text>
                </View>
              ) : (
                <View key={slot} style={styles.side}>
                  <Text style={[styles.team, { color: tint(sides[slot], slot) }]} numberOfLines={1}>{labels[slot]}</Text>
                  {phase === 'pre'
                    ? !external && <Text style={styles.sideSmall}>{sizeOf(sides[slot])}명</Text>
                    : <GoalScore value={score[sides[slot]] ?? 0} color={tint(sides[slot], slot)} style={styles.score} />}
                </View>
              ))}
            </View>
            {phase === 'day' && timer ? (
              <View style={{ gap: 6 }}>
                <View style={styles.track}><View style={[styles.fill, { width: `${timer.progress * 100}%` }]} /></View>
                <Text style={[styles.sub, { textAlign: 'center', color: colors.textDim }]}>{timer.caption}</Text>
              </View>
            ) : (
              <Text style={[styles.sub, { textAlign: 'center' }]}>{match.location ?? '장소 미정'} · <Text style={{ color: tones[matchTypeChip(match).tone].fg }}>{matchTypeChip(match).label}</Text>{weather ? ` · ${weather}` : ''}</Text>
            )}
          </View>

          <View style={styles.tabs} accessibilityRole="tablist" accessibilityLabel="경기 메뉴">
            {TABS.map(([k, l]) => {
              const on = k === tab;
              return (
                <Pressable key={k} onPress={() => setPicked(k)} accessibilityRole="tab" aria-selected={on} style={styles.tab}>
                  <Text style={[styles.tabText, on && { color: colors.green }]}>{k === 'attend' && phase === 'day' ? '체크인' : l}</Text>
                  {on && <View style={styles.tabLine} />}
                </Pressable>
              );
            })}
          </View>

          <ScrollView key={tab} style={{ flex: 1 }} contentContainerStyle={[styles.body, !footer && { paddingBottom: size.tabBarClearance }]} showsVerticalScrollIndicator={false}>
            {rec.available === false && (
              <View style={styles.notice}>
                <Ionicons name="cloud-offline-outline" size={16} color={tones.amber.fg} />
                <Text style={styles.noticeText}>{localNotice(rec)}</Text>
                <Pressable onPress={rec.retry} accessibilityRole="button"><Text style={styles.noticeAction}>다시 시도</Text></Pressable>
              </View>
            )}
            {rec.device === 'failed' && <Text style={styles.errorText}>기록이 아직 기기에 저장되지 않았어요 · 지금 앱을 닫으면 사라질 수 있어요</Text>}
            {!!rec.error && <Text style={styles.errorText}>{rec.error}</Text>}
            {rec.stuckElsewhere > 0 && <Text style={styles.errorText}>다른 경기 기록 {rec.stuckElsewhere}건을 서버에 올리지 못했어요 · 이 기기에만 남아 있어요</Text>}
            {rec.stuck + rec.stuckElsewhere > 0 && rec.available !== false && (
              <Pressable onPress={rec.retry} accessibilityRole="button" style={{ alignSelf: 'center' }}><Text style={styles.noticeAction}>다시 시도</Text></Pressable>
            )}
            {!!splitError && <Text style={styles.errorText}>{splitError}</Text>}

            {tab === 'attend' && phase !== 'day' && (
              <>
                <AttendSummary count={cap.attendCount} capacity={capacity} unit="확정" numColor={colors.text} rest={[['대기', cap.waitlist.length], ['불참', cap.absentCount], ['미응답', cap.pendingCount]]} />
                <View style={{ gap: 4 }}>
                  <Text style={styles.h2}>참석 명단</Text>
                  <Grid ids={cap.confirmed} render={(id) => <Text style={styles.name} numberOfLines={1}>{nameOf(id)}</Text>} />
                </View>
                {cap.waitlist.length > 0 && (
                  <View style={{ gap: 4 }}>
                    <Text style={styles.h2}>대기</Text>
                    <Grid ids={cap.waitlist} render={(id, i) => <><Text style={styles.rankKey}>{i + 1}</Text><Text style={styles.name} numberOfLines={1}>{nameOf(id)}</Text></>} />
                  </View>
                )}
              </>
            )}

            {tab === 'attend' && phase === 'day' && (
              <>
                <AttendSummary count={arrived} capacity={cap.confirmed.length} unit="체크인" numColor={colors.green} rest={[['대기', cap.waitlist.length], ['불참', cap.absentCount]]} />
                <Grid ids={cap.confirmed} render={(id) => {
                  const on = checkedIn.has(id);
                  return (
                    <Pressable disabled={!(isAdmin || id === me)} onPress={() => rec.toggleCheckin(id)} accessibilityRole="checkbox" aria-checked={on} accessibilityLabel={`${nameOf(id)} 체크인`} style={styles.check}>
                      <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={22} color={on ? colors.green : colors.textFaint} />
                      <Text style={[styles.name, !on && { color: colors.textMuted }]} numberOfLines={1}>{nameOf(id)}</Text>
                    </Pressable>
                  );
                }} />
                <Text style={[styles.sub, { color: colors.textMuted }]}>{match.location ?? '장소 미정'}{weather ? ` · 경기 시각 날씨 ${weather}` : ''}</Text>
              </>
            )}

            {tab === 'split' && (splitMatch ? (
              <>
                <DatePills matches={splitList} value={splitMatch.id} onChange={setSplitId} />
                <TeamSplit match={splitMatch} />
              </>
            ) : <Text style={styles.empty}>대외전은 팀을 나누지 않아요</Text>)}

            {tab === 'record' && (phase === 'pre' ? <Text style={styles.empty}>경기 당일에 득점을 기록해요</Text> : (
              <>
                {phase === 'day' && isAdmin && <GoalPad sides={sides} players={players} opponentName={match.opponent_name} nameOf={nameOf} onGoal={(g) => rec.addGoal({ ...g, quarter })} />}
                <View style={{ gap: 4 }}>
                  <Text style={styles.h2}>득점 기록</Text>
                  {goals.length === 0 && <Text style={[styles.sub, { color: colors.textMuted }]}>기록된 골이 없어요</Text>}
                  <GoalLog sides={sides} goals={goals} isAdmin={!!isAdmin && phase === 'day'} opponentName={match.opponent_name} nameOf={nameOf} onUndo={rec.removeGoal} />
                </View>
                {phase === 'day' && isAdmin && (
                  <View style={{ gap: 12, borderTopWidth: 1, borderTopColor: colors.divider, paddingTop: 12 }}>
                    <View style={styles.between}><Text style={styles.name}>쿼터 길이</Text>{timer?.length}</View>
                    <View style={{ flexDirection: 'row', gap: 8 }}>
                      <Pressable onPress={() => rec.endQuarter(quarter)} style={styles.ghost}><Text style={styles.ghostText}>{quarter}쿼터 종료 저장</Text></Pressable>
                      <Pressable onPress={() => updateMatchStatus(match.id, 'completed')} style={[styles.ghost, styles.solid]}><Text style={[styles.ghostText, { color: colors.bgRoot }]}>경기 종료</Text></Pressable>
                    </View>
                  </View>
                )}
              </>
            ))}

            {tab === 'result' && (phase !== 'post' ? <Text style={styles.empty}>경기가 끝나면 MVP 투표와 리포트가 열려요</Text> : (
              <PostSplit
                total={total} goals={goals} quarters={quarters.length} checkinCount={checkins.length}
                candidates={(checkins.length > 0 ? checkins.map((c) => c.team_member_id) : cap.confirmed).filter((id) => id !== me)}
                myMvp={myMvp} mvpVotes={mvpVotes} nameOf={nameOf} onVote={rec.voteMvp} records={rec.memberRecords}
                title={action === 'mvp' ? copy.title : 'MVP 투표'} sub={actionSub.mvp}
              />
            ))}
          </ScrollView>

          {!!footer && (
            <View style={styles.footer}>
              {note && <View style={styles.between}><Text style={styles.noteText}>{note[0]}</Text>{!!note[1] && <Text style={styles.sub}>{note[1]}</Text>}</View>}
              {footer}
            </View>
          )}
        </>
      );
    };

    return phase === 'day' ? (
      <TimerSplit key={match.id} initialQuarterMinutes={match.quarter_minutes} quarter={quarter} onQuarterEnd={() => {}} render={screen} />
    ) : screen(null);
  };

  return (
    <ScreenGradient>
      <TabHeader title="매치데이" />
      <View style={{ flex: 1 }}>{body()}</View>
    </ScreenGradient>
  );
}

type Tab = 'attend' | 'split' | 'record' | 'result';
const TABS: [Tab, string][] = [['attend', '참석'], ['split', '팀 나누기'], ['record', '기록'], ['result', '결과']];

/** 두 열 명단 */
function Grid({ ids, render }: { ids: string[]; render: (id: string, i: number) => React.ReactNode }) {
  const half = Math.ceil(ids.length / 2);
  return (
    <View style={{ flexDirection: 'row', columnGap: 20 }}>
      {[ids.slice(0, half), ids.slice(half)].map((col, c) => (
        <View key={c} style={{ flex: 1 }}>
          {col.map((id, i) => <View key={id} style={[styles.cell, i > 0 && styles.cellLine]}>{render(id, c * half + i)}</View>)}
        </View>
      ))}
    </View>
  );
}

interface PostProps {
  total: number; goals: { scorer_id: string | null; assist_id: string | null; own_goal?: boolean }[];
  quarters: number; checkinCount: number; candidates: string[]; myMvp: string | null; mvpVotes: { candidate_id: string }[];
  nameOf: (id: string | null) => string; onVote: (id: string) => void;
  records: { team_member_id: string; goals: number; assists: number; mvps: number }[];
  title: string; sub: string;
}

function PostSplit(p: PostProps) {
  const winners = mvpWinners(p.mvpVotes);
  const count = (id: string) => p.mvpVotes.filter((v) => v.candidate_id === id).length;
  const tally = new Map<string, { g: number; a: number }>();
  p.goals.forEach((g) => {
    if (g.scorer_id && !g.own_goal) tally.set(g.scorer_id, { g: (tally.get(g.scorer_id)?.g ?? 0) + 1, a: tally.get(g.scorer_id)?.a ?? 0 });
    if (g.assist_id) tally.set(g.assist_id, { g: tally.get(g.assist_id)?.g ?? 0, a: (tally.get(g.assist_id)?.a ?? 0) + 1 });
  });
  const ranked = [...tally].sort((a, b) => b[1].g - a[1].g || b[1].a - a[1].a).slice(0, 5);
  const leaderboard = (key: 'goals' | 'assists' | 'mvps') => [...p.records].filter((r) => r[key] > 0).sort((a, b) => b[key] - a[key]).slice(0, 3);
  const cell = (v: string, strong = false) => <Text style={[styles.num, strong && { color: colors.textStrong }]}>{v}</Text>;

  return (
    <>
      <View style={{ gap: 10 }}>
        <View style={{ gap: 2 }}>
          <View style={styles.between}>
            <Text style={styles.h2}>{p.title}</Text>
            <Text style={styles.count}>{p.mvpVotes.length}표</Text>
          </View>
          <View style={styles.between}>
            <Text style={styles.sub}>{p.sub}</Text>
            {winners.length > 0 && <Text style={styles.lead}>🏆 {winners.map(p.nameOf).join(', ')} {winners.length > 1 ? '공동 선두' : '선두'}</Text>}
          </View>
        </View>
        <View style={styles.mvps}>
          {p.candidates.map((id) => {
            const on = p.myMvp === id;
            return (
              <Pressable key={id} onPress={() => p.onVote(id)} accessibilityRole="radio" aria-checked={on} accessibilityLabel={`${p.nameOf(id)} MVP 투표`} style={[styles.mvp, on && { backgroundColor: colors.greenSurface, borderColor: colors.greenDeep }]}>
                <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={18} color={on ? colors.green : colors.textFaint} />
                <Text style={[styles.name, { flex: 1 }]} numberOfLines={1}>{p.nameOf(id)}</Text>
                {count(id) > 0 && <Text style={styles.count}>{count(id)}</Text>}
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={{ gap: 4 }}>
        <Text style={styles.h2}>경기 리포트</Text>
        <Text style={styles.sub}>골 {p.total} · 저장된 쿼터 {p.quarters} · 체크인 {p.checkinCount}명</Text>
        {ranked.length > 0 && (
          <View>
            <View style={[styles.tr, { minHeight: 32 }]}><View style={{ flex: 1 }} />{cell('골')}{cell('도움')}</View>
            {ranked.map(([id, t]) => (
              <View key={id} style={[styles.tr, styles.cellLine]}>
                <Text style={[styles.name, { flex: 1 }]}>{p.nameOf(id)}</Text>
                {cell(t.g > 0 ? `${t.g}` : '-', t.g > 0)}{cell(t.a > 0 ? `${t.a}` : '-', t.a > 0)}
              </View>
            ))}
          </View>
        )}
      </View>

      {p.records.some((r) => r.goals + r.assists + r.mvps > 0) && (
        <View style={{ gap: 4 }}>
          <Text style={styles.h2}>팀 누적 기록</Text>
          {(['goals', 'assists', 'mvps'] as const).map((k, i) => {
            const list = leaderboard(k);
            if (list.length === 0) return null;
            return (
              <View key={k} style={[styles.tr, i > 0 && styles.cellLine]}>
                <Text style={[styles.rankKey, { width: 44 }]}>{k === 'goals' ? '득점' : k === 'assists' ? '도움' : 'MVP'}</Text>
                <Text style={[styles.name, { flex: 1 }]}>{list.map((r) => `${p.nameOf(r.team_member_id)} ${r[k]}`).join(' · ')}</Text>
              </View>
            );
          })}
        </View>
      )}
    </>
  );
}

const styles = StyleSheet.create({
  head: { paddingHorizontal: PAGE, paddingBottom: 14, gap: 12 },
  side: { width: 84, alignItems: 'center', gap: 2 },
  mid: { flex: 1, alignItems: 'center', gap: 2 },
  team: { fontSize: 15, lineHeight: 20, fontWeight: '800' },
  score: { color: colors.text, fontSize: 60, lineHeight: 64, fontWeight: '800', letterSpacing: -2.5, fontVariant: ['tabular-nums'] },
  sideSmall: { color: colors.textStrong, fontSize: 24, lineHeight: 34, fontWeight: '800', letterSpacing: -0.6, fontVariant: ['tabular-nums'] },
  state: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  stateText: { color: colors.green, fontSize: 13.5, fontWeight: '800' },
  badge: { paddingHorizontal: 7, paddingVertical: 2, borderRadius: 999, backgroundColor: colors.green },
  badgeText: { color: colors.bgRoot, fontSize: 12, fontWeight: '800' },
  main: { color: colors.text, fontSize: 38, lineHeight: 46, fontWeight: '800', letterSpacing: -1.4, fontVariant: ['tabular-nums'] },
  sub: { color: colors.textBody, fontSize: 13, lineHeight: 18, fontWeight: '600' },
  track: { height: 6, borderRadius: 3, backgroundColor: colors.greenTrack, overflow: 'hidden' },
  fill: { height: 6, borderRadius: 3, backgroundColor: colors.greenTimer },

  tabs: { flexDirection: 'row', paddingHorizontal: PAGE, borderBottomWidth: 1, borderBottomColor: colors.divider },
  tab: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center' },
  tabText: { color: colors.textMuted, fontSize: 15, fontWeight: '700' },
  tabLine: { position: 'absolute', left: 8, right: 8, bottom: -1, height: 3, borderRadius: 2, backgroundColor: colors.green },

  body: { paddingHorizontal: PAGE, paddingTop: 16, paddingBottom: 20, gap: 22 },
  // 떠 있는 탭바 자리(94)를 바닥에 비워 두어 버튼이 가리지 않는다
  footer: { paddingHorizontal: PAGE, paddingTop: 12, paddingBottom: 94, gap: 10, borderTopWidth: 1, borderTopColor: colors.divider, backgroundColor: colors.bgRoot },
  noteText: { color: colors.textStrong, fontSize: 14, lineHeight: 19, fontWeight: '700', flexShrink: 1 },
  ghost: { flex: 1, height: 50, borderRadius: radius.button, flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.fillSubtle, borderWidth: 1, borderColor: colors.borderControl },
  ghostText: { color: colors.textStrong, fontSize: 15, fontWeight: '800' },
  solid: { backgroundColor: colors.green, borderColor: colors.green },

  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  h2: { color: colors.text, fontSize: 18, lineHeight: 24, fontWeight: '800', letterSpacing: -0.4 },
  count: { color: colors.green, fontSize: 15, fontWeight: '800', fontVariant: ['tabular-nums'] },
  name: { color: colors.textStrong, fontSize: 15, fontWeight: '600', flexShrink: 1 },
  cell: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  cellLine: { borderTopWidth: 1, borderTopColor: colors.divider },
  check: { flex: 1, minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 10 },
  empty: { color: colors.textMuted, fontSize: 14, fontWeight: '600', textAlign: 'center', paddingVertical: 40 },

  mvps: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  mvp: { width: '48.8%', height: 44, paddingHorizontal: 12, borderRadius: 13, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.fillSubtle, borderWidth: 1, borderColor: colors.borderControl },
  lead: { color: colors.gold, fontSize: 13.5, fontWeight: '800' },
  tr: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 },
  num: { width: 44, textAlign: 'center', color: colors.textFaint, fontSize: 14.5, fontWeight: '700', fontVariant: ['tabular-nums'] },
  rankKey: { color: colors.textFaint, fontSize: 13.5, fontWeight: '800' },

  errorText: { color: colors.danger, fontSize: 13, textAlign: 'center' },
  notice: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 8, borderTopWidth: 1, borderBottomWidth: 1, borderColor: tones.amber.line },
  noticeText: { flex: 1, color: colors.textStrong, fontSize: 13, fontWeight: '600' },
  noticeAction: { color: tones.amber.fg, fontSize: 13, fontWeight: '800', paddingVertical: 13 },
});
