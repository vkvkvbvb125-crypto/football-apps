-- 20261219000400_match_type.sql
-- 경기 유형: 자체전(intra, 팀원끼리 팀 나누기) / 대외전(external, 다른 팀과 경기).
-- 대외전 상대는 가입하지 않은 팀이어도 되므로 이름만 텍스트로 저장한다(opponent_name).
-- 기존 일정은 default 로 'intra' 가 채워진다. RLS 정책은 행 단위라 컬럼 추가로 바뀌지 않는다(matches 정책 그대로).
--
-- 적용 순서: 이 파일 → 앱. (앱은 자체전을 만들 때 새 컬럼을 보내지 않아 이 파일 없이도 일정 생성이 되지만,
--   대외전 생성은 이 파일이 있어야 한다)
-- 운영 DB 에는 아직 적용하지 않음.

alter table matches
  add column if not exists match_type text not null default 'intra',
  add column if not exists opponent_name text;

alter table matches drop constraint if exists matches_match_type_check;
alter table matches
  add constraint matches_match_type_check check (match_type in ('intra', 'external'));

-- 대외전이면 상대 팀명 필수(공백만은 안 됨), 자체전이면 상대 팀명 없음
alter table matches drop constraint if exists matches_opponent_name_check;
alter table matches
  add constraint matches_opponent_name_check check (
    case match_type
      when 'external' then opponent_name is not null and length(btrim(opponent_name)) between 1 and 40
      else opponent_name is null
    end
  );

comment on column matches.match_type is '경기 유형: intra(자체전) | external(대외전)';
comment on column matches.opponent_name is '대외전 상대 팀명(자유 텍스트, 1~40자). 자체전이면 null';
