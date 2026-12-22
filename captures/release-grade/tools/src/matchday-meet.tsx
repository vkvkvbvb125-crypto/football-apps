    // G: 팀은 글자(A팀·B팀)로만 구분, 색은 흰색. 초록이 '팀 A 색'으로 읽히면 행동·선택 신호가 흐려진다
    const tint = (s: string, i: number) => (G ? colors.textStrong : s === OPP ? colors.blue : TEAM[i % TEAM.length]);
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

    const lastGoal = goals[goals.length - 1];
    const quarterCtl = (timer: TimerSlots | null) => (
      phase === 'day' && isAdmin && (
                  <View style={{ gap: M.s }}>
                    <View style={{ flexDirection: 'row', gap: M.s }}>
                      <Pressable onPress={() => rec.endQuarter(quarter)} style={styles.ghost} accessibilityRole="button"><Text style={styles.ghostText}>{quarter}쿼터 종료</Text></Pressable>
                      <Pressable onPress={() => updateMatchStatus(match.id, 'completed')} style={styles.ghost} accessibilityRole="button">
                        <Ionicons name="flag-outline" size={20} color={colors.textStrong} />
                        <Text style={styles.ghostText}>경기 종료</Text>
                      </Pressable>
                    </View>
                    <View style={styles.between}><Text style={styles.cap}>쿼터 길이</Text><View style={{ flexDirection: 'row', gap: M.s }}>{timer?.length}{timer?.reset}</View></View>
                  </View>
                )
    );
    const ppl = (ids: string[]) => ids.map((id) => ({ id, name: nameOf(id) }));
    const sidePpl = (x: string) => players.filter((p) => p.side === x);
    const screen = (timer: TimerSlots | null) => {
      const footer =
        tab === 'split' ? (isAdmin && splitMatch ? <SplitBar match={splitMatch} /> : null)
        : tab === 'record' && phase === 'day' ? (isAdmin && timer ? (
          <GoalPad
            sides={sides} players={players} opponentName={match.opponent_name} nameOf={nameOf}
            onGoal={(g) => rec.addGoal({ ...g, quarter })}
            onTag={(g) => { const last = useMatchdayStore.getState().goals.at(-1); if (last) rec.removeGoal(last.id); rec.addGoal({ ...g, quarter }); }}
            onUndo={lastGoal ? () => rec.removeGoal(lastGoal.id) : null}
            controls={timer.controls}
          />
        ) : null)
        : tab === 'result' && phase === 'post' ? (
          <View style={{ flexDirection: 'row', gap: M.s }}>
            {isAdmin && match.status !== 'completed' && (
              <Pressable onPress={() => updateMatchStatus(match.id, 'completed')} style={styles.ghost}><Text style={styles.ghostText}>경기 종료 처리</Text></Pressable>
            )}
            <Pressable onPress={() => navigation.navigate('Settlement')} style={styles.ghost}>
              <Ionicons name="card-outline" size={20} color={colors.textStrong} />
              <Text style={styles.ghostText}>정산 화면으로</Text>
            </Pressable>
          </View>
        )
        : tab === 'attend' && phase === 'pre' && !voteClosed ? (
          <MeetVote myVote={myVote} attendLabel={attendButtonLabel(cap, myVote)} onVote={(st) => voteWithToast(match.id, st)} />
        )
        : tab === 'attend' && action === 'checkin' && me ? (
          <Pressable onPress={() => rec.toggleCheckin(me)} style={[styles.ghost, styles.solid]}><Text style={[styles.ghostText, { color: colors.bgRoot }]}>체크인</Text></Pressable>
        ) : null;
      // 고정줄 위 한 줄 안내: 왼쪽 할 일, 오른쪽 기한
      const note: [string, string] | null =
        tab === 'attend' && phase === 'pre' && !voteClosed ? [myVote ? actionSub.wait : '이번 경기 올 거야?', match.vote_deadline ? `투표 마감 ${ddayLabel(match.vote_deadline)}` : '']
        : tab === 'result' && phase === 'post' ? [settlement
            ? `${settlement.status === 'done' ? '정산 완료' : '정산 진행 중'} · 1인 ${settlement.perPerson.toLocaleString()}원 · 미납 ${settlement.shares.filter((x) => !x.paid).length}명`
            : isAdmin ? '아직 정산이 없어요 · 확정 참석자 기준으로 만들어요' : '총무가 정산을 만들면 알려드릴게요', '']
        : null;

      // 움직임 시안(MO) 경기 당일: 점수판을 스크롤 안으로 넣고, 지나가면 점수·타이머 요약 줄이 위에 남는다
      const flow = MO && phase === 'day';
      const head = (
        <>
          {/* 위는 보기: 점수(72) > 타이머(36) > 나머지(17·14). 장식 없음 */}
          {phase === 'pre' && L ? (
            <View style={[styles.head, { gap: T.s }]}>
              <Text style={styles.cap}>{ddayLabel(match.match_date)} · {dateLabel} · {matchTypeChip(match).label}{weather ? ` · ${weather}` : ''}</Text>
              <Text style={styles.lTitle}>{timeLabel}</Text>
              <Text style={styles.body} numberOfLines={1}>{match.location ?? '장소 미정'}</Text>
              <View style={[styles.between, { alignItems: 'baseline', marginTop: T.s }]}>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: T.s }}>
                  <Text style={styles.lTitle}>{cap.attendCount}</Text>
                  <Text style={styles.body}>/ {capacity}명 확정</Text>
                </View>
                <Text style={styles.cap}>대기 {cap.waitlist.length} · 불참 {cap.absentCount} · 미응답 {cap.pendingCount}</Text>
              </View>
              <View style={styles.lTrack}><View style={[styles.lFill, { width: `${Math.min(1, cap.attendCount / Math.max(1, capacity)) * 100}%` }]} /></View>
            </View>
          ) : phase !== 'pre' && L ? (
            <View style={[styles.head, { gap: 0 }]}>
              <View style={styles.between}>
                {[0, 1].map((slot) => <Text key={slot} style={[styles.lTeam, slot === 1 && { textAlign: 'right' }]} numberOfLines={1}>{labels[slot]}</Text>)}
              </View>
              <View style={{ flexDirection: 'row' }} accessibilityLabel={`점수 ${labels[0]} ${score[sides[0]] ?? 0} 대 ${labels[1]} ${score[sides[1]] ?? 0}`}>
                {[0, 1].map((slot) => {
                  const v = score[sides[slot]] ?? 0;
                  const fs = (phase === 'day' ? T.score : T.scorePost) * (v >= 10 ? 0.6 : 1);
                  return (
                    <View key={slot} style={{ flex: 1, alignItems: slot === 0 ? 'flex-start' : 'flex-end' }}>
                      <GoalScore value={v} color={colors.textStrong} style={[styles.lScore, { fontSize: fs, lineHeight: Math.round(fs * 1.02) }]} />
                    </View>
                  );
                })}
              </View>
              {phase === 'day' && timer ? (
                <View style={{ gap: T.s }}>
                  <View style={[styles.between, { alignItems: 'baseline' }]}>
                    <Text style={styles.lTitle}>{timer.clock}</Text>
                    <Text style={styles.cap}>{timer.state} · {timer.caption.replace(/ · .*/, '')}</Text>
                  </View>
                  <View style={styles.lTrack}><View style={[styles.lFill, { width: `${timer.progress * 100}%` }]} /></View>
                </View>
              ) : (
                <View style={[styles.between, { alignItems: 'baseline' }]}>
                  <Text style={[styles.body, { color: colors.text, fontWeight: '800' }]} numberOfLines={1}>{result}</Text>
                  <Text style={styles.cap} numberOfLines={1}>{dateLabel} {timeLabel}</Text>
                </View>
              )}
            </View>
          ) : phase === 'pre' ? (
            R ? (
            <View style={[styles.head, styles.headCard]}>
              <View style={styles.between}>
                <View style={{ flex: 1, gap: 4 }}>
                  <Text style={styles.cap}>{ddayLabel(match.match_date)} · {dateLabel}</Text>
                  <Text style={styles.big}>{timeLabel}</Text>
                  <Text style={styles.body} numberOfLines={1}>{match.location ?? '장소 미정'}</Text>
                  <Text style={styles.cap}>{matchTypeChip(match).label}{weather ? ` · ${weather}` : ''}</Text>
                </View>
                <Ring value={cap.attendCount / Math.max(1, capacity)} size={96} stroke={9}>
                  <Text style={styles.ringNum}>{cap.attendCount}</Text>
                  <Text style={styles.ringCap}>/ {capacity}명</Text>
                </Ring>
              </View>
              <View style={styles.between}>
                <FaceStack people={ppl(cap.confirmed)} max={6} size={32} ring={colors.modalRaised} />
                <Text style={styles.cap}>대기 {cap.waitlist.length} · 불참 {cap.absentCount}</Text>
              </View>
            </View>
            ) : <View style={styles.head}>
              <Text style={[styles.cap, !G && { color: colors.green }]}>{ddayLabel(match.match_date)} · {dateLabel}</Text>
              <Text style={styles.big}>{timeLabel}</Text>
              <Text style={styles.body}>{match.location ?? '장소 미정'}</Text>
              <Text style={styles.cap}>{matchTypeChip(match).label}{weather ? ` · ${weather}` : ''}</Text>
            </View>
          ) : (
            <View style={[styles.head, R && styles.headCard]}>
              <View style={styles.between}>
                {[0, 1].map((slot) => <Text key={slot} style={[styles.team, { color: tint(sides[slot], slot) }]} numberOfLines={1}>{labels[slot]}</Text>)}
              </View>
              {R && (
                <View style={styles.between}>
                  {[0, 1].map((slot) => <View key={slot} style={{ width: 104, alignItems: 'center' }}><FaceStack people={sidePpl(sides[slot])} max={2} size={26} ring={colors.modalRaised} /></View>)}
                </View>
              )}
              <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                {[0, 2, 1].map((slot) => slot === 2 ? (
                  <View key="mid" style={styles.mid}>
                    {phase === 'day' ? <Text style={styles.big}>{timer?.clock}</Text> : <Text style={[styles.body, { color: G ? colors.text : colors.green, fontWeight: '800' }]} numberOfLines={1}>{result}</Text>}
                    <Text style={styles.cap}>{phase === 'day' ? timer?.state : '경기 종료'}</Text>
                  </View>
                ) : (
                  <View key={slot} style={styles.side}>
                    <GoalScore value={score[sides[slot]] ?? 0} color={tint(sides[slot], slot)} style={styles.score} />
                  </View>
                ))}
              </View>
              {phase === 'day' && timer ? (
                <View style={{ gap: M.s }}>
                  <View style={styles.track}><View style={[styles.fill, { width: `${timer.progress * 100}%` }]} /></View>
                  <Text style={[styles.cap, { textAlign: 'center' }]}>{timer.caption}</Text>
                </View>
              ) : <Text style={[styles.cap, { textAlign: 'center' }]}>{dateLabel} {timeLabel} · {match.location ?? '장소 미정'}</Text>}
            </View>
          )}
        </>
      );
      const tabsRow = (
          <View style={[styles.tabs, G && styles.tabsLine]} accessibilityRole="tablist" accessibilityLabel="경기 메뉴">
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
      );

      return (
        <>
          {!flow && head}
          {!flow && tabsRow}
          <View style={{ flex: 1 }}>
          <ScrollView key={tab} style={{ flex: 1 }} scrollEventThrottle={16} onScroll={flow ? (e) => setStuck(e.nativeEvent.contentOffset.y > pinAt) : undefined} contentContainerStyle={[styles.scroll, flow && { paddingTop: 0 }, !footer && { paddingBottom: size.tabBarClearance }]} showsVerticalScrollIndicator={false}>
            {flow && (
              <Rise i={0} style={{ marginHorizontal: -M.m }} onLayout={(e) => setPinAt(e.nativeEvent.layout.height - 56)}>
                {head}
                {tabsRow}
              </Rise>
            )}
            {rec.available === false && (
              <View style={styles.notice}>
                <Ionicons name="cloud-offline-outline" size={20} color={colors.textStrong} />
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
                {!R && !L && <Count n={cap.attendCount} cap={capacity} unit="확정" rest={[['대기', cap.waitlist.length], ['불참', cap.absentCount], ['미응답', cap.pendingCount]]} />}
                <View style={[{ gap: M.s }, R && styles.block]}>
                  <View style={styles.between}><Text style={styles.h2}>참석 명단</Text>{(R || L) && <Text style={styles.cap}>확정 {cap.confirmed.length}명 · 미응답 {cap.pendingCount}</Text>}</View>
                  <Grid ids={cap.confirmed} render={(id) => <>{(R || L) && <Face id={id} name={nameOf(id)} size={30} />}<Text style={styles.name} numberOfLines={1}>{nameOf(id)}</Text></>} />
                </View>
                {cap.waitlist.length > 0 && (
                  <View style={[{ gap: M.s }, R && styles.block]}>
                    <Text style={styles.h2}>대기</Text>
                    <Grid ids={cap.waitlist} render={(id, i) => <><Text style={styles.rankKey}>{i + 1}</Text><Text style={styles.name} numberOfLines={1}>{nameOf(id)}</Text></>} />
                  </View>
                )}
              </>
            )}

            {tab === 'attend' && phase === 'day' && (
              <>
                <Count n={arrived} cap={cap.confirmed.length} unit="체크인" rest={[['대기', cap.waitlist.length], ['불참', cap.absentCount]]} />
                <Grid ids={cap.confirmed} render={(id) => {
                  const on = checkedIn.has(id);
                  return (
                    <Pressable disabled={!(isAdmin || id === me)} onPress={() => rec.toggleCheckin(id)} accessibilityRole="checkbox" aria-checked={on} accessibilityLabel={`${nameOf(id)} 체크인`} style={styles.check}>
                      <Ionicons name={on ? 'checkmark-circle' : 'ellipse-outline'} size={24} color={on ? colors.green : colors.textMuted} />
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
                {/* 종료·초기화는 득점 버튼(하단)과 화면 반대쪽 끝에 둔다 */}
                {!R && !L && quarterCtl(timer)}
                <Rise i={1} style={[{ gap: M.s }, R && styles.block]}>
                  <View style={styles.between}><Text style={styles.h2}>득점 기록</Text><Text style={styles.cap}>{R || L ? `골 ${goals.length} · 최근 골이 위` : '최근 골이 위'}</Text></View>
                  {goals.length === 0 && <Text style={styles.cap}>기록된 골이 없어요</Text>}
                  <GoalLog sides={sides} goals={goals} opponentName={match.opponent_name} nameOf={nameOf} />
                </Rise>
                {(R || L) && <Rise i={2}>{quarterCtl(timer)}</Rise>}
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
          {flow && timer && (
            <Pin show={stuck} label="점수·타이머 요약">
              <Text style={[styles.pinTeam, { textAlign: 'right' }]} numberOfLines={1}>{labels[0]}</Text>
              <Text style={styles.pinScore}>{score[sides[0]] ?? 0} : {score[sides[1]] ?? 0}</Text>
              <Text style={styles.pinTeam} numberOfLines={1}>{labels[1]}</Text>
              <View style={{ alignItems: 'flex-end' }}>
                <Text style={styles.pinClock}>{timer.clock}</Text>
                <Text style={styles.cap}>{timer.state}</Text>
              </View>
            </Pin>
          )}
          </View>

          {!!footer && (
            <Rise i={2} style={styles.footer}>
              {note && <View style={styles.between}><Text style={styles.noteText}>{note[0]}</Text>{!!note[1] && <Text style={styles.sub}>{note[1]}</Text>}</View>}
              {footer}
            </Rise>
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

/** 인원: 숫자(36) + 막대 + 나머지 한 줄(14) */
function Count({ n, cap, unit, rest }: { n: number; cap: number; unit: string; rest: [string, number][] }) {
  return (
    <View style={{ gap: M.s }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: M.s }}>
        <Text style={styles.big}>{n}</Text>
        <Text style={styles.body}>/ {cap}명 {unit}</Text>
      </View>
      <View style={styles.track}><View style={[styles.fill, { width: `${Math.min(1, n / Math.max(1, cap)) * 100}%` }]} /></View>
      <Text style={styles.cap}>{rest.map(([k, v]) => `${k} ${v}`).join(' · ')}</Text>
    </View>
  );
}

/** 두 열 명단 */
function Grid({ ids, render }: { ids: string[]; render: (id: string, i: number) => React.ReactNode }) {
  const half = Math.ceil(ids.length / 2);
  return (
    <View style={{ flexDirection: 'row', columnGap: M.m }}>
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
      <View style={[{ gap: M.m }, R && styles.block]}>
        <View style={{ gap: M.s }}>
          <View style={styles.between}>
            <Text style={styles.h2}>{p.title}</Text>
            <Text style={styles.count}>{p.mvpVotes.length}표</Text>
          </View>
          <View style={styles.between}>
            <Text style={styles.sub}>{p.sub}</Text>
            {winners.length > 0 && <Text style={styles.lead}>{winners.map(p.nameOf).join(', ')} {winners.length > 1 ? '공동 선두' : '선두'}</Text>}
          </View>
        </View>
        <View style={styles.mvps}>
          {p.candidates.map((id) => {
            const on = p.myMvp === id;
            return (
              <Pressable key={id} onPress={() => p.onVote(id)} accessibilityRole="radio" aria-checked={on} accessibilityLabel={`${p.nameOf(id)} MVP 투표`} style={[styles.mvp, (R || L) && styles.mvpR, L && styles.lBtn, on && { backgroundColor: colors.green }]}>
                {R || L ? <Face id={id} name={p.nameOf(id)} size={30} ring={on ? colors.green : colors.neutralFill} /> : <Ionicons name={on ? 'radio-button-on' : 'radio-button-off'} size={20} color={on ? colors.bgRoot : colors.textMuted} />}
                <Text style={[styles.name, { flex: 1 }, on && { color: colors.bgRoot }]} numberOfLines={1}>{p.nameOf(id)}</Text>
                {count(id) > 0 && <Text style={[styles.count, on && { color: colors.bgRoot }]}>{count(id)}표</Text>}
              </Pressable>
            );
          })}
        </View>
      </View>

      <View style={[{ gap: M.s }, R && styles.block]}>
        <Text style={styles.h2}>경기 리포트</Text>
        <Text style={styles.sub}>골 {p.total} · 저장된 쿼터 {p.quarters} · 체크인 {p.checkinCount}명</Text>
        {ranked.length > 0 && (
          <View>
            <View style={[styles.tr, { minHeight: 32 }]}><View style={{ flex: 1 }} />{cell('골')}{cell('도움')}</View>
            {ranked.map(([id, t]) => (
              <View key={id} style={[styles.tr, styles.cellLine]}>
                {(R || L) && <Face id={id} name={p.nameOf(id)} size={28} ring={L ? colors.bgRoot : undefined} />}
                <Text style={[styles.name, { flex: 1 }]}>{p.nameOf(id)}</Text>
                {cell(t.g > 0 ? `${t.g}` : '-', t.g > 0)}{cell(t.a > 0 ? `${t.a}` : '-', t.a > 0)}
              </View>
            ))}
          </View>
        )}
      </View>

      {p.records.some((r) => r.goals + r.assists + r.mvps > 0) && (
        <View style={[{ gap: M.s }, R && styles.block]}>
          <Text style={styles.h2}>팀 누적 기록</Text>
          {(['goals', 'assists', 'mvps'] as const).map((k, i) => {
            const list = leaderboard(k);
            if (list.length === 0) return null;
            return (
              <View key={k} style={[styles.tr, i > 0 && styles.cellLine]}>
                <Text style={[styles.rankKey, { width: 48 }]}>{k === 'goals' ? '득점' : k === 'assists' ? '도움' : 'MVP'}</Text>
                <Text style={[styles.name, { flex: 1 }]}>{list.map((r) => `${p.nameOf(r.team_member_id)} ${r[k]}`).join(' · ')}</Text>
              </View>
            );
          })}
        </View>
      )}
    </>
  );
}

// 간격 8·16·32, 글자 14·17·36·72 만 쓴다
const styles = StyleSheet.create({
  head: { paddingHorizontal: M.m, paddingBottom: M.m, gap: M.s, alignItems: 'stretch' },
  side: { width: 104, alignItems: 'center' },
  mid: { flex: 1, alignItems: 'center', gap: M.s },
  team: { fontSize: M.body, lineHeight: 24, fontWeight: '800', width: 104, textAlign: 'center' },
  score: { color: colors.text, fontSize: M.score, lineHeight: G ? 104 : 80, fontWeight: '800', letterSpacing: -2, fontVariant: ['tabular-nums'] },
  big: { color: colors.text, fontSize: L ? T.title : M.big, lineHeight: L ? T.titleLh : 44, fontWeight: '800', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  body: { color: colors.textBody, fontSize: M.body, lineHeight: 24, fontWeight: '600' },
  cap: { color: colors.textMuted, fontSize: M.cap, lineHeight: 20, fontWeight: '600' },
  sub: { color: colors.textMuted, fontSize: M.cap, lineHeight: 20, fontWeight: '600' },
  track: { height: G ? 4 : 8, borderRadius: G ? 0 : 4, backgroundColor: G ? colors.neutralFill : colors.greenTrack, overflow: 'hidden' },
  fill: { height: G ? 4 : 8, borderRadius: G ? 0 : 4, backgroundColor: G ? colors.textBody : colors.greenTimer },

  tabs: { flexDirection: 'row', paddingHorizontal: M.m },
  tab: { flex: 1, height: 48, alignItems: 'center', justifyContent: 'center' },
  tabText: { color: colors.textMuted, fontSize: M.body, fontWeight: '700' },
  tabLine: { position: 'absolute', left: M.s, right: M.s, bottom: 0, height: L ? 2 : G ? 3 : 4, borderRadius: G ? 0 : 2, backgroundColor: colors.green },
  tabsLine: { borderBottomWidth: 1, borderBottomColor: colors.divider },

  scroll: { paddingHorizontal: M.m, paddingTop: M.m, paddingBottom: M.l, gap: M.l },
  // 떠 있는 탭바 자리(94)를 바닥에 비워 두어 버튼이 가리지 않는다
  footer: { paddingHorizontal: M.m, paddingTop: M.m, paddingBottom: 94, gap: M.s, backgroundColor: colors.bgRoot },
  noteText: { color: colors.textStrong, fontSize: M.body, lineHeight: 24, fontWeight: '700', flexShrink: 1 },
  ghost: { flex: 1, minHeight: L ? T.btn : 48, paddingHorizontal: M.m, borderRadius: L ? T.r : M.r, flexDirection: 'row', gap: M.s, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.neutralFill },
  ghostText: { color: colors.textStrong, fontSize: M.body, fontWeight: '700' },
  solid: { backgroundColor: colors.green },

  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: M.s },
  h2: { color: colors.text, fontSize: M.body, lineHeight: 24, fontWeight: '800' },
  count: { color: G ? colors.textStrong : colors.green, fontSize: M.body, fontWeight: '800', fontVariant: ['tabular-nums'] },
  name: { color: colors.textStrong, fontSize: M.body, fontWeight: '600', flexShrink: 1 },
  cell: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: M.s },
  cellLine: { borderTopWidth: 1, borderTopColor: colors.divider },
  check: { flex: 1, minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: M.s },
  empty: { color: colors.textMuted, fontSize: M.cap, fontWeight: '600', textAlign: 'center', paddingVertical: M.l },

  mvps: { flexDirection: 'row', flexWrap: 'wrap', gap: M.s },
  mvp: { flexGrow: 1, flexBasis: '40%', minHeight: 48, paddingHorizontal: M.m, borderRadius: M.r, flexDirection: 'row', alignItems: 'center', gap: M.s, backgroundColor: M.raised },
  lead: { color: colors.textStrong, fontSize: M.cap, fontWeight: '800' },
  tr: { flexDirection: 'row', alignItems: 'center', gap: M.s, minHeight: 48 },
  num: { width: 48, textAlign: 'center', color: colors.textMuted, fontSize: M.body, fontWeight: '700', fontVariant: ['tabular-nums'] },
  rankKey: { color: colors.textMuted, fontSize: M.cap, fontWeight: '800' },

  // R: 카드 덩어리 (테두리 없이 면 밝기). 점수판·경기 머리 = modalRaised, 목록 = card
  headCard: { marginHorizontal: M.m, marginBottom: M.s, paddingTop: 12, paddingBottom: 12, paddingHorizontal: 12, borderRadius: M.card, backgroundColor: colors.modalRaised },
  block: { padding: M.m, borderRadius: M.card, backgroundColor: colors.card },
  mvpR: { paddingHorizontal: M.s, backgroundColor: colors.neutralFill },
  pinTeam: { flex: 1, color: colors.textStrong, fontSize: M.body, fontWeight: '800' },
  pinScore: { color: colors.text, fontSize: L ? T.title : 24, lineHeight: L ? T.titleLh : 32, fontWeight: '800', fontVariant: ['tabular-nums'], paddingHorizontal: M.s },
  pinClock: { color: colors.text, fontSize: M.body, fontWeight: '800', fontVariant: ['tabular-nums'] },
  ringNum: { color: colors.text, fontSize: M.big, lineHeight: 40, fontWeight: '800', letterSpacing: -1, fontVariant: ['tabular-nums'] },
  ringCap: { color: colors.textBody, fontSize: M.cap, lineHeight: 18, fontWeight: '700' },
  // L: 출시 수준 시안 (글자 40·17·14, 점수 숫자 200/128, 버튼 56·모서리 12, 진행 막대 2)
  lTitle: { color: colors.text, fontSize: T.title, lineHeight: T.titleLh, fontWeight: '800', letterSpacing: -1.2, fontVariant: ['tabular-nums'] },
  lTeam: { flex: 1, color: colors.textStrong, fontSize: T.body, lineHeight: T.bodyLh, fontWeight: '700' },
  lScore: { color: colors.text, fontWeight: '800', letterSpacing: -8, fontVariant: ['tabular-nums'] },
  lTrack: { height: 2, backgroundColor: colors.neutralFill, overflow: 'hidden' },
  lFill: { height: 2, backgroundColor: colors.textStrong },
  lBtn: { minHeight: T.btn, borderRadius: T.r },
  errorText: { color: colors.danger, fontSize: M.cap, textAlign: 'center' },
  notice: { flexDirection: 'row', alignItems: 'center', gap: M.s, paddingVertical: M.s },
  noticeText: { flex: 1, color: colors.textStrong, fontSize: M.cap, fontWeight: '600' },
  noticeAction: { color: colors.textStrong, fontSize: M.cap, fontWeight: '800', paddingVertical: M.m },
});
