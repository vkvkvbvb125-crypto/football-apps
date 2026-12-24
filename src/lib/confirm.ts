import { Alert, Platform } from 'react-native';

/** 되돌리기 어려운 일을 하기 전에 한 번 묻는다 */
export function confirmThen(title: string, message: string, yes: string, onYes: () => void) {
  if (Platform.OS === 'web') {
    if (window.confirm(message)) onYes();
    return;
  }
  Alert.alert(title, message, [{ text: '취소', style: 'cancel' }, { text: yes, onPress: onYes }]);
}
