// src/lib/confirm.ts — 삭제 같은 위험한 동작 확인창 (web은 window.confirm, 네이티브는 Alert)
import { Alert, Platform } from 'react-native';

export function confirmAction(p: {
  title: string;
  message: string;
  confirmText: string;
  cancelText?: string;
  onConfirm: () => void;
}) {
  if (Platform.OS === 'web') {
    if (window.confirm(p.message)) p.onConfirm();
    return;
  }
  Alert.alert(p.title, p.message, [
    { text: p.cancelText ?? '아니오', style: 'cancel' },
    { text: p.confirmText, style: 'destructive', onPress: p.onConfirm },
  ]);
}
