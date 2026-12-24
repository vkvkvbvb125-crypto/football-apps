// 폰 웹 미리보기 진입점 — 앱 번들에는 들어가지 않는다 (앱 진입점은 index.ts). 만드는 법·쓰는 법: README.md
// 실제 App 을 그대로 띄우고, 서버 호출만 fakeServer 가 브라우저 안에서 대신 받는다. fakeServer 가 반드시 먼저 불려야 한다.
import './fakeServer';
import { registerRootComponent } from 'expo';
import { Alert } from 'react-native';
import App from '../../App';
import { opened, start } from './fakeServer';
import { openServer } from './open';
import { startHelp } from './start';

// react-native-web 의 Alert.alert 는 아무 일도 안 한다 → 눌렀을 때 반응이 있게 브라우저 창으로 보여 준다
Alert.alert = (title, message, buttons) => {
  const text = [title, message].filter(Boolean).join('\n\n');
  if (!buttons || buttons.length < 2) {
    window.alert(text);
    buttons?.[0]?.onPress?.();
    return;
  }
  const cancel = buttons.find((b) => b.style === 'cancel');
  (window.confirm(text) ? buttons.find((b) => b !== cancel) : cancel)?.onPress?.();
};

if (start) startHelp();
if (opened) openServer();
registerRootComponent(App);
