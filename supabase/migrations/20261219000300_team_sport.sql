-- 20261219000300_team_sport.sql
-- 팀 종목(풋살/조기축구). 종목은 팀 단위로 고정하며, 앱의 종목별 기본값(정원·쿼터 시간·포지션)은 src/lib/sport.ts 에 있다.
-- 기존 팀은 default 로 'futsal' 이 채워진다. RLS 정책은 행 단위라 컬럼 추가로 바뀌지 않는다(teams 정책 그대로).
--
-- create_team 에 p_sport 인자를 더한다. 같은 이름에 인자만 다른 함수를 하나 더 만들면
-- p_name 만 보내는 호출이 두 함수 중 어느 것인지 모호해지므로 기존 create_team(text) 를 지우고 새로 만든다.
-- p_sport 는 default 'futsal' 이라 예전 앱({p_name}만 보냄)도 그대로 동작한다.
--
-- 적용 순서: 이 파일 → 앱. (새 앱은 create_team 에 p_sport 를 보내므로 이 파일 없이는 팀 생성이 실패한다)
-- 운영 DB 에는 아직 적용하지 않음.

alter table teams
  add column if not exists sport text not null default 'futsal';

alter table teams drop constraint if exists teams_sport_check;
alter table teams
  add constraint teams_sport_check check (sport in ('futsal', 'football'));

comment on column teams.sport is '종목: futsal(풋살) | football(조기축구). 팀 생성 때 정하고 바꾸지 않는다.';

drop function if exists create_team(text);

create or replace function create_team(p_name text, p_sport text default 'futsal')
returns teams
language plpgsql security definer
set search_path = public
as $$
declare
  new_team teams;
begin
  insert into teams (name, created_by, sport) values (p_name, auth.uid(), coalesce(p_sport, 'futsal')) returning * into new_team;
  insert into team_members (team_id, user_id, role) values (new_team.id, auth.uid(), 'admin');
  return new_team;
end;
$$;

-- 종목은 바꾸지 않는다: 총무의 teams update 권한(teams_update_admin)으로도 sport 는 못 바꾸게 막는다.
create or replace function prevent_team_sport_change()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if new.sport is distinct from old.sport then
    raise exception '팀 종목은 바꿀 수 없어요';
  end if;
  return new;
end;
$$;

drop trigger if exists teams_sport_fixed on teams;
create trigger teams_sport_fixed
  before update of sport on teams
  for each row execute function prevent_team_sport_change();
