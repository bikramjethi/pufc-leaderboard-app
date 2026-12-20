alter table public.user_roles enable row level security;
alter table public.players enable row level security;
alter table public.app_config enable row level security;
alter table public.weekly_tracker_seasons enable row level security;
alter table public.weekly_tracker_matches enable row level security;
alter table public.attendance_leaderboard_summary enable row level security;
alter table public.attendance_leaderboard_players enable row level security;
alter table public.stats_leaderboard_players enable row level security;

create or replace function public.current_user_role()
returns text
language sql
stable
as $$
  select role from public.user_roles where user_id = auth.uid();
$$;

-- The signed-in user's own role, for the app to decide what UI to show. Security definer so
-- it works for every role without depending on who may read public.user_roles directly; it
-- only ever returns the caller's own row. Anonymous callers get no access to it.
create or replace function public.get_my_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.user_roles where user_id = auth.uid();
$$;

revoke all on function public.get_my_role() from public;
grant execute on function public.get_my_role() to authenticated;

drop policy if exists "public read players" on public.players;
create policy "public read players"
  on public.players for select
  to authenticated, anon
  using (true);

drop policy if exists "public read app config" on public.app_config;
create policy "public read app config"
  on public.app_config for select
  to authenticated, anon
  using (true);

drop policy if exists "public read weekly seasons" on public.weekly_tracker_seasons;
create policy "public read weekly seasons"
  on public.weekly_tracker_seasons for select
  to authenticated, anon
  using (true);

drop policy if exists "public read weekly matches" on public.weekly_tracker_matches;
create policy "public read weekly matches"
  on public.weekly_tracker_matches for select
  to authenticated, anon
  using (true);

drop policy if exists "public read attendance summary" on public.attendance_leaderboard_summary;
create policy "public read attendance summary"
  on public.attendance_leaderboard_summary for select
  to authenticated, anon
  using (true);

drop policy if exists "public read attendance players" on public.attendance_leaderboard_players;
create policy "public read attendance players"
  on public.attendance_leaderboard_players for select
  to authenticated, anon
  using (true);

drop policy if exists "public read stats leaderboard" on public.stats_leaderboard_players;
create policy "public read stats leaderboard"
  on public.stats_leaderboard_players for select
  to authenticated, anon
  using (true);

drop policy if exists "only admins can edit roles" on public.user_roles;
create policy "only admins can edit roles"
  on public.user_roles for all
  to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "editors can mutate weekly matches" on public.weekly_tracker_matches;
create policy "editors can mutate weekly matches"
  on public.weekly_tracker_matches for all
  to authenticated
  using (public.current_user_role() in ('admin', 'editor'))
  with check (public.current_user_role() in ('admin', 'editor'));

drop policy if exists "editors can mutate players" on public.players;
create policy "editors can mutate players"
  on public.players for all
  to authenticated
  using (public.current_user_role() in ('admin', 'editor'))
  with check (public.current_user_role() in ('admin', 'editor'));

drop policy if exists "editors can mutate app config" on public.app_config;
create policy "editors can mutate app config"
  on public.app_config for all
  to authenticated
  using (public.current_user_role() in ('admin', 'editor'))
  with check (public.current_user_role() in ('admin', 'editor'));

drop policy if exists "editors can mutate weekly seasons" on public.weekly_tracker_seasons;
create policy "editors can mutate weekly seasons"
  on public.weekly_tracker_seasons for all
  to authenticated
  using (public.current_user_role() in ('admin', 'editor'))
  with check (public.current_user_role() in ('admin', 'editor'));

drop policy if exists "editors can mutate attendance summary" on public.attendance_leaderboard_summary;
create policy "editors can mutate attendance summary"
  on public.attendance_leaderboard_summary for all
  to authenticated
  using (public.current_user_role() in ('admin', 'editor'))
  with check (public.current_user_role() in ('admin', 'editor'));

drop policy if exists "editors can mutate attendance players" on public.attendance_leaderboard_players;
create policy "editors can mutate attendance players"
  on public.attendance_leaderboard_players for all
  to authenticated
  using (public.current_user_role() in ('admin', 'editor'))
  with check (public.current_user_role() in ('admin', 'editor'));

drop policy if exists "editors can mutate stats leaderboard" on public.stats_leaderboard_players;
create policy "editors can mutate stats leaderboard"
  on public.stats_leaderboard_players for all
  to authenticated
  using (public.current_user_role() in ('admin', 'editor'))
  with check (public.current_user_role() in ('admin', 'editor'));

grant execute on function public.upsert_match_entry(int, jsonb) to authenticated;
grant execute on function public.refresh_season_stats(int) to authenticated;


-- Member logins. Members can read only their own row (to learn which player they are);
-- admins can manage every row. Account creation and password changes happen with the
-- service-role key in scripts, which bypasses RLS.
alter table public.player_accounts enable row level security;

drop policy if exists "members read own account" on public.player_accounts;
create policy "members read own account"
  on public.player_accounts for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "admins manage player accounts" on public.player_accounts;
create policy "admins manage player accounts"
  on public.player_accounts for all
  to authenticated
  using (public.get_my_role() = 'admin')
  with check (public.get_my_role() = 'admin');

-- Admins Corner "Member logins" tab. last_sign_in_at lives in auth.users, which the browser
-- cannot read, so this function exposes just what the admin view needs (no email, no user id)
-- and only to an admin. It lists every player who needs a login or already has an account.
-- last_sign_in_at changes on an actual password login; a session restored from the browser does
-- not update it, so it is "last login", not "last visit".
create or replace function public.get_member_logins()
returns table (
  player_name text,
  member_id int,
  is_active boolean,
  created_at timestamptz,
  last_sign_in_at timestamptz,
  has_login boolean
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
    select
      p.player_name,
      a.member_id,
      a.is_active,
      a.created_at,
      u.last_sign_in_at,
      (a.user_id is not null) as has_login
    from public.players p
    left join public.player_accounts a on a.player_id = p.id
    left join auth.users u on u.id = a.user_id
    where p.needs_login or a.player_id is not null
    order by p.player_name;
end;
$$;

revoke all on function public.get_member_logins() from public;
grant execute on function public.get_member_logins() to authenticated;

-- Member profiles: readable by everyone (the Player Cards tab is public); a member can create
-- and edit only the row of the player their own active login belongs to; admins can edit any.
-- The subquery reads player_accounts under the "members read own account" policy.
alter table public.member_profiles enable row level security;

drop policy if exists "public read member profiles" on public.member_profiles;
create policy "public read member profiles"
  on public.member_profiles for select
  to authenticated, anon
  using (true);

drop policy if exists "members write own profile" on public.member_profiles;
create policy "members write own profile"
  on public.member_profiles for all
  to authenticated
  using (
    exists (
      select 1 from public.player_accounts a
      where a.player_id = member_profiles.player_id
        and a.user_id = auth.uid()
        and a.is_active
    )
  )
  with check (
    exists (
      select 1 from public.player_accounts a
      where a.player_id = member_profiles.player_id
        and a.user_id = auth.uid()
        and a.is_active
    )
  );

drop policy if exists "admins manage member profiles" on public.member_profiles;
create policy "admins manage member profiles"
  on public.member_profiles for all
  to authenticated
  using (public.get_my_role() = 'admin')
  with check (public.get_my_role() = 'admin');

-- Private member details (date of birth): no public read. A member reads and writes only their
-- own row (their active login's player); admins can manage any row.
alter table public.member_private enable row level security;

drop policy if exists "members manage own private details" on public.member_private;
create policy "members manage own private details"
  on public.member_private for all
  to authenticated
  using (
    exists (
      select 1 from public.player_accounts a
      where a.player_id = member_private.player_id
        and a.user_id = auth.uid()
        and a.is_active
    )
  )
  with check (
    exists (
      select 1 from public.player_accounts a
      where a.player_id = member_private.player_id
        and a.user_id = auth.uid()
        and a.is_active
    )
  );

drop policy if exists "admins manage private details" on public.member_private;
create policy "admins manage private details"
  on public.member_private for all
  to authenticated
  using (public.get_my_role() = 'admin')
  with check (public.get_my_role() = 'admin');

-- Profile photos: a public bucket (2 MB, JPEG only; the app resizes to about 400 px first). One
-- file per player, named <player_id>.jpg at the bucket root. A member can add, replace or delete
-- only the file for their own player while their login is active; admins can manage any file.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('player-photos', 'player-photos', true, 2097152, array['image/jpeg'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

create or replace function public.can_manage_player_photo(object_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.get_my_role() = 'admin'
    or exists (
      select 1 from public.player_accounts a
      where a.user_id = auth.uid()
        and a.is_active
        and a.player_id::text || '.jpg' = object_name
    );
$$;

revoke all on function public.can_manage_player_photo(text) from public;
grant execute on function public.can_manage_player_photo(text) to authenticated;

drop policy if exists "player photos are public" on storage.objects;
create policy "player photos are public"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'player-photos');

drop policy if exists "members add own player photo" on storage.objects;
create policy "members add own player photo"
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'player-photos' and public.can_manage_player_photo(name));

drop policy if exists "members replace own player photo" on storage.objects;
create policy "members replace own player photo"
  on storage.objects for update
  to authenticated
  using (bucket_id = 'player-photos' and public.can_manage_player_photo(name))
  with check (bucket_id = 'player-photos' and public.can_manage_player_photo(name));

drop policy if exists "members delete own player photo" on storage.objects;
create policy "members delete own player photo"
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'player-photos' and public.can_manage_player_photo(name));

-- Rondo suggestions: everyone can read them (the buddy shows on the public app); admins and
-- editors can add, edit and delete, the same rule as the other admin-managed tables.
alter table public.rondo_suggestions enable row level security;

drop policy if exists "public read rondo suggestions" on public.rondo_suggestions;
create policy "public read rondo suggestions"
  on public.rondo_suggestions for select
  to authenticated, anon
  using (true);

drop policy if exists "editors can mutate rondo suggestions" on public.rondo_suggestions;
create policy "editors can mutate rondo suggestions"
  on public.rondo_suggestions for all
  to authenticated
  using (public.current_user_role() in ('admin', 'editor'))
  with check (public.current_user_role() in ('admin', 'editor'));
