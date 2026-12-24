import { useRef } from 'react';
import { ScrollView, TextInput, View } from 'react-native';

/** 키보드가 올라와 스크롤 영역이 줄면 지금 쓰는 입력칸을 보이는 곳으로 데려온다. scroll·body 는 ref, onHeight 는 스크롤 높이가 바뀔 때마다 */
export function useKeepFocused() {
  const scroll = useRef<ScrollView>(null);
  const body = useRef<View>(null);
  const height = useRef(0);
  const onHeight = (next: number) => {
    const shrunk = next < height.current - 40;
    height.current = next;
    if (!shrunk || !body.current) return;
    // 웹의 같은 함수는 이름이 다르다
    const state = TextInput.State as Partial<typeof TextInput.State> & { currentlyFocusedField?: typeof TextInput.State.currentlyFocusedInput };
    (state?.currentlyFocusedInput ?? state?.currentlyFocusedField)?.call(state)?.measureLayout(body.current, (_x, y, _w, h) => {
      scroll.current?.scrollTo({ y: Math.max(0, y - (next - h) / 2), animated: true });
    });
  };
  return { scroll, body, onHeight };
}
