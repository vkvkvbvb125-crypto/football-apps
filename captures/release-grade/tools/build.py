# 출시 수준 시안: ?v=rich = 풍성한 배치 시안(기준, 전), ?v=rel = 이번 시안(후).
# 원본 화면 사본(home=origin/master, matchday=origin/feature/planet-matchday)에 시안을 끼운다. ?v=after 일 때만 시안이 보인다.
import re,shutil,pathlib,subprocess
S=pathlib.Path(__file__).parent; R=S
def git(ref,p): return subprocess.check_output(['git','show',f'{ref}:{p}'],cwd=R).decode()
def sub(s,a,b,n=1):
    assert s.count(a)>=1,(a,s.count(a)); return s.replace(a,b) if n==0 else s.replace(a,b,n)
for t,ref in (('home','981c1fb'),('matchday','f382117')):
    d=R/t; (d/'src/mock').mkdir(exist_ok=True)
    shutil.copy(S/'src/ui.tsx',d/'src/mock/ui.tsx')
    shutil.copy(S/'src/metro.config.js',d/'metro.config.js')
    # 날씨는 서버 대신 샘플 값 (전후 동일)
    p='src/features/attendance/services/weatherService.ts'; s=git(ref,p)
    s=sub(s,'export function fetchMatchWeather','export function realFetchMatchWeather')
    s+="\nexport const fetchMatchWeather = async (..._: unknown[]) => ({ available: true, range: 'short', temperature: 4, sky: '1', precipitationType: '0' }) as any;\n"
    (d/p).write_text(s,encoding='utf8')
    # 시안에서만: 상단 제목 축소, 탭바 유리 방울 대신 납작한 알약
    p='src/components/TabHeader.tsx'; s=git(ref,p)
    s=sub(s,"import { colors, shadow } from '../theme';","import { colors, shadow } from '../theme';\nimport { AFTER, MEET, G, L } from '../mock/ui';\nimport { PlanetStill } from './PlanetStill';")
    s=sub(s,'style={styles.titleRow}',"style={[styles.titleRow, AFTER && { flexDirection: 'row', alignItems: 'baseline', gap: 8 }]}")
    s=sub(s,'<View style={styles.wrap}>',"<View style={[styles.wrap, AFTER && { paddingTop: 4, paddingBottom: 8 }, MEET && { paddingHorizontal: 16, paddingTop: 8, paddingBottom: 8, gap: 8 }]}>")
    s=sub(s,'style={styles.team}','style={[styles.team, MEET && { fontSize: 14 }]}')
    s=sub(s,'style={styles.bell}','style={[styles.bell, MEET && { width: 48, height: 48, borderRadius: 24 }, G && { backgroundColor: colors.card }]}')
    s=sub(s,'style={styles.title}','style={[styles.title, AFTER && { fontSize: 20 }, MEET && { fontSize: 17 }]}')
    # L: 행성은 상단 로고 자리에 작게만(24)
    s=sub(s,'<Text style={[styles.title,','{L && <PlanetStill size={24} style={{ alignSelf: \'center\' }} />}\n        <Text style={[styles.title,')
    (d/p).write_text(s,encoding='utf8')
    p='src/navigation/MainTabNavigator.tsx'; s=git(ref,p)
    s=sub(s,"import { colors, alpha } from '../theme';","import { colors, alpha } from '../theme';\nimport { AFTER, MEET, L } from '../mock/ui';")
    s=sub(s,"style={[styles.bubble, webBlur, {","style={[styles.bubble, webBlur, AFTER && { top: 7, height: 46 }, L && { borderWidth: 0, backgroundColor: colors.neutralFill }, {")
    # L: 하단 네비게이션은 그대로 두고 유리 느낌(블러·무지갯빛·하이라이트 테두리·그림자)만 걷어 낸다 — card 단색 면
    s=sub(s,"<View pointerEvents=\"none\" style={styles.barGlass}>","<View pointerEvents=\"none\" style={[styles.barGlass, L && { borderWidth: 0, backgroundColor: colors.card }]}>\n        {!L && <>")
    s=sub(s,"          style={StyleSheet.absoluteFill}\n        />\n      </View>","          style={StyleSheet.absoluteFill}\n        />\n        </>}\n      </View>")
    s=sub(s,"          <LinearGradient\n            colors={['rgba(255,255,255,0.20)'","          {!L && <LinearGradient\n            colors={['rgba(255,255,255,0.20)'")
    s=sub(s,"            style={StyleSheet.absoluteFill}\n          />\n        </Animated.View>","            style={StyleSheet.absoluteFill}\n          />}\n        </Animated.View>")
    s=sub(s,"style={[styles.bar, {","style={[styles.bar, L && { shadowOpacity: 0 }, {")
    if t=='home':
        s=sub(s,"import { HomeScreen } from '../features/home/screens/HomeScreen';","import { HomeScreen as Before } from '../features/home/screens/HomeScreen';\nimport { HomeSplit } from '../features/home/screens/HomeSplit';\nimport { HomeMeet } from '../features/home/screens/HomeMeet';\nconst HomeScreen = MEET ? HomeMeet : AFTER ? HomeSplit : Before;")
    else:
        s=sub(s,"import { MatchdayScreen } from '../features/matchday/screens/MatchdayScreen';","import { MatchdayScreen as Before } from '../features/matchday/screens/MatchdayScreen';\nimport { MatchdaySplit } from '../features/matchday/screens/MatchdaySplit';\nimport { MatchdayMeet } from '../features/matchday/screens/MatchdayMeet';\nconst MatchdayScreen = MEET ? MatchdayMeet : AFTER ? MatchdaySplit : Before;")
    (d/p).write_text(s,encoding='utf8')
    s=(d/'package.json').read_text(encoding='utf8'); s=re.sub(r'"main": "[^"]+"','"main": "preview.tsx"',s); (d/'package.json').write_text(s,encoding='utf8')
    if t=='home': shutil.copy(S/'src/home-preview.tsx',d/'preview.tsx')
    else:
        s=git(ref,'scripts/matchday-preview/index.tsx').replace("'../../src/","'./src/")
        s=sub(s,"confirmed.slice(0, phase === 'day' ? 7 : 10).filter((id) => phase === 'post' || id !== 'm1')","confirmed.slice(0, phase === 'day' ? 9 : 10)")
        s=sub(s,'latitude: null, longitude: null,\n','latitude: 37.5, longitude: 127,\n')
        (d/'preview.tsx').write_text(s,encoding='utf8')
# 홈: 로직은 master 그대로, 그리는 부분만 교체
H=git('981c1fb','src/features/home/screens/HomeScreen.tsx'); H=H[:H.index('  const voteRow = next ? (')]
for name,view in (('HomeSplit','home-view'),('HomeMeet','home-meet')):
    s=sub(H,'export function HomeScreen','export function '+name)
    s=sub(s,"import { useEffect","import { Rule, Faces, SplitVote, AttendSummary, PAGE, MeetVote, M, G, R, L, T, Face, FaceStack, Ring, Glow, MO, Rise, Pin } from '../../../mock/ui';\nimport { useEffect")
    v=(S/f'src/{view}.tsx').read_text(encoding='utf8')
    if name=='HomeMeet': v=sub(v,'  // R 풍성한 배치 시안',(S/'src/home-rel.tsx').read_text(encoding='utf8')+'  // R 풍성한 배치 시안')
    (R/f'home/src/features/home/screens/{name}.tsx').write_text(s+v,encoding='utf8')
# 매치데이: 상태·판정 로직은 그대로, 그리는 부분만 교체
MD=git('f382117','src/features/matchday/screens/MatchdayScreen.tsx'); MD=MD[:MD.index('    return (\n      <View style={styles.stack}>')]
for name,view,timer,goal in (('MatchdaySplit','matchday-view','TimerSplit','GoalSplit'),('MatchdayMeet','matchday-meet','TimerMeet','GoalMeet')):
  s=sub(MD,'export function MatchdayScreen','export function '+name)
  s=sub(s,'  const rec = useMatchdayStore();','  const rec = useMatchdayStore();\n  const [picked, setPicked] = useState<Tab | null>(null);\n  const [splitId, setSplitId] = useState<string | null>(null);\n  const [stuck, setStuck] = useState(false);\n  const [pinAt, setPinAt] = useState(9999);')
  s=sub(s,"import { useEffect",f"import {{ SplitVote, AttendSummary, PAGE, TEAM, MeetVote, M, G, R, L, T, Face, FaceStack, Ring, MO, Rise, Pin }} from '../../../mock/ui';\nimport {{ GoalScore }} from '../components/GoalScore';\nimport {{ {timer} as TimerSplit, type TimerSlots }} from '../components/{timer}';\nimport {{ DatePills, SplitBar, TeamSplit }} from '../components/TeamSplit';\nimport {{ GoalLog, GoalPad }} from '../components/{goal}';\nimport {{ useEffect")
  (R/f'matchday/src/features/matchday/screens/{name}.tsx').write_text(s+(S/f'src/{view}.tsx').read_text(encoding='utf8'),encoding='utf8')
# 타이머: 계산·알림·호루라기 로직 그대로
T=git('f382117','src/features/timer/components/TimerPanel.tsx'); T=T[:T.index('  return (\n    <View style={styles.content}>')]
for name,view in (('TimerSplit','timer-view'),('TimerMeet','timer-meet')):
  s=sub(T,'export function TimerPanel','export function '+name)
  s=sub(s,'  scoreA: number;\n  scoreB: number;\n  onPressScore: () => void;\n  isAdmin: boolean;\n}','  render: (t: TimerSlots) => React.ReactNode;\n}')
  s=sub(s,"import { useEffect","import { M, L } from '../../../mock/ui';\nimport { useEffect")
  s=sub(s,'  scoreA,\n  scoreB,\n  onPressScore,\n  isAdmin,\n}: Props','  render,\n}: Props')
  (R/f'matchday/src/features/matchday/components/{name}.tsx').write_text(s+(S/f'src/{view}.tsx').read_text(encoding='utf8'),encoding='utf8')
# G: 화면 배경 초록 그라데이션 대신 거의 검정 단색(bgRoot)
for t,ref in (('home','981c1fb'),('matchday','f382117')):
    p=R/t/'src/components/ScreenGradient.tsx'; s=git(ref,'src/components/ScreenGradient.tsx')
    s=sub(s,"import { colors } from '../theme';","import { colors } from '../theme';\nimport { G, R } from '../mock/ui';")
    s=sub(s,'<ScreenBackground />','{(!G || R) && <ScreenBackground />}')
    p.write_text(s,encoding='utf8')
for f in ('TeamSplit','GoalSplit','GoalMeet'): shutil.copy(S/f'src/{f}.tsx',R/f'matchday/src/features/matchday/components/{f}.tsx')
# L: 골 표시 — '골!' 글자(약 1초)를 없애고 숫자만 240ms 살짝(1.06배) 튄다. 화면 읽기는 숫자에 알림 영역을 붙인다
p='src/features/matchday/components/GoalScore.tsx'; s=git('f382117',p)
s=sub(s,"import { Text } from '../../../components/nativeText';","import { Text } from '../../../components/nativeText';\nimport { L } from '../../../mock/ui';")
s=sub(s,"Animated.timing(pop, { toValue: 1, duration: 1000,","Animated.timing(pop, { toValue: 1, duration: L ? 240 : 1000,")
s=sub(s,"transform: [{ scale: pop.interpolate({ inputRange: [0, 0.12, 0.24, 1], outputRange: [1, 1.2, 1, 1] }) }]","transform: [{ scale: L ? pop.interpolate({ inputRange: [0, 0.4, 1], outputRange: [1, 1.06, 1] }) : pop.interpolate({ inputRange: [0, 0.12, 0.24, 1], outputRange: [1, 1.2, 1, 1] }) }]")
s=sub(s,"<Text style={style}>{value}</Text>","<Text accessibilityLiveRegion={L ? 'polite' : undefined} style={style}>{value}</Text>")
s=sub(s,"{goals > 0 && (","{goals > 0 && !L && (")
(R/'matchday'/p).write_text(s,encoding='utf8')
