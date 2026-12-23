-- 풋살장 찾기(지도 탐색) 카드 사진 — venues 에 대표 사진 주소 한 칸.
-- 앱은 select('*') 로 읽고 값이 없으면 기본 그림을 보여 주므로 적용 전 서버에서도 그대로 돈다.
-- 운영 DB 에는 아직 적용하지 않았다.
alter table venues add column if not exists photo_url text
  check (photo_url is null or photo_url ~ '^https://');
