// 공지 작성·수정 시트 — Kickday 시안 60. 팀장만 연다.
import { useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Field, FieldLabel } from '../../../components/Field';
import { Pressable } from '../../../components/Pressable';
import { PrimaryButton } from '../../../components/PrimaryButton';
import { Sheet } from '../../../components/Sheet';
import { SwitchRow } from '../../../components/SwitchRow';
import { showToast, tell } from '../../../components/Toast';
import { Text } from '../../../components/nativeText';
import { confirmThen } from '../../../lib/confirm';
import { errorText, useLock } from '../../../lib/useLock';
import { colors, font } from '../../../theme';
import { isActiveTeam, useTeamStore } from '../../team/stores/teamStore';
import type { AnnouncementRow } from '../services/announcementsService';
import { useAnnouncementsStore } from '../stores/announcementsStore';

interface Props { visible: boolean; editing?: AnnouncementRow; onClose: () => void; onDeleted?: () => void }

export function AnnouncementFormSheet(props: Props) {
  const [session, setSession] = useState(0);
  const dirty = useRef(false);
  useEffect(() => {
    dirty.current = false;
    if (props.visible) setSession((n) => n + 1); // 열 때마다 새로 시작한다
  }, [props.visible]);
  // 바깥을 잘못 눌러 쓰던 글이 사라지지 않게
  const close = () => (dirty.current ? confirmThen('작성 그만두기', '쓰던 내용이 사라져요. 그만둘까요?', '그만두기', props.onClose) : props.onClose());
  return (
    <Sheet visible={props.visible} onClose={close} title={props.editing ? '공지 수정' : '공지 작성'}>
      <Body key={session} {...props} setDirty={(on) => { dirty.current = on; }} />
    </Sheet>
  );
}

function Body({ editing, onClose, onDeleted, setDirty }: Props & { setDirty: (on: boolean) => void }) {
  const { createAnnouncement, updateAnnouncement, deleteAnnouncement } = useAnnouncementsStore();
  const [title, setTitle] = useState(editing?.title ?? '');
  const [body, setBody] = useState(editing?.body ?? '');
  const [pinned, setPinned] = useState(editing?.is_pinned ?? false);
  const [error, setError] = useState('');
  const lock = useLock();
  const saving = lock.busy('save');
  const deleting = lock.busy('delete');
  const busy = saving || deleting;
  useEffect(() => setDirty(title !== (editing?.title ?? '') || body !== (editing?.body ?? '')), [title, body]);

  const run = (key: 'save' | 'delete', job: () => Promise<void>, done: string, failed: string, after: () => void) => {
    const teamId = useTeamStore.getState().activeTeam?.team.id;
    if (busy) return;
    return lock.run(key, async () => {
      setError('');
      try {
        await job();
        if (!isActiveTeam(teamId)) return;
        if (lock.alive()) after();
        showToast({ message: done });
      } catch (e) {
        if (isActiveTeam(teamId)) (lock.alive() ? setError : tell)(errorText(e, failed));
      }
    });
  };
  const submit = () => {
    const input = { title: title.trim(), body: body.trim(), isPinned: pinned };
    if (!input.title || !input.body) return setError(input.title ? '내용을 입력해 주세요.' : '제목을 입력해 주세요.');
    return run('save', () => (editing ? updateAnnouncement(editing.id, input) : createAnnouncement(input)), editing ? '공지를 수정했어요' : '공지를 올렸어요', '저장하지 못했어요. 쓴 내용은 그대로 있으니 다시 눌러 주세요', onClose);
  };
  const remove = () => confirmThen('공지 삭제', '이 공지를 삭제할까요? 되돌릴 수 없어요.', '삭제', () => void run('delete', () => deleteAnnouncement(editing!.id), '공지를 삭제했어요', '삭제하지 못했어요. 다시 눌러 주세요', () => (onDeleted ?? onClose)()));

  return (
    <>
      <FieldLabel>제목</FieldLabel>
      <Field value={title} onChangeText={setTitle} editable={!busy} maxLength={60} placeholder="예: 토요일 경기 준비물" accessibilityLabel="제목" containerStyle={styles.dark} />
      <FieldLabel>내용</FieldLabel>
      <Field value={body} onChangeText={setBody} editable={!busy} multiline maxLength={2000} placeholder="팀원에게 전할 내용을 입력하세요" accessibilityLabel="내용" containerStyle={styles.dark} />
      <SwitchRow title="상단에 고정" sub="공지 목록 맨 위에 표시해요." value={pinned} onChange={setPinned} disabled={busy} />
      {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
      <PrimaryButton label={editing ? '수정 내용 저장' : '공지 등록'} loading={saving} loadingLabel="저장하는 중" disabled={deleting} onPress={submit} style={styles.main} />
      {editing && <Pressable onPress={remove} disabled={busy} accessibilityRole="button" style={styles.remove}><Text style={styles.removeText}>{deleting ? '삭제하는 중' : '공지 삭제'}</Text></Pressable>}
    </>
  );
}

const styles = StyleSheet.create({
  dark: { backgroundColor: colors.bgRoot },
  error: { marginTop: 8, color: colors.danger, ...font.sub, lineHeight: 24 },
  main: { marginTop: 16 },
  remove: { alignItems: 'center', justifyContent: 'center', minHeight: 48, marginTop: 8 },
  removeText: { color: colors.danger, ...font.button, lineHeight: 24 },
});
