-- YEARLY AWARDS, STEP 1 OF 2: tables. Run this first in the Supabase SQL editor.
--
-- Safe on a live site: it only creates new tables (create table if not exists) and indexes, all named
-- yearly_award*. It does not touch, rewrite or delete anything else, including the Ballon d'Or tables and
-- votes. Running it twice does nothing the second time. If the first version of this feature is already
-- installed, you do not need this file: run 03-upgrade-eligibility.sql and then 02 instead.
--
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
