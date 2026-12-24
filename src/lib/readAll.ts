// 서버는 한 번에 받는 줄 수를 자른다(기본 1000행) — 오류 없이 잘려서, 그대로 더하면 틀린 합계가 맞는 것처럼 보인다.
// 합계를 내거나 '없음'을 판단하는 조회는 모두 이것으로 끝까지 읽는다. 다 읽지 못하면 던진다(일부만 돌려주지 않는다).
// 점검: node scripts/check-read-all.mjs
const PAGE = 1000;
const IDS = 40; // 주소가 너무 길어지지 않게 id 를 나눠 묻는다

type Page<T> = PromiseLike<{ data: T[] | null; error: unknown; count?: number | null }>;

/** page: id 순서로 정렬하고 count: 'exact' 로 물은 조회. after 가 있으면 그 id 뒤부터 — 읽는 사이 줄이 늘거나 줄어도 겹치거나 건너뛰지 않는다 */
export async function readAll<T extends { id: string }>(page: (after: string | undefined, size: number) => Page<T>): Promise<T[]> {
  const rows: T[] = [];
  for (;;) {
    const { data, error, count } = await page(rows.at(-1)?.id, PAGE);
    if (error) throw error;
    const got = data ?? [];
    rows.push(...got);
    const left = (count ?? (got.length < PAGE ? got.length : Infinity)) - got.length; // count 는 이번 조건에 맞는 전체 수
    if (left <= 0) return rows;
    if (got.length === 0) throw new Error('자료를 끝까지 읽지 못했어요. 다시 시도해 주세요.');
  }
}

/** id 목록에 딸린 줄을 모두 읽는다 */
export const readAllIn = async <T extends { id: string }>(ids: string[], page: (ids: string[], after: string | undefined, size: number) => Page<T>): Promise<T[]> =>
  (await Promise.all(Array.from({ length: Math.ceil(ids.length / IDS) }, (_, i) => ids.slice(i * IDS, (i + 1) * IDS)).map((some) => readAll<T>((after, size) => page(some, after, size))))).flat();

/** 앞서 읽은 마지막 id 뒤부터 */
export const afterId = <Q extends { gt: (column: 'id', value: string) => Q }>(query: Q, after: string | undefined): Q => (after ? query.gt('id', after) : query);
