-- SEASON CONTROL: start a new season and pause / resume seasons from Admins Corner (no code change).
--
-- Run this once in the Supabase SQL editor. It adds six functions (two of them internal) and nothing else: no table is created or
-- changed and no match, stat or vote is touched. Starting a season (from the app, afterwards) creates that
-- year's match schedule (Saturdays and Tuesdays by default) with "create if missing" rules, so existing
-- matches are never overwritten. Safe to run more than once.
--
-- ---------------------------------------------------------------------------------------------
-- Season control: start a new season and pause / resume seasons from Admins Corner, with no code change.
--
-- The state lives in one app_config row, key 'seasons' (public read like the rest of app_config):
--   { "default": "2027", "seasons": { "2026": "active", "2027": "active" } }
-- "active" seasons take match entries and can be the default; "paused" seasons stay visible everywhere
-- as history but are left out of Match Entry and cannot be the default. Only admins change it, and only
-- through the functions below (they check the rules). No table, match or stat is changed by pausing.
-- Safe to run more than once.
-- ---------------------------------------------------------------------------------------------

-- The current control document. Until the first change it is worked out from the seasons that already
-- exist (2026 onwards): all active, the newest one the default.
create or replace function public.season_control_current()
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_saved jsonb;
  v_seasons jsonb;
  v_newest int;
begin
  select c.value into v_saved from public.app_config c where c.key = 'seasons';
  if v_saved is not null and jsonb_typeof(v_saved -> 'seasons') = 'object' then
    return v_saved;
  end if;
  select coalesce(jsonb_object_agg(s.season_year::text, 'active'), '{}'::jsonb), max(s.season_year)
    into v_seasons, v_newest
  from public.weekly_tracker_seasons s
  where s.season_year >= 2026;
  return jsonb_build_object('default', v_newest::text, 'seasons', v_seasons);
end;
$$;

revoke all on function public.season_control_current() from public;
revoke execute on function public.season_control_current() from anon, authenticated;

create or replace function public.season_control_save(p_value jsonb)
returns void
language sql
security definer
set search_path = public
as $$
  insert into public.app_config (key, value, updated_by, updated_at)
  values ('seasons', p_value, auth.uid(), now())
  on conflict (key) do update
    set value = excluded.value, updated_by = excluded.updated_by, updated_at = now();
$$;

revoke all on function public.season_control_save(jsonb) from public;
revoke execute on function public.season_control_save(jsonb) from anon, authenticated;

-- Every season from 2026 with its status, whether it is the default, and how many matches it has.
create or replace function public.admin_season_overview()
returns table (season_year int, status text, is_default boolean, matches int, played int, cancelled int)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_control jsonb := public.season_control_current();
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return query
    select y.year,
           coalesce(v_control -> 'seasons' ->> y.year::text, 'active'),
           (v_control ->> 'default') = y.year::text,
           (select count(*)::int from public.weekly_tracker_matches m where m.season_year = y.year),
           (select count(*)::int from public.weekly_tracker_matches m where m.season_year = y.year and m.match_played),
           (select count(*)::int from public.weekly_tracker_matches m where m.season_year = y.year and m.match_cancelled)
    from (
      select s.season_year as year from public.weekly_tracker_seasons s where s.season_year >= 2026
      union
      select k::int from jsonb_object_keys(v_control -> 'seasons') as k where k ~ '^[0-9]{4}$' and k::int >= 2026
    ) y
    order by y.year desc;
end;
$$;

revoke all on function public.admin_season_overview() from public;
revoke execute on function public.admin_season_overview() from anon;
grant execute on function public.admin_season_overview() to authenticated;

-- Start a season: create it, create its match schedule (one match on each chosen weekday of the year, the
-- same ids and formats as the existing seasons), mark it active and, unless told not to, make it the
-- default. Matches that already exist are never touched, so starting a season twice is harmless.
-- Weekdays use Postgres numbers: 0 Sunday ... 6 Saturday. The weekend match day defaults to Saturday and
-- the midweek one to Tuesday; pass null to have none.
create or replace function public.admin_season_start(
  p_season int,
  p_make_default boolean default true,
  p_weekend_dow int default 6,
  p_midweek_dow int default 2
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_control jsonb;
  v_created int := 0;
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if p_season is null or p_season < 2026 or p_season > 2100 then
    raise exception 'The season must be a year from 2026 to 2100.' using errcode = 'P0001';
  end if;
  if (p_weekend_dow is not null and p_weekend_dow not between 0 and 6)
     or (p_midweek_dow is not null and p_midweek_dow not between 0 and 6) then
    raise exception 'A match day must be a weekday from 0 (Sunday) to 6 (Saturday).' using errcode = 'P0001';
  end if;
  if p_weekend_dow is not null and p_weekend_dow = p_midweek_dow then
    raise exception 'The weekend and midweek match days must be different days.' using errcode = 'P0001';
  end if;

  insert into public.weekly_tracker_seasons (season_year) values (p_season) on conflict (season_year) do nothing;

  insert into public.weekly_tracker_matches (id, season_year, match_date, date, day)
  select to_char(d.day, 'DD-MM-YYYY'), p_season, d.day, to_char(d.day, 'DD/MM/YYYY'),
         case when extract(dow from d.day)::int = p_weekend_dow then 'Weekend' else 'Midweek' end
  from generate_series(make_date(p_season, 1, 1), make_date(p_season, 12, 31), interval '1 day') as d(day)
  where extract(dow from d.day)::int in (coalesce(p_weekend_dow, -1), coalesce(p_midweek_dow, -1))
  on conflict (id) do nothing;
  get diagnostics v_created = row_count;

  v_control := public.season_control_current();
  v_control := jsonb_set(v_control, '{seasons}', (v_control -> 'seasons') || jsonb_build_object(p_season::text, 'active'));
  if p_make_default or nullif(v_control ->> 'default', '') is null then
    v_control := jsonb_set(v_control, '{default}', to_jsonb(p_season::text));
  end if;
  perform public.season_control_save(v_control);
  return jsonb_build_object('season', p_season, 'matchesCreated', v_created, 'default', v_control ->> 'default');
end;
$$;

revoke all on function public.admin_season_start(int, boolean, int, int) from public;
revoke execute on function public.admin_season_start(int, boolean, int, int) from anon;
grant execute on function public.admin_season_start(int, boolean, int, int) to authenticated;

-- Pause ("paused") or resume ("active") a season. The default season cannot be paused: choose another
-- default first.
create or replace function public.admin_season_set_status(p_season int, p_status text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_control jsonb;
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if p_status not in ('active', 'paused') then
    raise exception 'A season is either active or paused.' using errcode = 'P0001';
  end if;
  v_control := public.season_control_current();
  if not (v_control -> 'seasons') ? p_season::text then
    raise exception 'Season % is not set up yet. Start it first.', p_season using errcode = 'P0001';
  end if;
  if p_status = 'paused' and (v_control ->> 'default') = p_season::text then
    raise exception 'Season % is the default season. Make another season the default before pausing it.', p_season using errcode = 'P0001';
  end if;
  v_control := jsonb_set(v_control, '{seasons}', (v_control -> 'seasons') || jsonb_build_object(p_season::text, p_status));
  perform public.season_control_save(v_control);
  return v_control;
end;
$$;

revoke all on function public.admin_season_set_status(int, text) from public;
revoke execute on function public.admin_season_set_status(int, text) from anon;
grant execute on function public.admin_season_set_status(int, text) to authenticated;

-- The season every tab opens on. It must be set up and active.
create or replace function public.admin_season_set_default(p_season int)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_control jsonb;
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'admin only' using errcode = '42501';
  end if;
  v_control := public.season_control_current();
  if (v_control -> 'seasons' ->> p_season::text) is distinct from 'active' then
    raise exception 'Season % must be started (and not paused) to be the default.', p_season using errcode = 'P0001';
  end if;
  v_control := jsonb_set(v_control, '{default}', to_jsonb(p_season::text));
  perform public.season_control_save(v_control);
  return v_control;
end;
$$;

revoke all on function public.admin_season_set_default(int) from public;
revoke execute on function public.admin_season_set_default(int) from anon;
grant execute on function public.admin_season_set_default(int) to authenticated;

notify pgrst, 'reload schema';
