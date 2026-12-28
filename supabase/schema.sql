create extension if not exists "pgcrypto";

create table if not exists public.user_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role text not null check (role in ('admin', 'editor', 'viewer')),
  created_at timestamptz not null default now()
);

create table if not exists public.players (
  id bigserial primary key,
  player_name text unique not null,
  group_availability text,
  is_tracked boolean not null default true,
  exclude_from_fresh_legs boolean not null default false,
  position text[] not null default '{MID}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.players
  add column if not exists exclude_from_fresh_legs boolean not null default false;

-- Marks players an admin has decided should get a member login. Defaults to false for everyone.
alter table public.players
  add column if not exists needs_login boolean not null default false;

-- Links a player to a member login. member_id is the 7-digit number a member signs in with
-- (their Supabase Auth email is derived from it); user_id is filled in once that auth user
-- exists. player_id is restricted on delete so a rename-by-replace or a name merge can never
-- silently drop a login: the delete fails until the account is re-linked on purpose.
create table if not exists public.player_accounts (
  player_id bigint primary key references public.players(id) on delete restrict,
  member_id int not null unique check (member_id between 1000000 and 9999999),
  user_id uuid unique references auth.users(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.app_config (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_by uuid references auth.users(id) on delete set null,
  updated_at timestamptz not null default now()
);

create table if not exists public.weekly_tracker_seasons (
  season_year int primary key,
  total_goals int not null default 0,
  weekend_goals int not null default 0,
  weekday_goals int not null default 0,
  all_players text[] not null default '{}',
  updated_at timestamptz not null default now()
);

create table if not exists public.weekly_tracker_matches (
  id text primary key,
  season_year int not null references public.weekly_tracker_seasons(season_year) on delete cascade,
  match_date date not null,
  date text not null,
  day text not null,
  match_played boolean not null default false,
  match_cancelled boolean not null default false,
  is_tournament boolean not null default false,
  is_full_house boolean not null default false,
  is_backfilled boolean not null default false,
  team1_rotating_goalie boolean not null default false,
  team2_rotating_goalie boolean not null default false,
  attendance jsonb not null default '{}'::jsonb,
  scoreline jsonb not null default '{}'::jsonb,
  total_goals int not null default 0,
  match_notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists weekly_tracker_matches_season_idx
  on public.weekly_tracker_matches(season_year, match_date);

-- Safe to re-run against an existing database: "create table if not exists" above
-- is a no-op once the table already exists, so new columns need an explicit
-- idempotent alter statement to actually land on existing installs.
alter table public.weekly_tracker_matches
  add column if not exists match_notes text not null default '';

create table if not exists public.attendance_leaderboard_summary (
  season_year int primary key,
  total_games int not null default 0,
  midweek_games int not null default 0,
  weekend_games int not null default 0,
  updated_at timestamptz not null default now()
);

create table if not exists public.attendance_leaderboard_players (
  season_year int not null,
  category text not null,
  sno int not null,
  player_name text not null,
  midweek_games int not null default 0,
  weekend_games int not null default 0,
  total_games int not null default 0,
  games_2024 int null,
  difference int null,
  notes text null,
  updated_at timestamptz not null default now(),
  primary key (season_year, player_name)
);

create index if not exists attendance_leaderboard_players_season_sno_idx
  on public.attendance_leaderboard_players(season_year, sno);

create table if not exists public.stats_leaderboard_players (
  season_year int not null,
  id int not null,
  player_name text not null,
  position text[] not null default '{MID}',
  matches int not null default 0,
  wins int not null default 0,
  losses int not null default 0,
  draws int not null default 0,
  clean_sheets int not null default 0,
  goals int not null default 0,
  hat_tricks int not null default 0,
  own_goals int not null default 0,
  weekend_matches int not null default 0,
  weekend_wins int not null default 0,
  weekend_losses int not null default 0,
  weekend_draws int not null default 0,
  weekend_clean_sheets int not null default 0,
  weekend_goals int not null default 0,
  weekend_hat_tricks int not null default 0,
  weekend_own_goals int not null default 0,
  weekday_matches int not null default 0,
  weekday_wins int not null default 0,
  weekday_losses int not null default 0,
  weekday_draws int not null default 0,
  weekday_clean_sheets int not null default 0,
  weekday_goals int not null default 0,
  weekday_hat_tricks int not null default 0,
  weekday_own_goals int not null default 0,
  updated_at timestamptz not null default now(),
  primary key (season_year, id),
  unique (season_year, player_name)
);

create or replace function public.parse_match_id_to_date(match_id text)
returns date
language sql
immutable
as $$
  select to_date(match_id, 'DD-MM-YYYY');
$$;

create or replace function public.upsert_match_entry(in_season_year int, in_match_payload jsonb)
returns jsonb
language plpgsql
security definer
as $$
declare
  payload_id text;
begin
  payload_id := in_match_payload->>'id';
  if payload_id is null then
    raise exception 'Match payload id is required';
  end if;

  insert into public.weekly_tracker_seasons(season_year)
  values (in_season_year)
  on conflict (season_year) do nothing;

  insert into public.weekly_tracker_matches(
    id, season_year, match_date, date, day, match_played, match_cancelled, is_tournament,
    is_full_house, is_backfilled, team1_rotating_goalie, team2_rotating_goalie, attendance,
    scoreline, total_goals, match_notes, updated_at
  )
  values (
    payload_id,
    in_season_year,
    public.parse_match_id_to_date(payload_id),
    coalesce(in_match_payload->>'date',''),
    coalesce(in_match_payload->>'day','Midweek'),
    coalesce((in_match_payload->>'matchPlayed')::boolean, false),
    coalesce((in_match_payload->>'matchCancelled')::boolean, false),
    coalesce((in_match_payload->>'isTournament')::boolean, false),
    coalesce((in_match_payload->>'isFullHouse')::boolean, false),
    coalesce((in_match_payload->>'isBackfilled')::boolean, false),
    coalesce((in_match_payload->>'team1RotatingGoalie')::boolean, false),
    coalesce((in_match_payload->>'team2RotatingGoalie')::boolean, false),
    coalesce(in_match_payload->'attendance', '{}'::jsonb),
    coalesce(in_match_payload->'scoreline', '{}'::jsonb),
    coalesce((in_match_payload->>'totalGoals')::int, 0),
    coalesce(in_match_payload->>'matchNotes', ''),
    now()
  )
  on conflict (id) do update
    set season_year = excluded.season_year,
        match_date = excluded.match_date,
        date = excluded.date,
        day = excluded.day,
        match_played = excluded.match_played,
        match_cancelled = excluded.match_cancelled,
        is_tournament = excluded.is_tournament,
        is_full_house = excluded.is_full_house,
        is_backfilled = excluded.is_backfilled,
        team1_rotating_goalie = excluded.team1_rotating_goalie,
        team2_rotating_goalie = excluded.team2_rotating_goalie,
        attendance = excluded.attendance,
        scoreline = excluded.scoreline,
        total_goals = excluded.total_goals,
        match_notes = excluded.match_notes,
        updated_at = now();

  return jsonb_build_object('ok', true, 'matchId', payload_id, 'seasonYear', in_season_year);
end;
$$;

create or replace function public.refresh_season_stats(in_season_year int)
returns jsonb
language plpgsql
security definer
as $$
declare
  season_total int;
  season_weekend int;
  season_weekday int;
  all_players_arr text[];
  summary_total_games int;
  summary_midweek_games int;
  summary_weekend_games int;
begin
  select
    coalesce(sum(total_goals), 0),
    coalesce(sum(case when lower(day) = 'weekend' then total_goals else 0 end), 0),
    coalesce(sum(case when lower(day) = 'midweek' then total_goals else 0 end), 0)
  into season_total, season_weekend, season_weekday
  from public.weekly_tracker_matches
  where season_year = in_season_year and match_played = true and match_cancelled = false and is_tournament = false;

  select coalesce(array_agg(distinct p_name order by p_name), '{}') into all_players_arr
  from (
    select trim(j.val::text, '"') as p_name
    from public.weekly_tracker_matches m
    cross join lateral jsonb_path_query(m.attendance, '$.*[*].name') as j(val)
    where m.season_year = in_season_year
  ) t
  where p_name is not null and p_name <> '';

  insert into public.weekly_tracker_seasons(season_year, total_goals, weekend_goals, weekday_goals, all_players, updated_at)
  values (in_season_year, season_total, season_weekend, season_weekday, all_players_arr, now())
  on conflict (season_year) do update
    set total_goals = excluded.total_goals,
        weekend_goals = excluded.weekend_goals,
        weekday_goals = excluded.weekday_goals,
        all_players = excluded.all_players,
        updated_at = now();

  -- Backfill seasons are imported as fixed snapshots: skip recomputation.
  if in_season_year < 2026 then
    return jsonb_build_object(
      'ok', true,
      'seasonYear', in_season_year,
      'totalGoals', season_total,
      'weekendGoals', season_weekend,
      'weekdayGoals', season_weekday,
      'recomputedLeaderboards', false
    );
  end if;

  create temp table tmp_old_attendance_players on commit drop as
    select * from public.attendance_leaderboard_players where season_year = in_season_year;

  create temp table tmp_old_stats_players on commit drop as
    select * from public.stats_leaderboard_players where season_year = in_season_year;

  create temp table tmp_played_matches on commit drop as
    select *
    from public.weekly_tracker_matches
    where season_year = in_season_year
      and match_played = true
      and match_cancelled = false
      and is_tournament = false;

  create temp table tmp_appearances on commit drop as
    select
      trim(p.value->>'name') as player_name,
      lower(pm.day) as day_bucket,
      t.key as team_name,
      coalesce((p.value->>'goals')::int, 0) as goals,
      coalesce((p.value->>'ownGoals')::int, 0) as own_goals,
      coalesce((p.value->>'cleanSheet')::boolean, false) as clean_sheet,
      coalesce((pm.scoreline->>t.key)::int, 0) as team_score,
      coalesce((
        select (s.value)::int
        from jsonb_each_text(pm.scoreline) s
        where s.key <> t.key
        limit 1
      ), 0) as opponent_score
    from tmp_played_matches pm
    cross join lateral jsonb_each(pm.attendance) t
    cross join lateral jsonb_array_elements(t.value) p
    where trim(coalesce(p.value->>'name', '')) <> '';

  select
    count(*),
    count(*) filter (where lower(day) = 'midweek'),
    count(*) filter (where lower(day) = 'weekend')
  into summary_total_games, summary_midweek_games, summary_weekend_games
  from tmp_played_matches;

  insert into public.attendance_leaderboard_summary(
    season_year, total_games, midweek_games, weekend_games, updated_at
  )
  values (
    in_season_year, summary_total_games, summary_midweek_games, summary_weekend_games, now()
  )
  on conflict (season_year) do update
    set total_games = excluded.total_games,
        midweek_games = excluded.midweek_games,
        weekend_games = excluded.weekend_games,
        updated_at = now();

  delete from public.attendance_leaderboard_players where season_year = in_season_year;

  insert into public.attendance_leaderboard_players (
    season_year,
    category,
    sno,
    player_name,
    midweek_games,
    weekend_games,
    total_games,
    games_2024,
    difference,
    notes,
    updated_at
  )
  with attendance_agg as (
    select
      player_name,
      count(*)::int as total_games,
      count(*) filter (where day_bucket = 'midweek')::int as midweek_games,
      count(*) filter (where day_bucket = 'weekend')::int as weekend_games
    from tmp_appearances
    group by player_name
  ),
  enriched as (
    select
      a.player_name,
      case
        when lower(a.player_name) = 'others' then 'Others'
        when upper(coalesce(p.group_availability, '')) = 'ALLGAMES' then 'ALLGAMES'
        when upper(coalesce(p.group_availability, '')) = 'WEEKEND' then 'WEEKEND'
        when upper(coalesce(p.group_availability, '')) = 'MIDWEEK' then 'MIDWEEK'
        else 'Others'
      end as category,
      a.midweek_games,
      a.weekend_games,
      a.total_games,
      o.games_2024,
      o.notes
    from attendance_agg a
    left join public.players p
      on lower(p.player_name) = lower(a.player_name)
    left join tmp_old_attendance_players o
      on lower(o.player_name) = lower(a.player_name)
  )
  select
    in_season_year,
    e.category,
    row_number() over (
      partition by e.category
      order by e.total_games desc, e.player_name asc
    )::int as sno,
    e.player_name,
    e.midweek_games,
    e.weekend_games,
    e.total_games,
    e.games_2024,
    case
      when e.games_2024 is null then null
      else e.total_games - e.games_2024
    end as difference,
    e.notes,
    now()
  from enriched e;

  delete from public.stats_leaderboard_players where season_year = in_season_year;

  insert into public.stats_leaderboard_players (
    season_year,
    id,
    player_name,
    position,
    matches,
    wins,
    losses,
    draws,
    clean_sheets,
    goals,
    hat_tricks,
    own_goals,
    weekend_matches,
    weekend_wins,
    weekend_losses,
    weekend_draws,
    weekend_clean_sheets,
    weekend_goals,
    weekend_hat_tricks,
    weekend_own_goals,
    weekday_matches,
    weekday_wins,
    weekday_losses,
    weekday_draws,
    weekday_clean_sheets,
    weekday_goals,
    weekday_hat_tricks,
    weekday_own_goals,
    updated_at
  )
  with stats_agg as (
    select
      a.player_name,
      count(*)::int as matches,
      count(*) filter (where a.team_score > a.opponent_score)::int as wins,
      count(*) filter (where a.team_score < a.opponent_score)::int as losses,
      count(*) filter (where a.team_score = a.opponent_score)::int as draws,
      sum(a.goals)::int as goals,
      count(*) filter (where a.goals >= 3)::int as hat_tricks,
      sum(a.own_goals)::int as own_goals,
      count(*) filter (where a.clean_sheet)::int as clean_sheets,
      count(*) filter (where a.day_bucket = 'weekend')::int as weekend_matches,
      count(*) filter (where a.day_bucket = 'weekend' and a.team_score > a.opponent_score)::int as weekend_wins,
      count(*) filter (where a.day_bucket = 'weekend' and a.team_score < a.opponent_score)::int as weekend_losses,
      count(*) filter (where a.day_bucket = 'weekend' and a.team_score = a.opponent_score)::int as weekend_draws,
      count(*) filter (where a.day_bucket = 'weekend' and a.clean_sheet)::int as weekend_clean_sheets,
      sum(case when a.day_bucket = 'weekend' then a.goals else 0 end)::int as weekend_goals,
      count(*) filter (where a.day_bucket = 'weekend' and a.goals >= 3)::int as weekend_hat_tricks,
      sum(case when a.day_bucket = 'weekend' then a.own_goals else 0 end)::int as weekend_own_goals,
      count(*) filter (where a.day_bucket = 'midweek')::int as weekday_matches,
      count(*) filter (where a.day_bucket = 'midweek' and a.team_score > a.opponent_score)::int as weekday_wins,
      count(*) filter (where a.day_bucket = 'midweek' and a.team_score < a.opponent_score)::int as weekday_losses,
      count(*) filter (where a.day_bucket = 'midweek' and a.team_score = a.opponent_score)::int as weekday_draws,
      count(*) filter (where a.day_bucket = 'midweek' and a.clean_sheet)::int as weekday_clean_sheets,
      sum(case when a.day_bucket = 'midweek' then a.goals else 0 end)::int as weekday_goals,
      count(*) filter (where a.day_bucket = 'midweek' and a.goals >= 3)::int as weekday_hat_tricks,
      sum(case when a.day_bucket = 'midweek' then a.own_goals else 0 end)::int as weekday_own_goals
    from tmp_appearances a
    group by a.player_name
  ),
  stats_enriched as (
    select
      s.player_name,
      os.id as old_id,
      coalesce(p.position, array['MID']::text[]) as position,
      s.matches,
      s.wins,
      s.losses,
      s.draws,
      s.clean_sheets,
      s.goals,
      s.hat_tricks,
      s.own_goals,
      s.weekend_matches,
      s.weekend_wins,
      s.weekend_losses,
      s.weekend_draws,
      s.weekend_clean_sheets,
      s.weekend_goals,
      s.weekend_hat_tricks,
      s.weekend_own_goals,
      s.weekday_matches,
      s.weekday_wins,
      s.weekday_losses,
      s.weekday_draws,
      s.weekday_clean_sheets,
      s.weekday_goals,
      s.weekday_hat_tricks,
      s.weekday_own_goals
    from stats_agg s
    left join public.players p
      on lower(p.player_name) = lower(s.player_name)
    left join tmp_old_stats_players os
      on lower(os.player_name) = lower(s.player_name)
  ),
  new_id_seed as (
    select coalesce(max(old_id), 0) as base_id
    from stats_enriched
  ),
  numbered as (
    select
      se.*,
      row_number() over (order by se.player_name)::int as rn_for_new
    from stats_enriched se
    where se.old_id is null
  ),
  final_stats as (
    select
      se.player_name,
      coalesce(se.old_id, ns.base_id + n.rn_for_new)::int as assigned_id,
      se.position,
      se.matches,
      se.wins,
      se.losses,
      se.draws,
      se.clean_sheets,
      se.goals,
      se.hat_tricks,
      se.own_goals,
      se.weekend_matches,
      se.weekend_wins,
      se.weekend_losses,
      se.weekend_draws,
      se.weekend_clean_sheets,
      se.weekend_goals,
      se.weekend_hat_tricks,
      se.weekend_own_goals,
      se.weekday_matches,
      se.weekday_wins,
      se.weekday_losses,
      se.weekday_draws,
      se.weekday_clean_sheets,
      se.weekday_goals,
      se.weekday_hat_tricks,
      se.weekday_own_goals
    from stats_enriched se
    cross join new_id_seed ns
    left join numbered n
      on lower(n.player_name) = lower(se.player_name)
  )
  select
    in_season_year,
    f.assigned_id as id,
    f.player_name,
    f.position,
    f.matches,
    f.wins,
    f.losses,
    f.draws,
    f.clean_sheets,
    f.goals,
    f.hat_tricks,
    f.own_goals,
    f.weekend_matches,
    f.weekend_wins,
    f.weekend_losses,
    f.weekend_draws,
    f.weekend_clean_sheets,
    f.weekend_goals,
    f.weekend_hat_tricks,
    f.weekend_own_goals,
    f.weekday_matches,
    f.weekday_wins,
    f.weekday_losses,
    f.weekday_draws,
    f.weekday_clean_sheets,
    f.weekday_goals,
    f.weekday_hat_tricks,
    f.weekday_own_goals,
    now()
  from final_stats f;

  return jsonb_build_object(
    'ok', true,
    'seasonYear', in_season_year,
    'totalGoals', season_total,
    'weekendGoals', season_weekend,
    'weekdayGoals', season_weekday,
    'recomputedLeaderboards', true
  );
end;
$$;

-- Fold two player-name spellings for the same real person into one canonical name
-- (e.g. a nickname someone typed into Match Entry once: "Aditya(Swastik Bro)" -> "Aditya").
--
-- Renames the name on every match appearance (inside weekly_tracker_matches.attendance),
-- folds the duplicate row in public.players into the canonical one (keeping the
-- canonical row's metadata if both already exist, or just renaming it if only
-- old_name had a profile), then recomputes every leaderboard derived from matches
-- for each season actually touched. Safe to call with an old_name that doesn't
-- appear anywhere -- it's just a no-op (0 matches updated).
--
-- Usage: select public.merge_player_name('Aditya(Swastik Bro)', 'Aditya');
create or replace function public.merge_player_name(old_name text, new_name text)
returns jsonb
language plpgsql
security definer
as $$
declare
  affected_season int;
  affected_seasons int[] := '{}';
begin
  if old_name is null or trim(old_name) = '' or new_name is null or trim(new_name) = '' then
    raise exception 'Both old_name and new_name are required';
  end if;
  if old_name = new_name then
    raise exception 'old_name and new_name must differ';
  end if;

  with touched as (
    update public.weekly_tracker_matches
    set attendance = (
          select jsonb_object_agg(
            team_color,
            (
              select jsonb_agg(
                case
                  when player->>'name' = old_name
                    then jsonb_set(player, '{name}', to_jsonb(new_name))
                  else player
                end
              )
              from jsonb_array_elements(team_players) as player
            )
          )
          from jsonb_each(attendance) as t(team_color, team_players)
        ),
        updated_at = now()
    where exists (
      select 1
      from jsonb_each(attendance) as t(team_color, team_players)
      cross join lateral jsonb_array_elements(t.team_players) as player
      where player->>'name' = old_name
    )
    returning season_year
  )
  select coalesce(array_agg(distinct season_year), '{}') into affected_seasons from touched;

  if exists (select 1 from public.players where player_name = new_name) then
    delete from public.players where player_name = old_name;
  else
    update public.players set player_name = new_name, updated_at = now()
    where player_name = old_name;
  end if;

  foreach affected_season in array affected_seasons loop
    perform public.refresh_season_stats(affected_season);
  end loop;

  return jsonb_build_object(
    'ok', true,
    'oldName', old_name,
    'newName', new_name,
    'seasonsTouched', affected_seasons
  );
end;
$$;


-- Optional, fun profile details a member can fill in about themselves (shown on the Player Cards
-- tab). One row per player, created the first time the member saves. Every field is optional;
-- the limits live here so they hold no matter which client writes.
create table if not exists public.member_profiles (
  player_id bigint primary key references public.players(id) on delete cascade,
  nickname text check (char_length(nickname) <= 30),
  shirt_number smallint check (shirt_number between 1 and 99),
  best_position text check (char_length(best_position) <= 30),
  favourite_club text check (char_length(favourite_club) <= 40),
  football_hero text check (char_length(football_hero) <= 40),
  celebration text check (char_length(celebration) <= 40),
  superpower text check (char_length(superpower) <= 60),
  bio text check (char_length(bio) <= 140),
  signature_move text check (char_length(signature_move) <= 40),
  best_goal text check (char_length(best_goal) <= 140),
  worst_miss text check (char_length(worst_miss) <= 100),
  commentator_line text check (char_length(commentator_line) <= 100),
  three_words text check (char_length(three_words) <= 30),
  -- The five "pick a player" answers store the chosen player's name as text.
  partner_in_crime text check (char_length(partner_in_crime) <= 60),
  pass_master text check (char_length(pass_master) <= 60),
  toughest_opponent text check (char_length(toughest_opponent) <= 60),
  first_pick text check (char_length(first_pick) <= 60),
  safe_hands text check (char_length(safe_hands) <= 60),
  warmup_song text check (char_length(warmup_song) <= 60),
  post_match_order text check (char_length(post_match_order) <= 40),
  superstition text check (char_length(superstition) <= 60),
  dream_five text check (char_length(dream_five) <= 80),
  bucket_list text check (char_length(bucket_list) <= 80),
  funniest_moment text check (char_length(funniest_moment) <= 140),
  dressing_room_role text check (char_length(dressing_room_role) <= 40),
  -- Profile photo: the file lives in the "player-photos" storage bucket (see rls.sql) as
  -- <player_id>.jpg; only its name and upload time are kept here (the time busts the cache).
  photo_path text,
  photo_updated_at timestamptz,
  updated_at timestamptz not null default now(),
  constraint member_profiles_photo_path_check
    check (photo_path is null or photo_path = player_id::text || '.jpg')
);

-- Existing databases: `create table if not exists` above does not touch a table that is already
-- there, so these add the later columns. Safe to run more than once.
alter table public.member_profiles
  add column if not exists signature_move text check (char_length(signature_move) <= 40),
  add column if not exists best_goal text check (char_length(best_goal) <= 140),
  add column if not exists worst_miss text check (char_length(worst_miss) <= 100),
  add column if not exists commentator_line text check (char_length(commentator_line) <= 100),
  add column if not exists three_words text check (char_length(three_words) <= 30),
  add column if not exists partner_in_crime text check (char_length(partner_in_crime) <= 60),
  add column if not exists pass_master text check (char_length(pass_master) <= 60),
  add column if not exists toughest_opponent text check (char_length(toughest_opponent) <= 60),
  add column if not exists first_pick text check (char_length(first_pick) <= 60),
  add column if not exists safe_hands text check (char_length(safe_hands) <= 60),
  add column if not exists warmup_song text check (char_length(warmup_song) <= 60),
  add column if not exists post_match_order text check (char_length(post_match_order) <= 40),
  add column if not exists superstition text check (char_length(superstition) <= 60),
  add column if not exists dream_five text check (char_length(dream_five) <= 80),
  add column if not exists bucket_list text check (char_length(bucket_list) <= 80),
  add column if not exists funniest_moment text check (char_length(funniest_moment) <= 140),
  add column if not exists dressing_room_role text check (char_length(dressing_room_role) <= 40),
  add column if not exists photo_path text,
  add column if not exists photo_updated_at timestamptz;

alter table public.member_profiles drop constraint if exists member_profiles_photo_path_check;
alter table public.member_profiles add constraint member_profiles_photo_path_check
  check (photo_path is null or photo_path = player_id::text || '.jpg');

-- Private details a member can add about themselves. Unlike member_profiles this table is NOT
-- publicly readable: only the member (own row) and admins can read or write it (see rls.sql).
create table if not exists public.member_private (
  player_id bigint primary key references public.players(id) on delete cascade,
  date_of_birth date check (date_of_birth >= date '1920-01-01'),
  updated_at timestamptz not null default now()
);

notify pgrst, 'reload schema';


-- Rondo, the helper buddy that pops up with suggestions. Each row is one tip: what Rondo says and
-- the in-app page it opens (always "?tab=<tab id>"). Staff manage the rows in Admins Corner, so new
-- tips need no code change. Safe to run more than once.
create table if not exists public.rondo_suggestions (
  id bigint generated always as identity primary key,
  message text not null check (char_length(message) between 1 and 160),
  url text not null check (url ~ '^\?tab=[a-z0-9-]+$'),
  created_at timestamptz not null default now()
);

-- Starter tips, only while the table is empty (so deleting them later sticks).
insert into public.rondo_suggestions (message, url)
select message, url
from (values
  ('Psst, curious who is running away with the goals this season? Let us take a look at the top scorers! ⚽', '?tab=scorers-chart'),
  ('Fancy a replay of the last few games? Let us open the weekly tracker and see how they went.', '?tab=weekly-tracker'),
  ('Ever wondered who is secretly a striker and who never leaves defence? Let us check who plays where!', '?tab=who-plays-where'),
  ('Right {name}, time for a table check! Let us see where everyone stands on the leaderboard.', '?tab=leaderboard'),
  ('Everyone has a player card now. Let us see who has the best nickname 👀', '?tab=player-cards'),
  ('Who never misses a game? Let us find out on the attendance leaderboard!', '?tab=attendance')
) as starter(message, url)
where not exists (select 1 from public.rondo_suggestions);

-- Feed: text-only threads. A thread is a title plus messages (the first message is the opening
-- post); replies are flat. The author columns are filled by triggers in rls.sql, never by the
-- client. `pinned` is the admin pin (announcements); a member's own pins live in feed_pins and
-- only they can see them. `hidden` and `locked` are moderation switches.
create table if not exists public.feed_threads (
  id bigint generated always as identity primary key,
  title text not null check (char_length(btrim(title)) between 1 and 80),
  author_user_id uuid references auth.users(id) on delete set null,
  author_player_id bigint references public.players(id) on delete set null,
  pinned boolean not null default false,
  locked boolean not null default false,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  last_activity_at timestamptz not null default now()
);

create index if not exists feed_threads_order_idx
  on public.feed_threads (pinned desc, last_activity_at desc);

create table if not exists public.feed_messages (
  id bigint generated always as identity primary key,
  thread_id bigint not null references public.feed_threads(id) on delete cascade,
  body text not null check (char_length(btrim(body)) between 1 and 500),
  author_user_id uuid references auth.users(id) on delete set null,
  author_player_id bigint references public.players(id) on delete set null,
  hidden boolean not null default false,
  created_at timestamptz not null default now(),
  edited_at timestamptz
);

create index if not exists feed_messages_thread_idx
  on public.feed_messages (thread_id, created_at);

-- One row per member, message and emoji. The emoji set is fixed so this cannot be used to store text.
create table if not exists public.feed_reactions (
  message_id bigint not null references public.feed_messages(id) on delete cascade,
  player_id bigint not null references public.players(id) on delete cascade,
  emoji text not null check (emoji in ('🔥', '👏', '😂', '❤️', '👍')),
  created_at timestamptz not null default now(),
  primary key (message_id, player_id, emoji)
);

-- A member's private pins: only they can read them (see rls.sql).
create table if not exists public.feed_pins (
  player_id bigint not null references public.players(id) on delete cascade,
  thread_id bigint not null references public.feed_threads(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (player_id, thread_id)
);

-- @tags in feed messages. Filled only by the trigger in rls.sql, which reads the message text; the
-- client can read it (to highlight tags) but never write it. At most 5 tags per message.
create table if not exists public.feed_mentions (
  message_id bigint not null references public.feed_messages(id) on delete cascade,
  player_id bigint not null references public.players(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (message_id, player_id)
);

-- The notification bell. One row per thing a member should look at, written only by triggers in
-- rls.sql (never by the client):
--   mention  - tagged in a message (one row per message);
--   reply    - new messages in a thread the member started or posted in (one unread row per thread,
--              event_count says how many);
--   reaction - reactions to the member's message (one row per message, event_count = people).
-- Rows are removed with their thread or message, and old ones are purged (purge_old_notifications:
-- read after 15 days, unread after 30).
create table if not exists public.notifications (
  id bigint generated always as identity primary key,
  recipient_player_id bigint not null references public.players(id) on delete cascade,
  kind text not null check (kind in ('mention', 'reply', 'reaction')),
  thread_id bigint not null references public.feed_threads(id) on delete cascade,
  message_id bigint not null references public.feed_messages(id) on delete cascade,
  actor_player_id bigint references public.players(id) on delete set null,
  event_count int not null default 1 check (event_count >= 1),
  created_at timestamptz not null default now(),
  read_at timestamptz
);

create index if not exists notifications_recipient_idx
  on public.notifications (recipient_player_id, created_at desc);
create index if not exists notifications_created_idx
  on public.notifications (created_at);
create index if not exists notifications_message_idx
  on public.notifications (message_id);
create index if not exists notifications_thread_idx
  on public.notifications (thread_id);

create unique index if not exists notifications_mention_uidx
  on public.notifications (recipient_player_id, message_id) where kind = 'mention';
create unique index if not exists notifications_reaction_uidx
  on public.notifications (recipient_player_id, message_id) where kind = 'reaction';
create unique index if not exists notifications_reply_uidx
  on public.notifications (recipient_player_id, thread_id) where kind = 'reply' and read_at is null;

-- Lineup notifications ("X posted the lineup for Sat 26 Dec") point at a match instead of a feed
-- thread, so the feed columns may be empty for them. Every row still has exactly one kind of target.
--   lineup - a lineup was first posted for a match (one row per member per match, written by the
--            trigger on match_lineups in rls.sql).
alter table public.notifications alter column thread_id drop not null;
alter table public.notifications alter column message_id drop not null;
alter table public.notifications
  add column if not exists match_id text references public.weekly_tracker_matches(id) on delete cascade;
alter table public.notifications drop constraint if exists notifications_kind_check;
alter table public.notifications
  add constraint notifications_kind_check check (kind in ('mention', 'reply', 'reaction', 'lineup'));
alter table public.notifications drop constraint if exists notifications_target_check;
alter table public.notifications
  add constraint notifications_target_check check (
    (kind = 'lineup' and match_id is not null)
    or (kind <> 'lineup' and thread_id is not null and message_id is not null)
  );
create index if not exists notifications_match_idx
  on public.notifications (match_id);
create unique index if not exists notifications_lineup_uidx
  on public.notifications (recipient_player_id, match_id) where kind = 'lineup';

-- FIFA-style cards, rated by teammates. One row per rater and rated player: re-rating overwrites it.
-- Votes are private from other members (see rls.sql): members only ever see their own, the cards use
-- averages, and only an admin can see who rated whom.
-- Rows are written through rate_player() so the rater is always the signed-in member.
create table if not exists public.player_rating_votes (
  rater_player_id bigint not null references public.players(id) on delete cascade,
  player_id bigint not null references public.players(id) on delete cascade,
  position text not null
    check (position in ('GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'SS', 'ST')),
  -- Outfield: pace, shooting, passing, dribbling, defending, physical.
  -- Goalkeepers reuse the same six columns in this order: diving, handling, kicking, reflexes,
  -- speed, positioning (labels and weights live in src/utils/fifa-cards.js).
  pac smallint not null check (pac between 1 and 99),
  sho smallint not null check (sho between 1 and 99),
  pas smallint not null check (pas between 1 and 99),
  dri smallint not null check (dri between 1 and 99),
  def smallint not null check (def between 1 and 99),
  phy smallint not null check (phy between 1 and 99),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (rater_player_id, player_id),
  check (rater_player_id <> player_id)
);

create index if not exists player_rating_votes_player_idx
  on public.player_rating_votes (player_id);

-- Each player's official position and type (see rls.sql). A player with no row here cannot be rated yet.
create table if not exists public.player_card_overrides (
  player_id bigint primary key references public.players(id) on delete cascade,
  position text not null
    check (position in ('GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'SS', 'ST')),
  updated_by uuid default auth.uid(),
  updated_at timestamptz not null default now()
);

-- A player's official role is this row: the position plus a player type ("Target Man", "False 9").
-- Raters do not pick a position; rate_player() uses this one. Written only by staff_set_player_role().
alter table public.player_card_overrides
  add column if not exists player_type text
  check (player_type is null or char_length(player_type) between 1 and 24);

-- How often signed-in members use the app: one row per member per day (UTC), written only by
-- record_member_visit() in rls.sql and read only by admins. Guests are never recorded. `visits` counts
-- sessions (a new one starts after 30 minutes without activity), `last_seen` is the latest ping.
create table if not exists public.member_activity (
  player_id bigint not null references public.players(id) on delete cascade,
  day date not null,
  visits int not null default 1 check (visits >= 1),
  first_seen timestamptz not null default now(),
  last_seen timestamptz not null default now(),
  primary key (player_id, day)
);

-- Draft lineups for upcoming matches (Create Lineup). One row per match: members save the lineup
-- they expect, everybody can read it, and it is only a plan: nothing here feeds stats or badges.
-- The row is written only by save_match_lineup() in rls.sql and removed when the match is saved as
-- played or cancelled (trigger) or two weeks after its date (daily clean-up). `payload` is
-- { mode: "8v8" | "9v9", team1Color, team2Color, team1: [{ position, name }], team2: [...] }.
create table if not exists public.match_lineups (
  match_id text primary key references public.weekly_tracker_matches(id) on delete cascade,
  payload jsonb not null,
  updated_by_player_id bigint references public.players(id) on delete set null,
  updated_by_user_id uuid,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- The scrolling "EXTRA TIME" ticker on the leaderboard. Each row is one message; admins add and
-- remove them in Admins Corner > Ticker, so new messages need no code change. If this table is
-- missing (or cannot be read) the app falls back to src/ticker-messages.js; an empty table means
-- no ticker. Safe to run more than once.
create table if not exists public.ticker_messages (
  id bigint generated always as identity primary key,
  message text not null check (char_length(btrim(message)) >= 1),
  created_at timestamptz not null default now()
);

-- Starter messages (the ones that used to live in src/ticker-messages.js), only while the table is
-- empty (so deleting them later sticks).
insert into public.ticker_messages (message)
select message
from (values
  ('Vinit: The wall that occasionally lets a few through 🧱'),
  ('Ashish has played more games than some of us have excuses 📊'),
  ('Jethi playing defense but forgot to tell his feet 🤣'),
  ('Breaking: Sourabh seen avoiding teams with Vinit on defense 👀'),
  ('Rishav''s shooting — powered by pure frustration 😤'),
  ('Vinit''s motto: Win or lose, at least we vibed 🎶'),
  ('Rohit Hyd''s pre-match warmup: stretches, sprints, and selecting today''s argument 🥊'),
  ('Lalit got shouted at again... must be a Tuesday 😅'),
  ('Breaking: Mathew''s signature move now has its own Wikipedia page 🕺'),
  ('Vinay: 10/10 performance, 0/10 luck 🍀'),
  ('Vinit picking teams like it''s someone else''s problem 🤷'),
  ('CEO Prateek will join next game — pending board approval 💼'),
  ('Rishav: proof that movement is optional, finishing is not ⚽'),
  ('Breaking: Prateek''s work-life balance does not include football ⚖️'),
  ('Pandey receiving the ball... and we''ll check back next week for the turn 🐢'),
  ('Animesh spotted breaking the sound barrier down the flank ✈️'),
  ('Akshat''s shooting boots last seen boarding a flight to Bermuda 🚀'),
  ('Joe hated defending so much he became a goalkeeper instead 🧤'),
  ('Tushar now requires a visa to play with us 🇺🇸'),
  ('Ammar''s marking: tighter than your budget after rent 🎯'),
  ('Breaking: Tushar Lal expected back... sometime next decade ⏳'),
  ('Ashish negotiating teams harder than salary packages 🤝'),
  ('Rishav doesn''t chase the ball. The ball comes to him. Eventually 🧘'),
  ('Subbu''s luck left the chat... in 2024 😭'),
  ('Open goal? Rishabh: ''But have we considered a 1-2?'' 🤔'),
  ('Subarna treating forward passes like they''re a paid subscription 🔙'),
  ('Cross it in — Vivek''s already won the header before it''s kicked 🗿'),
  ('Soumyadeep: 50% hold-up play, 50% trash talk, 100% entertainment 🎤'),
  ('David''s win column looking like my bank balance 💸'),
  ('Breaking: Vikalp spotted at training. Physio on standby 🏥'),
  ('Breaking: Vinit let an attacker through because confrontation is stressful 😌'),
  ('Prateek traded matchdays for paydays 💵'),
  ('Jethi''s hamstrings running on faith and fried food alone 🙏'),
  ('Rishav''s diet plan: If it''s fried, it''s fine 🍟'),
  ('Breaking: Rishabh completed 200 passes. We''re still waiting for the shot 📊'),
  ('Sudeep''s watch collection worth more than our transfer budget 💎')
) as starter(message)
where not exists (select 1 from public.ticker_messages);

notify pgrst, 'reload schema';

-- Birthday celebrations, set up in Admins Corner > Birthdays. One row per calendar date (month and
-- day, no year), so it repeats every year: on that date (in each visitor's own timezone) the whole
-- site shows the greeting with confetti, and Rondo says the Rondo message. `player_name` is whatever
-- the admin wants shown (a nickname, say). {name} in the texts is replaced by it. 29 Feb is shown on
-- 28 Feb in years without one. Safe to run more than once.
create table if not exists public.birthday_celebrations (
  id bigint generated always as identity primary key,
  month smallint not null check (month between 1 and 12),
  day smallint not null check (day between 1 and 31),
  player_name text not null check (char_length(btrim(player_name)) >= 1),
  greeting text not null default '',
  rondo_message text not null default '',
  enabled boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint birthday_celebrations_one_per_date unique (month, day),
  constraint birthday_celebrations_valid_date check (
    day <= case when month = 2 then 29 when month in (4, 6, 9, 11) then 30 else 31 end
  )
);

-- ---------------------------------------------------------------------------------------------
-- Ballon d'Or: the yearly vote for the club's best player. Safe to run more than once.
--
-- One season = one row in ballon_dor_seasons (settings and status), a frozen list of nominees with
-- their season stats (ballon_dor_nominees), one ballot per member (ballon_dor_votes: first, second
-- and third choice) and one reveal time per published place (ballon_dor_reveals). Everything
-- tunable is a plain column, so a season can be adjusted later in Admins Corner or straight in SQL.
-- Who may read and write what (and the functions that tally and reveal) is in rls.sql.
-- ---------------------------------------------------------------------------------------------

create table if not exists public.ballon_dor_seasons (
  season_year int primary key,
  -- Shown at the top of the voting and results pages. Plain text, set per season.
  title text not null default '',
  -- Nominees are the players who reached this % of the top attendee's matches that season, counted
  -- separately for weekend and weekday matches (a player who qualifies on either is one nominee).
  eligibility_pct int not null default 50 check (eligibility_pct between 1 and 100),
  -- What the % is taken of: the top attendee's matches (top_attendee) or all games played that season (all_games).
  eligibility_basis text not null default 'top_attendee' check (eligibility_basis in ('top_attendee', 'all_games')),
  -- Points a vote is worth, by the choice it was cast for.
  points_first int not null default 15 check (points_first >= 0),
  points_second int not null default 12 check (points_second >= 0),
  points_third int not null default 10 check (points_third >= 0),
  -- How many places the results page ever shows (1 to this number); the rest stay private.
  places_to_publish int not null default 10 check (places_to_publish between 1 and 50),
  -- draft: admin only. voting: members cast ballots. closed: no more votes. revealing: places
  -- appear as their reveal time passes. final: every published place is visible.
  status text not null default 'draft'
    check (status in ('draft', 'voting', 'closed', 'revealing', 'final')),
  created_at timestamptz not null default now()
);

-- The two member-facing tabs (voting, results) each have their own visibility and label (for example
-- "Vote for your Ballon d'Or" or "Your favourite for the season"):
--   hidden    nobody sees the tab (the default)
--   admins    only admins see it: a rehearsal of the whole flow before members can
--   everyone  everyone who can use that page sees it
-- A tab shows only once the season is no longer a draft. This only controls the navigation; the
-- voting rules themselves live in the database functions.
alter table public.ballon_dor_seasons
  add column if not exists voting_tab_visibility text not null default 'hidden'
    check (voting_tab_visibility in ('hidden', 'admins', 'everyone')),
  add column if not exists voting_tab_label text not null default 'Vote for your Ballon d''Or'
    check (char_length(btrim(voting_tab_label)) between 1 and 40),
  add column if not exists results_tab_visibility text not null default 'hidden'
    check (results_tab_visibility in ('hidden', 'admins', 'everyone')),
  add column if not exists results_tab_label text not null default 'Ballon d''Or results'
    check (char_length(btrim(results_tab_label)) between 1 and 40);

-- Databases that had the earlier on/off switches: carry them over, then drop them.
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'ballon_dor_seasons' and column_name = 'show_voting_tab'
  ) then
    execute 'update public.ballon_dor_seasons set voting_tab_visibility = ''everyone'' where show_voting_tab';
    execute 'update public.ballon_dor_seasons set results_tab_visibility = ''everyone'' where show_results_tab';
    execute 'alter table public.ballon_dor_seasons drop column show_voting_tab, drop column show_results_tab';
  end if;
end $$;

-- Seasons created before the percentage rule: add the new column, drop the old top-N one.
alter table public.ballon_dor_seasons
  add column if not exists eligibility_pct int not null default 50 check (eligibility_pct between 1 and 100);
alter table public.ballon_dor_seasons drop column if exists eligibility_top_n;
alter table public.ballon_dor_seasons
  add column if not exists eligibility_basis text not null default 'top_attendee'
    check (eligibility_basis in ('top_attendee', 'all_games'));

-- Optional voting cut-off. Once this time passes (database clock), no vote can be cast or changed,
-- whether or not an admin has pressed "Stop voting". Null means voting stays open until stopped by hand.
alter table public.ballon_dor_seasons
  add column if not exists voting_closes_at timestamptz;

-- The players a member can vote for, with their stats for this season only, copied from
-- stats_leaderboard_players when an admin builds the list (so a card never changes mid-vote).
-- Rows can be edited or added by hand (is_manual rows survive a rebuild of the list).
-- tiebreak_order is the admin's call between players level on points and first/second-place votes:
-- the lower number places higher.
create table if not exists public.ballon_dor_nominees (
  season_year int not null references public.ballon_dor_seasons(season_year) on delete cascade,
  player_id bigint not null references public.players(id) on delete cascade,
  matches_played int not null default 0 check (matches_played >= 0),
  goals int not null default 0 check (goals >= 0),
  hat_tricks int not null default 0 check (hat_tricks >= 0),
  wins int not null default 0 check (wins >= 0),
  clean_sheets int not null default 0 check (clean_sheets >= 0),
  win_pct numeric(5, 1) generated always as (
    case when matches_played > 0 then round(100.0 * wins / matches_played, 1) else 0 end
  ) stored,
  tiebreak_order int,
  is_manual boolean not null default false,
  created_at timestamptz not null default now(),
  primary key (season_year, player_id)
);

-- Weekend and weekday matches the nominee played that season (what the eligibility % is judged on).
alter table public.ballon_dor_nominees
  add column if not exists weekend_matches int not null default 0 check (weekend_matches >= 0),
  add column if not exists weekday_matches int not null default 0 check (weekday_matches >= 0);

-- Whether the nominee is a goalkeeper, so clean sheets are shown only on goalkeepers' cards. Copied when
-- the list is built, from the official role an admin set (player_card_overrides), or, for a player with
-- no official role, from the position on that season's leaderboard row.
alter table public.ballon_dor_nominees
  add column if not exists is_goalkeeper boolean not null default false;

create or replace function public.ballon_dor_is_goalkeeper(p_player bigint, p_season int)
returns boolean
language sql
stable
as $$
  select coalesce(
    (select o.position = 'GK' from public.player_card_overrides o where o.player_id = p_player),
    exists (
      select 1
      from public.players pl
      join public.stats_leaderboard_players l on l.player_name = pl.player_name and l.season_year = p_season
      where pl.id = p_player and 'GK' = any (l.position)
    ),
    false
  );
$$;

revoke all on function public.ballon_dor_is_goalkeeper(bigint, int) from public;

-- Lists built before this column existed: fill it in (seasons whose reveal has started are left alone).
update public.ballon_dor_nominees n
set is_goalkeeper = public.ballon_dor_is_goalkeeper(n.player_id, n.season_year)
where n.is_goalkeeper is distinct from public.ballon_dor_is_goalkeeper(n.player_id, n.season_year)
  and not exists (
    select 1 from public.ballon_dor_seasons s
    where s.season_year = n.season_year and s.status in ('revealing', 'final')
  );

-- One row per member and choice (1, 2 or 3). Written only by cast_ballon_dor_votes() so the voter
-- is always the signed-in member; members can read only their own rows (see rls.sql). A member may
-- vote for themselves; nobody can name the same nominee twice.
create table if not exists public.ballon_dor_votes (
  season_year int not null,
  voter_player_id bigint not null references public.players(id) on delete cascade,
  choice smallint not null check (choice between 1 and 3),
  nominee_player_id bigint not null,
  created_at timestamptz not null default now(),
  primary key (season_year, voter_player_id, choice),
  unique (season_year, voter_player_id, nominee_player_id),
  foreign key (season_year, nominee_player_id)
    references public.ballon_dor_nominees(season_year, player_id) on delete restrict
);

create index if not exists ballon_dor_votes_nominee_idx
  on public.ballon_dor_votes (season_year, nominee_player_id);

-- When each place becomes visible on the results page: place 1 is the winner. A time in the past
-- means revealed, a time in the future means scheduled, no row (or null) means hidden. Status
-- "final" shows every published place regardless.
create table if not exists public.ballon_dor_reveals (
  season_year int not null references public.ballon_dor_seasons(season_year) on delete cascade,
  place int not null check (place >= 1),
  reveal_at timestamptz,
  primary key (season_year, place)
);

notify pgrst, 'reload schema';

-- ---------------------------------------------------------------------------------------------
-- Yearly Awards: the club's fun awards, voted by members once a year. Safe to run more than once.
--
-- One season = one row in yearly_award_seasons (title, status, cut-off, tab visibility) and its own
-- list of awards (yearly_awards: emoji, label, short description, who can be voted for). Each member
-- picks at most one player per award (yearly_award_votes). When a season is published, the winners
-- are copied into yearly_award_winners, so past years stay as they were announced.
-- Who may read and write what, the candidate list and the publish rules are in rls.sql.
-- ---------------------------------------------------------------------------------------------

create table if not exists public.yearly_award_seasons (
  season_year int primary key,
  title text not null default '',
  -- draft: admin only (the awards list can be edited). voting: members vote. closed: no more votes.
  -- published: winners are public and everything is frozen.
  status text not null default 'draft'
    check (status in ('draft', 'voting', 'closed', 'published')),
  voting_closes_at timestamptz,
  -- Who sees the "Yearly Awards" tab, once the season is no longer a draft:
  --   hidden (nobody, the default), admins (a rehearsal), everyone.
  tab_visibility text not null default 'hidden' check (tab_visibility in ('hidden', 'admins', 'everyone')),
  tab_label text not null default 'Yearly Awards' check (char_length(btrim(tab_label)) between 1 and 40),
  created_at timestamptz not null default now()
);

create table if not exists public.yearly_awards (
  id bigserial primary key,
  season_year int not null references public.yearly_award_seasons(season_year) on delete cascade,
  sort_order int not null default 0,
  emoji text not null default '🏅' check (char_length(btrim(emoji)) between 1 and 12),
  label text not null check (char_length(btrim(label)) between 1 and 60),
  -- Shown in brackets under the label. Optional.
  description text not null default '' check (char_length(description) <= 80),
  -- Who can be voted for: everyone (leaderboard players plus login members), only goalkeepers (gk), or
  -- only rookies (their first match for the club was in this season). Players move between defence,
  -- midfield and attack, so there are no other position groups.
  eligibility text not null default 'everyone'
    constraint yearly_awards_eligibility_check check (eligibility in ('everyone', 'gk', 'rookie')),
  created_at timestamptz not null default now()
);

create index if not exists yearly_awards_season_idx on public.yearly_awards (season_year, sort_order);

-- (A database that has the first version of this feature, with defender/midfielder/forward groups, is moved over by
-- supabase/yearly-awards/03-upgrade-eligibility.sql. A fresh install needs nothing.)

-- One row per member and award. Written only by cast_yearly_award_votes(), so the voter is always the
-- signed-in member; members can read only their own rows (see rls.sql).
create table if not exists public.yearly_award_votes (
  award_id bigint not null references public.yearly_awards(id) on delete cascade,
  voter_player_id bigint not null references public.players(id) on delete cascade,
  season_year int not null,
  nominee_player_id bigint not null references public.players(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (award_id, voter_player_id)
);

create index if not exists yearly_award_votes_season_idx
  on public.yearly_award_votes (season_year, voter_player_id);

-- The announced winners, copied here when a season is published (several rows for a tie). The name is
-- kept as it was then. Read only through get_yearly_award_results().
create table if not exists public.yearly_award_winners (
  award_id bigint not null references public.yearly_awards(id) on delete cascade,
  player_id bigint not null,
  player_name text not null,
  votes int not null,
  primary key (award_id, player_id)
);

-- Players an admin has taken off one award's list of people who can be voted for (for example someone who is
-- not really a rookie). Per award: a player excluded from one award stays available in the others. Changed only
-- through admin_yearly_award_set_excluded(), which also removes the votes that player already has in that award.
create table if not exists public.yearly_award_exclusions (
  award_id bigint not null references public.yearly_awards(id) on delete cascade,
  player_id bigint not null references public.players(id) on delete cascade,
  season_year int not null,
  created_at timestamptz not null default now(),
  primary key (award_id, player_id)
);

create index if not exists yearly_award_exclusions_season_idx
  on public.yearly_award_exclusions (season_year);

notify pgrst, 'reload schema';
