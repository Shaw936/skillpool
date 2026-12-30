-- Skill Pool 联机对战统计（无账号；匿名客户端只允许插入，原始数据不公开暴露）
-- 在 Supabase Dashboard → SQL Editor 中整段执行一次即可；可重复执行。
-- 统计读取通过下方两个 security definer 函数完成，不要求给 anon 开放 SELECT。

create table if not exists public.online_matches (
  match_id text primary key
    check (char_length(match_id) between 8 and 100),
  game_mode text not null
    check (game_mode in ('eight_ball', 'snooker')),
  game_version text not null
    check (char_length(game_version) between 1 and 64),
  duration_seconds integer
    check (duration_seconds is null or duration_seconds >= 0),
  winner_team smallint
    check (winner_team in (1, 2)),
  raw_data jsonb not null
    check (jsonb_typeof(raw_data) = 'object'),
  created_at timestamptz not null default now()
);

create index if not exists online_matches_mode_version_idx
  on public.online_matches (game_mode, game_version);

alter table public.online_matches enable row level security;

drop policy if exists "online_matches_insert_only" on public.online_matches;
create policy "online_matches_insert_only"
  on public.online_matches
  for insert
  to anon, authenticated
  with check (true);

-- 只授予 INSERT：重复上传由主键 match_id 拒绝（客户端把 23505 当作成功）；
-- 没有 SELECT / UPDATE / DELETE 策略，匿名客户端不能读取或修改原始对局。
grant insert on table public.online_matches to anon, authenticated;

create or replace function public.get_online_character_stats(
  p_game_mode text default null,
  p_game_version text default null
)
returns table (
  character_id text,
  usage_count bigint,
  pick_rate numeric,
  win_rate numeric,
  total_pots bigint,
  avg_pots numeric,
  avg_grade_points numeric,
  total_matches bigint
)
language sql
stable
security definer
set search_path = public
as $$
  with filtered as (
    select m.match_id, m.raw_data
    from public.online_matches m
    where (p_game_mode is null or p_game_mode = '' or m.game_mode = p_game_mode)
      and (p_game_version is null or p_game_version = '' or m.game_version = p_game_version)
  ),
  participant_rows as (
    select
      f.match_id,
      elem.value->>'character_id' as character_id,
      coalesce((elem.value->>'won')::boolean, false) as won,
      coalesce((elem.value->>'pots')::numeric, 0) as pots,
      case elem.value->>'grade'
        when 'S+' then 4::numeric
        when 'S' then 3::numeric
        when 'A' then 2::numeric
        when 'B' then 1::numeric
        else 0::numeric
      end as grade_points
    from filtered f
    cross join lateral jsonb_array_elements(
      case
        when jsonb_typeof(f.raw_data->'participants') = 'array'
          then f.raw_data->'participants'
        else '[]'::jsonb
      end
    ) as elem(value)
  ),
  totals as (
    select
      (select count(distinct f.match_id)::bigint from filtered f) as total_matches,
      (select count(*)::numeric from participant_rows) as total_slots
  )
  select
    pr.character_id,
    count(*)::bigint as usage_count,
    case
      when t.total_slots > 0 then round(count(*)::numeric / t.total_slots, 6)
      else 0::numeric
    end as pick_rate,
    round(avg(case when pr.won then 1::numeric else 0::numeric end), 6) as win_rate,
    sum(pr.pots)::bigint as total_pots,
    round(avg(pr.pots), 4) as avg_pots,
    round(avg(pr.grade_points), 4) as avg_grade_points,
    t.total_matches
  from participant_rows pr
  cross join totals t
  where pr.character_id is not null and pr.character_id <> ''
  group by pr.character_id, t.total_slots, t.total_matches
  order by count(*) desc, pr.character_id;
$$;

create or replace function public.get_online_match_versions()
returns table (
  game_version text,
  match_count bigint
)
language sql
stable
security definer
set search_path = public
as $$
  select m.game_version, count(*)::bigint as match_count
  from public.online_matches m
  group by m.game_version
  order by m.game_version desc;
$$;

revoke all on function public.get_online_character_stats(text, text) from public;
grant execute on function public.get_online_character_stats(text, text) to anon, authenticated;

revoke all on function public.get_online_match_versions() from public;
grant execute on function public.get_online_match_versions() to anon, authenticated;

notify pgrst, 'reload schema';
