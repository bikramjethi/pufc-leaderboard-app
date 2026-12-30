-- YEARLY AWARDS, STEP 2 OF 2: security rules, functions and triggers. Run this after step 1.
--
-- Safe on a live site: everything here is new and named yearly_award* / *_yearly_award* (policies,
-- triggers and functions are created or replaced by name, so running it twice is fine). It only reads
-- a few existing tables (players, player_accounts, member_profiles, player_card_overrides,
-- stats_leaderboard_players, attendance_leaderboard_players, weekly_tracker_seasons) and the helper functions get_my_role(), current_user_role() and
-- current_player_id(); it changes none of them. No Ballon d'Or object is touched.
--
-- ---------------------------------------------------------------------------------------------
-- Yearly Awards: who can read and write what. Safe to run more than once.
--
--   * Everyone (guests too) can read a season once it is no longer a draft, and its awards.
--   * Votes are private: a member reads only their own. Tallies come from admin functions only.
--   * Winners are public only after the season is published, through get_yearly_award_results().
--   * A vote can only be written while voting is open (status "voting" and the cut-off, if any, not
--     passed, judged by the database clock). This is enforced by a trigger, not just the function.
--   * The awards list can only change while the season is a draft; a published season is frozen.
--   * The status changes only through admin_yearly_award_set_status().
-- ---------------------------------------------------------------------------------------------

alter table public.yearly_award_seasons enable row level security;
alter table public.yearly_awards enable row level security;
alter table public.yearly_award_votes enable row level security;
alter table public.yearly_award_winners enable row level security;
alter table public.yearly_award_exclusions enable row level security;

drop policy if exists "public read open yearly award seasons" on public.yearly_award_seasons;
create policy "public read open yearly award seasons"
  on public.yearly_award_seasons for select
  to anon, authenticated
  using (status <> 'draft');

drop policy if exists "admins manage yearly award seasons" on public.yearly_award_seasons;
create policy "admins manage yearly award seasons"
  on public.yearly_award_seasons for all
  to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "public read open yearly awards" on public.yearly_awards;
create policy "public read open yearly awards"
  on public.yearly_awards for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.yearly_award_seasons s
      where s.season_year = yearly_awards.season_year and s.status <> 'draft'
    )
  );

drop policy if exists "admins manage yearly awards" on public.yearly_awards;
create policy "admins manage yearly awards"
  on public.yearly_awards for all
  to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "members read own yearly award votes" on public.yearly_award_votes;
create policy "members read own yearly award votes"
  on public.yearly_award_votes for select
  to authenticated
  using (voter_player_id = public.current_player_id());

revoke insert, update, delete, truncate, references, trigger on public.yearly_award_seasons from anon;
revoke insert, update, delete, truncate, references, trigger on public.yearly_awards from anon;
revoke all on public.yearly_award_votes from anon;
revoke insert, update, delete, truncate, references, trigger on public.yearly_award_votes from authenticated;
revoke all on public.yearly_award_winners from anon, authenticated;

-- Exclusions: only admins read them, and only admin_yearly_award_set_excluded() writes them.
drop policy if exists "admins read yearly award exclusions" on public.yearly_award_exclusions;
create policy "admins read yearly award exclusions"
  on public.yearly_award_exclusions for select
  to authenticated
  using (public.current_user_role() = 'admin');

revoke all on public.yearly_award_exclusions from anon;
revoke insert, update, delete, truncate, references, trigger on public.yearly_award_exclusions from authenticated;
-- Admins add awards with a plain insert, which needs the id sequence.
grant usage, select on sequence public.yearly_awards_id_seq to authenticated;

-- Is voting open right now for a season? The one place that decides it: the cast function and the votes
-- trigger both use it.
create or replace function public.yearly_award_voting_open(p_season int)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select s.status = 'voting' and (s.voting_closes_at is null or s.voting_closes_at > now())
     from public.yearly_award_seasons s where s.season_year = p_season),
    false
  );
$$;

revoke all on function public.yearly_award_voting_open(int) from public;
revoke execute on function public.yearly_award_voting_open(int) from anon;
grant execute on function public.yearly_award_voting_open(int) to authenticated;

create or replace function public.yearly_award_guard_votes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.yearly_award_voting_open(new.season_year) then
    raise exception 'Voting is closed for this season.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists yearly_award_guard_votes on public.yearly_award_votes;
create trigger yearly_award_guard_votes
  before insert or update on public.yearly_award_votes
  for each row execute function public.yearly_award_guard_votes();

-- The awards list can only change while the season is a draft.
create or replace function public.yearly_award_guard_awards()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_season int := case when tg_op = 'DELETE' then old.season_year else new.season_year end;
  v_status text;
begin
  select s.status into v_status from public.yearly_award_seasons s where s.season_year = v_season;
  -- No season row: the season itself is being deleted, so its awards go with it.
  -- Once voting has opened the list is frozen (no add, remove or reorder), but until the season is published an award's
  -- wording (emoji, name, description) and who can be voted for can still be corrected. Votes point at the award by id, so
  -- the wording does not affect them; changing who can be voted for clears the votes cast for that award, because they
  -- may now be for someone who is no longer allowed.
  if tg_op = 'UPDATE' and v_status in ('voting', 'closed')
     and (new.season_year, new.sort_order) is not distinct from (old.season_year, old.sort_order) then
    if new.eligibility is distinct from old.eligibility then
      delete from public.yearly_award_votes v where v.award_id = new.id;
    end if;
    return new;
  end if;
  if v_status is not null and v_status <> 'draft' then
    raise exception 'Awards can only be added, removed or reordered while the season is a draft.' using errcode = 'P0001';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  if tg_op = 'UPDATE' and new.season_year <> old.season_year then
    raise exception 'An award cannot move to another season.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists yearly_award_guard_awards on public.yearly_awards;
create trigger yearly_award_guard_awards
  before insert or update or delete on public.yearly_awards
  for each row execute function public.yearly_award_guard_awards();

-- A season starts as a draft, its status only moves through admin_yearly_award_set_status(), and a
-- published season cannot be edited at all (unpublish it first).
create or replace function public.yearly_award_guard_season()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    if new.status <> 'draft' then
      raise exception 'A new season starts as a draft.' using errcode = 'P0001';
    end if;
    return new;
  end if;
  if new.season_year <> old.season_year then
    raise exception 'The season year cannot change.' using errcode = 'P0001';
  end if;
  if new.status is distinct from old.status and coalesce(current_setting('yearly_awards.rpc', true), '') <> 'on' then
    raise exception 'Use the status buttons to move the season along.' using errcode = 'P0001';
  end if;
  if old.status = 'published' and new.status = 'published'
     and (new.title, new.voting_closes_at) is distinct from (old.title, old.voting_closes_at) then
    raise exception 'A published season is frozen. Unpublish it to change it.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists yearly_award_guard_season on public.yearly_award_seasons;
create trigger yearly_award_guard_season
  before insert or update on public.yearly_award_seasons
  for each row execute function public.yearly_award_guard_season();

-- Is the player a goalkeeper? The official card position wins; without one, the position tags on that season's
-- leaderboard are used.
create or replace function public.yearly_award_is_goalkeeper(p_player bigint, p_season int)
returns boolean
language sql
stable
security definer
set search_path = public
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

revoke all on function public.yearly_award_is_goalkeeper(bigint, int) from public;

-- The position groups of an earlier version are gone.
drop function if exists public.yearly_award_position_groups(bigint, int);

-- Who can be voted for in each award of a season, for the signed-in caller (never themselves).
-- The pool is every player on that season's leaderboard plus every active login member. The goalkeeper award
-- narrows it to goalkeepers; the rookie award keeps only players whose first match for the club was in this season.
create or replace function public.yearly_award_candidates(p_season int)
returns table (award_id bigint, player_id bigint, player_name text)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_status text;
begin
  if auth.uid() is null then
    raise exception 'Sign in to see the candidates.' using errcode = '42501';
  end if;
  select s.status into v_status from public.yearly_award_seasons s where s.season_year = p_season;
  if v_status is null or (v_status = 'draft' and public.get_my_role() is distinct from 'admin') then
    return;
  end if;
  return query
    with pool as (
      select pl.id as pid, pl.player_name as pname
      from public.players pl
      where exists (
              select 1 from public.stats_leaderboard_players l
              where l.season_year = p_season and l.player_name = pl.player_name
            )
         or exists (
              select 1 from public.player_accounts a where a.player_id = pl.id and a.is_active
            )
    ),
    -- A rookie played this season and never before. "Played" is read from every place earlier seasons are kept: the
    -- stats leaderboard, the attendance leaderboard (including its games_2024 column) and each season's player list.
    rookies as (
      select pl.id as pid
      from public.players pl
      where (
              exists (select 1 from public.stats_leaderboard_players l
                      where l.season_year = p_season and l.player_name = pl.player_name and l.matches > 0)
           or exists (select 1 from public.attendance_leaderboard_players a
                      where a.season_year = p_season and a.player_name = pl.player_name and a.total_games > 0)
            )
        and not exists (select 1 from public.stats_leaderboard_players e
                        where e.season_year < p_season and e.player_name = pl.player_name and e.matches > 0)
        and not exists (select 1 from public.attendance_leaderboard_players e
                        where e.player_name = pl.player_name
                          and ((e.season_year < p_season and e.total_games > 0)
                               or (p_season > 2024 and coalesce(e.games_2024, 0) > 0)))
        and not exists (select 1 from public.weekly_tracker_seasons w
                        where w.season_year < p_season and pl.player_name = any (w.all_players))
    )
    select a.id, p.pid, p.pname
    from public.yearly_awards a
    join pool p on true
    where a.season_year = p_season
      and p.pid is distinct from public.current_player_id()
      and not exists (select 1 from public.yearly_award_exclusions x where x.award_id = a.id and x.player_id = p.pid)
      and (
        a.eligibility = 'everyone'
        or (a.eligibility = 'rookie' and p.pid in (select r.pid from rookies r))
        or (a.eligibility = 'gk' and public.yearly_award_is_goalkeeper(p.pid, p_season))
      )
    order by a.sort_order, a.id, p.pname;
end;
$$;

-- Internal (one row per award and player, so over a thousand rows: more than the API returns in one go). The cast
-- function uses it to check every pick; the screens use yearly_award_candidate_list() below.
revoke all on function public.yearly_award_candidates(int) from public;
revoke execute on function public.yearly_award_candidates(int) from anon, authenticated;

-- What the screens read: one row per player with the ids of the awards that player can be voted for in. That is
-- one row per player, not one per award and player, so the whole list always fits in a single response.
create or replace function public.yearly_award_candidate_list(p_season int)
returns table (player_id bigint, player_name text, award_ids bigint[])
language sql
stable
security definer
set search_path = public
as $$
  select c.player_id, c.player_name, array_agg(c.award_id order by c.award_id)
  from public.yearly_award_candidates(p_season) c
  group by c.player_id, c.player_name
  order by c.player_name;
$$;

revoke all on function public.yearly_award_candidate_list(int) from public;
revoke execute on function public.yearly_award_candidate_list(int) from anon;
grant execute on function public.yearly_award_candidate_list(int) to authenticated;

-- Cast or change the caller's ballot for a season: one pick per award, any award may be left blank.
-- p_picks is a list like [{"award_id": 3, "player_id": 12}, ...]. The caller replaces all their earlier
-- picks for the season with this list (an empty list clears them). Only while voting is open; every
-- pick must be on the candidate list for that award, which also rules out voting for yourself.
create or replace function public.cast_yearly_award_votes(p_season int, p_picks jsonb)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me bigint := public.current_player_id();
  v_total int;
  v_distinct int;
  v_bad int;
begin
  if me is null then
    raise exception 'Sign in as a member to vote.' using errcode = '42501';
  end if;
  if not public.yearly_award_voting_open(p_season) then
    raise exception 'Voting is closed for this season.' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_picks) is distinct from 'array' then
    raise exception 'Send the picks as a list.' using errcode = 'P0001';
  end if;

  select count(*)::int, count(distinct (e ->> 'award_id'))::int into v_total, v_distinct
  from jsonb_array_elements(p_picks) e;
  if v_total <> v_distinct then
    raise exception 'Only one pick per award.' using errcode = 'P0001';
  end if;

  select count(*)::int into v_bad
  from jsonb_array_elements(p_picks) e
  where not exists (
    select 1 from public.yearly_award_candidates(p_season) c
    where c.award_id = (e ->> 'award_id')::bigint and c.player_id = (e ->> 'player_id')::bigint
  );
  if v_bad > 0 then
    raise exception 'One of the picks is not allowed for that award.' using errcode = 'P0001';
  end if;

  delete from public.yearly_award_votes v where v.season_year = p_season and v.voter_player_id = me;
  insert into public.yearly_award_votes (award_id, voter_player_id, season_year, nominee_player_id)
  select (e ->> 'award_id')::bigint, me, p_season, (e ->> 'player_id')::bigint
  from jsonb_array_elements(p_picks) e;
end;
$$;

revoke all on function public.cast_yearly_award_votes(int, jsonb) from public;
revoke execute on function public.cast_yearly_award_votes(int, jsonb) from anon;
grant execute on function public.cast_yearly_award_votes(int, jsonb) to authenticated;

-- The announced winners of a published season, open to guests. One row per winner (two for a tie); an
-- award nobody voted for comes back once with no player. `votes` is the winner's vote count as it was when
-- the season was published; nobody else's count (no runner-up) leaves the database here.
-- (A function's result columns cannot change in place, hence the drop; a drop touches no data.)
drop function if exists public.get_yearly_award_results(int);
create function public.get_yearly_award_results(p_season int)
returns table (
  award_id bigint,
  sort_order int,
  emoji text,
  label text,
  description text,
  player_id bigint,
  player_name text,
  photo_path text,
  photo_updated_at timestamptz,
  votes int
)
language sql
stable
security definer
set search_path = public
as $$
  select a.id, a.sort_order, a.emoji, a.label, a.description,
         w.player_id, w.player_name, mp.photo_path, mp.photo_updated_at, w.votes
  from public.yearly_award_seasons s
  join public.yearly_awards a on a.season_year = s.season_year
  left join public.yearly_award_winners w on w.award_id = a.id
  left join public.member_profiles mp on mp.player_id = w.player_id
  where s.season_year = p_season and s.status = 'published'
  order by a.sort_order, a.id, w.player_name;
$$;

revoke all on function public.get_yearly_award_results(int) from public;
grant execute on function public.get_yearly_award_results(int) to anon, authenticated;

-- ----- Admin only (admins, not editors): every function below returns or changes nothing for anyone else.

-- Start a season as a draft, with the default awards or a copy of an earlier season's list.
create or replace function public.admin_yearly_award_create_season(p_season int, p_copy_from int default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if exists (select 1 from public.yearly_award_seasons s where s.season_year = p_season) then
    raise exception 'Season % already exists.', p_season using errcode = 'P0001';
  end if;
  if p_copy_from is not null
     and not exists (select 1 from public.yearly_award_seasons s where s.season_year = p_copy_from) then
    raise exception 'Season % does not exist.', p_copy_from using errcode = 'P0001';
  end if;

  insert into public.yearly_award_seasons (season_year, title, tab_visibility, tab_label)
  -- A new season always starts hidden, so it can be rehearsed before anyone sees it; only the tab name is copied.
  select p_season, 'Yearly Awards ' || p_season,
         'hidden', coalesce(c.tab_label, 'Yearly Awards')
  from (select 1) x
  left join public.yearly_award_seasons c on c.season_year = p_copy_from;

  if p_copy_from is not null then
    insert into public.yearly_awards (season_year, sort_order, emoji, label, description, eligibility)
    select p_season, a.sort_order, a.emoji, a.label, a.description, a.eligibility
    from public.yearly_awards a where a.season_year = p_copy_from;
  else
    insert into public.yearly_awards (season_year, sort_order, emoji, label, description, eligibility)
    select p_season, d.n * 10, d.emoji, d.label, d.description, d.eligibility
    from (values
      (1,  '🛡️', 'Defender of the Year',   '',                                         'everyone'),
      (2,  '🎛️', 'Midfielder of the Year', '',                                         'everyone'),
      (3,  '⚡', 'Forward of the Year',     '',                                         'everyone'),
      (4,  '🧤', 'Goalkeeper of the Year',  '',                                         'gk'),
      (5,  '🆕', 'Rookie of the Year',      '',                                         'rookie'),
      (6,  '🫡', 'Club Legend',             '',                                         'everyone'),
      (7,  '🤝', 'Fairplay',                'who showed the most sportsman spirit',     'everyone'),
      (8,  '💬', 'Unsung Hero',             'organises and keeps the group going',      'everyone'),
      (9,  '📈', 'Most Improved',           'the biggest step up from last season',     'everyone'),
      (10, '🧠', 'Playmaker',               'creates the chances for everyone else',    'everyone'),
      (11, '🏃', 'Engine',                  'covers the most ground',                   'everyone'),
      (12, '📣', 'Chief Motivator',         'never stops talking on the pitch',         'everyone'),
      (13, '🐢', 'Late Arrival',            'always the last one to the ground',        'everyone'),
      (14, '🤿', 'Diver of the Year',       'the most dramatic dive',                   'everyone'),
      (15, '🗣️', 'Bakchod of the Year',     'talks the most, about everything',         'everyone')
    ) as d(n, emoji, label, description, eligibility);
  end if;
end;
$$;

revoke all on function public.admin_yearly_award_create_season(int, int) from public;
revoke execute on function public.admin_yearly_award_create_season(int, int) from anon;
grant execute on function public.admin_yearly_award_create_season(int, int) to authenticated;

-- Move a season along: draft -> voting -> closed -> published, with the way back one step (voting ->
-- draft only while nobody has voted). Publishing copies the winners (most votes, ties share) into
-- yearly_award_winners; unpublishing removes them again.
create or replace function public.admin_yearly_award_set_status(p_season int, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_closes timestamptz;
  v_awards int;
  v_votes int;
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'admin only' using errcode = '42501';
  end if;
  select s.status, s.voting_closes_at into v_status, v_closes
  from public.yearly_award_seasons s where s.season_year = p_season for update;
  if v_status is null then
    raise exception 'That season does not exist.' using errcode = 'P0001';
  end if;
  if p_status = v_status then
    return;
  end if;
  if not (
    (v_status = 'draft' and p_status = 'voting')
    or (v_status = 'voting' and p_status in ('closed', 'draft'))
    or (v_status = 'closed' and p_status in ('voting', 'published'))
    or (v_status = 'published' and p_status = 'closed')
  ) then
    raise exception 'A season cannot go from % to %.', v_status, p_status using errcode = 'P0001';
  end if;

  select count(*)::int into v_awards from public.yearly_awards a where a.season_year = p_season;
  select count(*)::int into v_votes from public.yearly_award_votes v where v.season_year = p_season;
  if v_status = 'draft' and p_status = 'voting' and v_awards = 0 then
    raise exception 'Add at least one award before opening voting.' using errcode = 'P0001';
  end if;
  if p_status = 'voting' and v_closes is not null and v_closes <= now() then
    raise exception 'The voting cut-off has already passed. Set a new cut-off time (or clear it) before opening voting.' using errcode = 'P0001';
  end if;
  if p_status = 'draft' and v_votes > 0 then
    raise exception 'Votes have been cast, so the season cannot go back to draft.' using errcode = 'P0001';
  end if;
  if v_status = 'closed' and p_status = 'published' and v_votes = 0 then
    raise exception 'Nobody has voted, so there is nothing to publish.' using errcode = 'P0001';
  end if;

  perform set_config('yearly_awards.rpc', 'on', true);
  if p_status = 'published' then
    delete from public.yearly_award_winners w
    where w.award_id in (select a.id from public.yearly_awards a where a.season_year = p_season);
    insert into public.yearly_award_winners (award_id, player_id, player_name, votes)
    select t.award_id, t.nominee_player_id, p.player_name, t.n
    from (
      select v.award_id, v.nominee_player_id, count(*)::int as n,
             max(count(*)) over (partition by v.award_id) as top
      from public.yearly_award_votes v
      where v.season_year = p_season
      group by v.award_id, v.nominee_player_id
    ) t
    join public.players p on p.id = t.nominee_player_id
    where t.n = t.top;
  elsif v_status = 'published' then
    delete from public.yearly_award_winners w
    where w.award_id in (select a.id from public.yearly_awards a where a.season_year = p_season);
  end if;
  update public.yearly_award_seasons s set status = p_status where s.season_year = p_season;
end;
$$;

revoke all on function public.admin_yearly_award_set_status(int, text) from public;
revoke execute on function public.admin_yearly_award_set_status(int, text) from anon;
grant execute on function public.admin_yearly_award_set_status(int, text) to authenticated;

-- The monitoring tally: every player who has votes in each award, with the vote count and place (ties
-- share a place). Counts votes cast so far.
create or replace function public.admin_yearly_award_tally(p_season int)
returns table (award_id bigint, player_id bigint, player_name text, votes int, place int)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return query
    select v.award_id, v.nominee_player_id, p.player_name, count(*)::int,
           (rank() over (partition by v.award_id order by count(*) desc))::int
    from public.yearly_award_votes v
    join public.players p on p.id = v.nominee_player_id
    where v.season_year = p_season
    group by v.award_id, v.nominee_player_id, p.player_name
    order by v.award_id, 5, p.player_name;
end;
$$;

revoke all on function public.admin_yearly_award_tally(int) from public;
revoke execute on function public.admin_yearly_award_tally(int) from anon;
grant execute on function public.admin_yearly_award_tally(int) to authenticated;

-- Turnout: every active login member plus anyone who voted, how many awards they picked and when they
-- last voted (null: not voted yet).
create or replace function public.admin_yearly_award_turnout(p_season int)
returns table (voter_player_id bigint, voter_name text, is_active boolean, awards_voted int, voted_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return query
    select p.id, p.player_name, coalesce(a.is_active, false),
           (select count(*)::int from public.yearly_award_votes v
             where v.season_year = p_season and v.voter_player_id = p.id),
           (select max(v.created_at) from public.yearly_award_votes v
             where v.season_year = p_season and v.voter_player_id = p.id)
    from public.players p
    left join public.player_accounts a on a.player_id = p.id
    where a.is_active
       or exists (select 1 from public.yearly_award_votes v where v.season_year = p_season and v.voter_player_id = p.id)
    order by p.player_name;
end;
$$;

revoke all on function public.admin_yearly_award_turnout(int) from public;
revoke execute on function public.admin_yearly_award_turnout(int) from anon;
grant execute on function public.admin_yearly_award_turnout(int) to authenticated;

-- Admin preview: the results page as it would look if the season were published right now, from the live
-- votes, in any status. Same rows as get_yearly_award_results (ties give one row per joint winner; an award with
-- no votes comes back once with no player). Admins only; nothing is saved.
drop function if exists public.admin_yearly_award_results_preview(int);
create function public.admin_yearly_award_results_preview(p_season int)
returns table (
  award_id bigint,
  sort_order int,
  emoji text,
  label text,
  description text,
  player_id bigint,
  player_name text,
  photo_path text,
  photo_updated_at timestamptz,
  votes int
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return query
    select a.id, a.sort_order, a.emoji, a.label, a.description,
           w.nominee_player_id, p.player_name, mp.photo_path, mp.photo_updated_at, w.n
    from public.yearly_awards a
    left join (
      select t.award_id, t.nominee_player_id, t.n
      from (
        select v.award_id, v.nominee_player_id, count(*)::int as n,
               max(count(*)) over (partition by v.award_id) as top
        from public.yearly_award_votes v
        where v.season_year = p_season
        group by v.award_id, v.nominee_player_id
      ) t
      where t.n = t.top
    ) w on w.award_id = a.id
    left join public.players p on p.id = w.nominee_player_id
    left join public.member_profiles mp on mp.player_id = w.nominee_player_id
    where a.season_year = p_season
    order by a.sort_order, a.id, p.player_name;
end;
$$;

revoke all on function public.admin_yearly_award_results_preview(int) from public;
revoke execute on function public.admin_yearly_award_results_preview(int) from anon;
grant execute on function public.admin_yearly_award_results_preview(int) to authenticated;

-- Who picked whom: one row per vote (award, voter, nominee, when). Admins only: members never see each
-- other's votes.
create or replace function public.admin_yearly_award_ballots(p_season int)
returns table (award_id bigint, voter_player_id bigint, voter_name text, nominee_player_id bigint, nominee_name text, voted_at timestamptz)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return query
    select v.award_id, v.voter_player_id, voter.player_name, v.nominee_player_id, nominee.player_name, v.created_at
    from public.yearly_award_votes v
    join public.players voter on voter.id = v.voter_player_id
    join public.players nominee on nominee.id = v.nominee_player_id
    where v.season_year = p_season
    order by v.award_id, nominee.player_name, voter.player_name;
end;
$$;

revoke all on function public.admin_yearly_award_ballots(int) from public;
revoke execute on function public.admin_yearly_award_ballots(int) from anon;
grant execute on function public.admin_yearly_award_ballots(int) to authenticated;

-- Remove one member's picks (or everyone's) for a season, while the season is not published. For tests
-- and for a member who asks to start over.
create or replace function public.admin_yearly_award_clear_votes(p_season int, p_voter bigint default null)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_removed int;
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'admin only' using errcode = '42501';
  end if;
  select s.status into v_status from public.yearly_award_seasons s where s.season_year = p_season;
  if v_status = 'published' then
    raise exception 'A published season is frozen. Unpublish it first.' using errcode = 'P0001';
  end if;
  delete from public.yearly_award_votes v
  where v.season_year = p_season and (p_voter is null or v.voter_player_id = p_voter);
  get diagnostics v_removed = row_count;
  return v_removed;
end;
$$;

revoke all on function public.admin_yearly_award_clear_votes(int, bigint) from public;
revoke execute on function public.admin_yearly_award_clear_votes(int, bigint) from anon;
grant execute on function public.admin_yearly_award_clear_votes(int, bigint) to authenticated;

-- Take a player off one award's list (or put them back). Excluding also removes the votes that player already has in
-- that award, since they may no longer be voted for; votes in other awards are untouched. Not allowed once the
-- season is published.
create or replace function public.admin_yearly_award_set_excluded(p_award bigint, p_player bigint, p_excluded boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_season int;
  v_status text;
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'admin only' using errcode = '42501';
  end if;
  select a.season_year, s.status into v_season, v_status
  from public.yearly_awards a
  join public.yearly_award_seasons s on s.season_year = a.season_year
  where a.id = p_award;
  if v_season is null then
    raise exception 'That award does not exist.' using errcode = 'P0001';
  end if;
  if v_status = 'published' then
    raise exception 'A published season is frozen. Unpublish it first.' using errcode = 'P0001';
  end if;
  if p_excluded then
    insert into public.yearly_award_exclusions (award_id, player_id, season_year)
    values (p_award, p_player, v_season)
    on conflict (award_id, player_id) do nothing;
    delete from public.yearly_award_votes v where v.award_id = p_award and v.nominee_player_id = p_player;
  else
    delete from public.yearly_award_exclusions x where x.award_id = p_award and x.player_id = p_player;
  end if;
end;
$$;

revoke all on function public.admin_yearly_award_set_excluded(bigint, bigint, boolean) from public;
revoke execute on function public.admin_yearly_award_set_excluded(bigint, bigint, boolean) from anon;
grant execute on function public.admin_yearly_award_set_excluded(bigint, bigint, boolean) to authenticated;

notify pgrst, 'reload schema';
