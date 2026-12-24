// 실력 레벨 시안 미리보기 — 앱 번들에는 들어가지 않는다(앱 진입점은 index.ts). 저장·서버·소리·타이머 없음.
// 만들기: package.json main 을 잠시 scripts/skill-preview/index.tsx 로 바꿔 web 내보내기 → scripts/kickday-preview/shots.mjs 로 캡처. 순서는 docs/skill-level/design.md 끝에 있다.
// 주소: ?view=list|adjust|adjust-few|me|rate (팀 나누기는 실제 앱 화면으로 옮겼다 — scripts/kickday-preview)
import { registerRootComponent } from 'expo';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { Sheet } from '../../src/components/Sheet';
import { LevelAdjust, LevelListScreen, MyLevelScreen, RateScreen, type SkillPerson } from './screens';
import { useAppFonts } from '../../src/lib/fonts';
import { colors } from '../../src/theme';
import { SAMPLE, resultOf } from './sample';

const params = new URLSearchParams(globalThis.location?.search ?? '');
const view = params.get('view') ?? 'list';
const noop = () => {};
// 웹에서만 생기는 포커스 테두리가 캡처에 남지 않게
document.head.appendChild(Object.assign(document.createElement('style'), { textContent: '*{outline:none!important}' }));
const people: SkillPerson[] = SAMPLE.map((p) => ({ id: p.id, name: p.name, input: p, result: resultOf(p.id) }));
const person = (id: string) => people.find((p) => p.id === id)!;

function List({ open }: { open: string | null }) {
  const [id, setId] = useState(open);
  return (
    <>
      <LevelListScreen people={people} onOpen={setId} onApplyAll={noop} onBack={noop} />
      <Sheet visible={!!id} onClose={() => setId(null)} title={id ? person(id).name : ''}>{id && <LevelAdjust key={id} person={person(id)} onSave={() => setId(null)} />}</Sheet>
    </>
  );
}

function Preview() {
  if (!useAppFonts()) return null;
  return (
    <SafeAreaProvider>
      <View style={styles.root}>
        {view === 'me' ? <MyLevelScreen team="킥데이 FC" person={person('m5')} onEdit={noop} onBack={noop} />
          : view === 'rate' ? <RateScreen people={[person('m5'), person('m2'), person('m4')]} keeper="m2" onDone={noop} onBack={noop} />
            : <List open={view === 'adjust' ? 'm4' : view === 'adjust-few' ? 'm7' : null} />}
      </View>
    </SafeAreaProvider>
  );
}
registerRootComponent(Preview);

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bgRoot },
});
