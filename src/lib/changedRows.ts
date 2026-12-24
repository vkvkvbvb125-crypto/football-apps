/** update·delete 가 권한에 걸려 0행이면 서버는 오류 없이 끝난다 — 성공처럼 보이지 않게 직접 확인한다. 쿼리 끝에 .select('id') 를 붙여 쓴다 */
export async function changedRows(query: PromiseLike<{ data: unknown[] | null; error: unknown }>) {
  const { data, error } = await query;
  if (error) throw error;
  if (!data?.length) throw new Error('바꿀 권한이 없거나 이미 사라졌어요. 새로 고친 뒤 확인해 주세요');
}
