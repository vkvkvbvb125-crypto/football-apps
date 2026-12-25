// 점검용: src/lib/sessionStore.ts 가 봉인한 본문을 앱 코드 없이 여닫는다 (node:crypto, AES-256-GCM: iv 12 + 본문 + tag 16)
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';

export const SERVICE = 'kickday.session.'; // 틀의 가짜 보안 저장소는 'keychainService.이름' 으로 적는다
export const newKey = () => randomBytes(32).toString('base64');
export function seal(name, value, key) {
  const iv = randomBytes(12), c = createCipheriv('aes-256-gcm', Buffer.from(key, 'base64'), iv).setAAD(Buffer.from(`kd1:${name}`));
  return `kd1:${Buffer.concat([iv, c.update(value, 'utf8'), c.final(), c.getAuthTag()]).toString('base64')}`;
}
/** 열리지 않으면 null. 글 그대로인 것은 그대로 */
export function unseal(name, body, key) {
  if (!body?.startsWith('kd1')) return body ?? null;
  try {
    const b = Buffer.from(body.slice(4), 'base64'), d = createDecipheriv('aes-256-gcm', Buffer.from(key, 'base64'), b.subarray(0, 12)).setAAD(Buffer.from(`kd1:${name}`)).setAuthTag(b.subarray(-16));
    return Buffer.concat([d.update(b.subarray(12, -16)), d.final()]).toString('utf8');
  } catch { return null; }
}
