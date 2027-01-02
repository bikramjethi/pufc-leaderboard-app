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

-- Leaderboard ticker messages: everyone can read them (guests see the ticker); only admins can add
-- or delete them (Admins Corner > Ticker).
alter table public.ticker_messages enable row level security;

drop policy if exists "public read ticker messages" on public.ticker_messages;
create policy "public read ticker messages"
  on public.ticker_messages for select
  to authenticated, anon
  using (true);

drop policy if exists "admins can mutate ticker messages" on public.ticker_messages;
create policy "admins can mutate ticker messages"
  on public.ticker_messages for all
  to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- ---------------------------------------------------------------------------------------------
-- Feed (threads, messages, reactions, personal pins)
--
-- Who may do what:
--   * everyone (even signed out) can read threads and messages that are not hidden;
--   * a member (active login with a player) can start threads, reply, edit or delete their own,
--     react, and keep up to 10 private pins; staff (admin/editor) can also pin, lock and hide
--     threads, hide messages, and delete anything;
--   * the author columns are set here by triggers from the caller's login, so nobody can post as
--     someone else, and members cannot change the moderation columns (RLS cannot limit columns,
--     so the guard trigger does).
-- Limits (non-staff): 5 new threads and 100 messages per 24 hours, one message per 10 seconds,
-- nothing in a locked thread. The pin cap is app_config key 'feed' -> {"maxPins": n}, default 10.
-- ---------------------------------------------------------------------------------------------

-- The caller's player (from an active member login), or null for visitors and staff-only logins.
create or replace function public.current_player_id()
returns bigint
language sql
stable
security definer
set search_path = public
as $$
  select player_id from public.player_accounts where user_id = auth.uid() and is_active;
$$;

revoke all on function public.current_player_id() from public;
grant execute on function public.current_player_id() to authenticated;

create or replace function public.is_feed_staff()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(public.get_my_role() in ('admin', 'editor'), false);
$$;

revoke all on function public.is_feed_staff() from public;
grant execute on function public.is_feed_staff() to anon, authenticated;

create or replace function public.feed_threads_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Sign in to start a thread.' using errcode = '42501';
  end if;
  new.author_user_id := auth.uid();
  new.author_player_id := public.current_player_id();
  new.created_at := now();
  new.last_activity_at := now();
  if not public.is_feed_staff() then
    new.pinned := false;
    new.locked := false;
    new.hidden := false;
    if (
      select count(*) from public.feed_threads
      where author_user_id = auth.uid() and created_at > now() - interval '24 hours'
    ) >= 5 then
      raise exception 'You can start 5 threads a day. Try again tomorrow.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists feed_threads_before_insert on public.feed_threads;
create trigger feed_threads_before_insert
  before insert on public.feed_threads
  for each row execute function public.feed_threads_before_insert();

create or replace function public.feed_messages_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  t public.feed_threads%rowtype;
begin
  if auth.uid() is null then
    raise exception 'Sign in to join the conversation.' using errcode = '42501';
  end if;
  select * into t from public.feed_threads where id = new.thread_id;
  if not found or (t.hidden and not public.is_feed_staff()) then
    raise exception 'That thread is not available.' using errcode = 'P0001';
  end if;
  new.author_user_id := auth.uid();
  new.author_player_id := public.current_player_id();
  new.created_at := now();
  new.edited_at := null;
  if not public.is_feed_staff() then
    new.hidden := false;
    if t.locked then
      raise exception 'This thread is locked.' using errcode = 'P0001';
    end if;
    if exists (
      select 1 from public.feed_messages
      where author_user_id = auth.uid() and created_at > now() - interval '10 seconds'
    ) then
      raise exception 'Slow down a little. You can post again in a few seconds.' using errcode = 'P0001';
    end if;
    if (
      select count(*) from public.feed_messages
      where author_user_id = auth.uid() and created_at > now() - interval '24 hours'
    ) >= 100 then
      raise exception 'You have reached today''s limit of 100 messages.' using errcode = 'P0001';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists feed_messages_before_insert on public.feed_messages;
create trigger feed_messages_before_insert
  before insert on public.feed_messages
  for each row execute function public.feed_messages_before_insert();

-- A new message moves its thread to the top. Members cannot update threads, so this runs as the owner.
-- It also reads the @tags in the text and writes the mention and reply notifications (see the
-- "Feed tags and notifications" section below; one trigger so the order is fixed: tags first, then
-- replies, which skip people who were just tagged).
create or replace function public.feed_messages_after_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.feed_threads set last_activity_at = now() where id = new.thread_id;
  perform public.sync_feed_mentions(new.id);
  perform public.notify_feed_reply(new.id);
  return new;
end;
$$;

drop trigger if exists feed_messages_after_insert on public.feed_messages;
create trigger feed_messages_after_insert
  after insert on public.feed_messages
  for each row execute function public.feed_messages_after_insert();

-- Editing: the author columns never change, only staff can hide a message, and a changed body is
-- marked as edited.
create or replace function public.feed_messages_before_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.thread_id is distinct from old.thread_id
     or new.author_user_id is distinct from old.author_user_id
     or new.author_player_id is distinct from old.author_player_id
     or new.created_at is distinct from old.created_at then
    raise exception 'That part of a message cannot be changed.' using errcode = '42501';
  end if;
  if new.hidden is distinct from old.hidden and not public.is_feed_staff() then
    raise exception 'Only moderators can hide a message.' using errcode = '42501';
  end if;
  if new.body is distinct from old.body then
    -- Staff can hide or delete a message but never put words in someone else's mouth.
    if old.author_user_id is distinct from auth.uid() then
      raise exception 'Only the author can edit a message.' using errcode = '42501';
    end if;
    new.edited_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists feed_messages_before_update on public.feed_messages;
create trigger feed_messages_before_update
  before update on public.feed_messages
  for each row execute function public.feed_messages_before_update();

create or replace function public.feed_pins_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  cap int;
begin
  select case when value->>'maxPins' ~ '^[0-9]{1,3}$' then (value->>'maxPins')::int end
    into cap from public.app_config where key = 'feed';
  cap := coalesce(cap, 10);
  if (select count(*) from public.feed_pins where player_id = new.player_id) >= cap then
    raise exception 'You can pin up to % threads. Unpin one first.', cap using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists feed_pins_before_insert on public.feed_pins;
create trigger feed_pins_before_insert
  before insert on public.feed_pins
  for each row execute function public.feed_pins_before_insert();

-- True when somebody other than the caller has a message in the thread (hidden ones included, which
-- is why this runs as the owner). A member may delete their own thread only while it is just theirs,
-- because deleting a thread also deletes every reply in it.
create or replace function public.feed_thread_has_other_authors(p_thread_id bigint)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.feed_messages
    where thread_id = p_thread_id and author_user_id is distinct from auth.uid()
  );
$$;

revoke all on function public.feed_thread_has_other_authors(bigint) from public;
grant execute on function public.feed_thread_has_other_authors(bigint) to authenticated;

-- Start a thread and its opening message in one step, so a failed message never leaves an empty
-- thread behind. Runs as the caller, so the policies and limits above all apply.
create or replace function public.feed_start_thread(p_title text, p_body text)
returns bigint
language plpgsql
as $$
declare
  new_id bigint;
begin
  insert into public.feed_threads (title) values (btrim(p_title)) returning id into new_id;
  insert into public.feed_messages (thread_id, body) values (new_id, btrim(p_body));
  return new_id;
end;
$$;

revoke all on function public.feed_start_thread(text, text) from public;
grant execute on function public.feed_start_thread(text, text) to authenticated;

alter table public.feed_threads enable row level security;
alter table public.feed_messages enable row level security;
alter table public.feed_reactions enable row level security;
alter table public.feed_pins enable row level security;

drop policy if exists "read visible feed threads" on public.feed_threads;
create policy "read visible feed threads"
  on public.feed_threads for select
  to anon, authenticated
  using (not hidden or public.is_feed_staff());

drop policy if exists "members and staff start feed threads" on public.feed_threads;
create policy "members and staff start feed threads"
  on public.feed_threads for insert
  to authenticated
  with check (public.current_player_id() is not null or public.is_feed_staff());

drop policy if exists "staff moderate feed threads" on public.feed_threads;
create policy "staff moderate feed threads"
  on public.feed_threads for update
  to authenticated
  using (public.is_feed_staff())
  with check (public.is_feed_staff());

drop policy if exists "authors and staff delete feed threads" on public.feed_threads;
create policy "authors and staff delete feed threads"
  on public.feed_threads for delete
  to authenticated
  using (
    public.is_feed_staff()
    or (author_user_id = auth.uid() and not public.feed_thread_has_other_authors(id))
  );

drop policy if exists "read visible feed messages" on public.feed_messages;
create policy "read visible feed messages"
  on public.feed_messages for select
  to anon, authenticated
  using (
    (not hidden or public.is_feed_staff())
    and exists (select 1 from public.feed_threads t where t.id = feed_messages.thread_id)
  );

drop policy if exists "members and staff post feed messages" on public.feed_messages;
create policy "members and staff post feed messages"
  on public.feed_messages for insert
  to authenticated
  with check (public.current_player_id() is not null or public.is_feed_staff());

drop policy if exists "authors and staff edit feed messages" on public.feed_messages;
create policy "authors and staff edit feed messages"
  on public.feed_messages for update
  to authenticated
  using (author_user_id = auth.uid() or public.is_feed_staff())
  with check (author_user_id = auth.uid() or public.is_feed_staff());

drop policy if exists "authors and staff delete feed messages" on public.feed_messages;
create policy "authors and staff delete feed messages"
  on public.feed_messages for delete
  to authenticated
  using (author_user_id = auth.uid() or public.is_feed_staff());

drop policy if exists "read feed reactions" on public.feed_reactions;
create policy "read feed reactions"
  on public.feed_reactions for select
  to anon, authenticated
  using (true);

drop policy if exists "members add own feed reactions" on public.feed_reactions;
create policy "members add own feed reactions"
  on public.feed_reactions for insert
  to authenticated
  with check (
    player_id = public.current_player_id()
    and exists (select 1 from public.feed_messages m where m.id = feed_reactions.message_id)
  );

drop policy if exists "members remove own feed reactions" on public.feed_reactions;
create policy "members remove own feed reactions"
  on public.feed_reactions for delete
  to authenticated
  using (player_id = public.current_player_id());

drop policy if exists "members manage own feed pins" on public.feed_pins;
create policy "members manage own feed pins"
  on public.feed_pins for all
  to authenticated
  using (player_id = public.current_player_id())
  with check (
    player_id = public.current_player_id()
    and exists (select 1 from public.feed_threads t where t.id = feed_pins.thread_id)
  );

-- Guests (the anon role) may only read threads, messages and reactions. Row-level security already
-- refuses their writes, because every write policy above is "to authenticated"; these revokes take
-- the privileges away as well, so a slip in a policy later could still not let a guest push data in.
-- Pins are private, so guests get no access to them at all.
revoke insert, update, delete, truncate, references, trigger
  on public.feed_threads, public.feed_messages, public.feed_reactions from anon;
revoke all on public.feed_pins from anon;
revoke execute on function public.feed_start_thread(text, text) from anon;
revoke execute on function public.current_player_id() from anon;
revoke execute on function public.feed_thread_has_other_authors(bigint) from anon;

-- ---------------------------------------------------------------------------------------------
-- Feed tags and notifications (the bell)
--
--   * Typing @Name in a message tags that player. Only players with an active member login can be
--     tagged, never yourself, at most 5 people per message (a 6th makes the post fail). The tags
--     are read from the message text here in the database, so the client cannot fake or skip them.
--   * Notifications are written only by the triggers below; a member reads only their own and marks
--     them read through mark_notification_read() / mark_all_notifications_read().
--       mention  - one per tagged message (editing a message only notifies newly added tags);
--       reply    - one unread row per thread with a count, for the thread starter and everyone who has
--                  posted in it (not the author, not people tagged in that same message);
--       reaction - one row per message with the number of people who reacted (never for your own
--                  reaction; removing reactions lowers the count and removes the row at zero).
--   * Hidden messages and threads produce and keep no notifications. Nothing is back-filled.
--   * Clean-up: purge_old_notifications() deletes read ones after 15 days and unread ones after 30.
--     It runs daily through pg_cron when that extension is available, and otherwise on about 1 in 20
--     of the inserts that create notifications.
-- ---------------------------------------------------------------------------------------------

-- Reads the @tags of a message and brings feed_mentions (and mention notifications) in line with it.
-- p_restore: also notify for tags that already exist (used when a hidden message is shown again).
create or replace function public.sync_feed_mentions(p_message_id bigint, p_restore boolean default false)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
declare
  m public.feed_messages%rowtype;
  thread_hidden boolean;
  rest_text text;
  cand record;
  pattern text;
  found_ids bigint[] := '{}';
  new_ids bigint[];
  notify_ids bigint[];
begin
  select * into m from public.feed_messages where id = p_message_id;
  if not found then
    return;
  end if;

  rest_text := m.body;
  if position('@' in rest_text) > 0 then
    -- Longest names first, and each match is blanked out, so "@Alex Smith" never also tags "Alex".
    for cand in
      select p.id, p.player_name
      from public.players p
      join public.player_accounts a on a.player_id = p.id and a.is_active
      where p.id is distinct from m.author_player_id
      order by char_length(p.player_name) desc, p.id
    loop
      pattern := '(^|[^[:alnum:]_])@'
        || regexp_replace(cand.player_name, '([\\^$.|?*+()\[\]{}])', '\\\1', 'g')
        || '(?=$|[^[:alnum:]_])';
      if rest_text ~* pattern then
        found_ids := found_ids || cand.id;
        rest_text := regexp_replace(rest_text, pattern, '\1 ', 'gi');
      end if;
    end loop;
  end if;

  if cardinality(found_ids) > 5 then
    raise exception 'You can tag up to 5 people in one message.' using errcode = 'P0001';
  end if;

  -- Tags taken out of the text go away together with their notification.
  delete from public.feed_mentions
    where message_id = m.id and not (player_id = any(found_ids));
  delete from public.notifications
    where kind = 'mention' and message_id = m.id and not (recipient_player_id = any(found_ids));

  with added as (
    insert into public.feed_mentions (message_id, player_id)
    select m.id, pid from unnest(found_ids) as pid
    on conflict do nothing
    returning player_id
  )
  select coalesce(array_agg(player_id), '{}') into new_ids from added;

  notify_ids := case when p_restore then found_ids else new_ids end;
  select hidden into thread_hidden from public.feed_threads where id = m.thread_id;

  if cardinality(notify_ids) > 0 and not m.hidden and not coalesce(thread_hidden, true) then
    insert into public.notifications (recipient_player_id, kind, thread_id, message_id, actor_player_id)
    select pid, 'mention', m.thread_id, m.id, m.author_player_id from unnest(notify_ids) as pid
    on conflict (recipient_player_id, message_id) where kind = 'mention' do nothing;
  end if;
end;
$fn$;

revoke all on function public.sync_feed_mentions(bigint, boolean) from public;
revoke execute on function public.sync_feed_mentions(bigint, boolean) from anon, authenticated;

-- A new message notifies the thread starter and everyone who has posted in the thread. An unread
-- "reply" row per person and thread is reused and its count goes up.
create or replace function public.notify_feed_reply(p_message_id bigint)
returns void
language plpgsql
security definer
set search_path = public
as $fn$
declare
  m public.feed_messages%rowtype;
  thread_hidden boolean;
begin
  select * into m from public.feed_messages where id = p_message_id;
  if not found or m.hidden then
    return;
  end if;
  select hidden into thread_hidden from public.feed_threads where id = m.thread_id;
  if coalesce(thread_hidden, true) then
    return;
  end if;

  insert into public.notifications (recipient_player_id, kind, thread_id, message_id, actor_player_id)
  select r.player_id, 'reply', m.thread_id, m.id, m.author_player_id
  from (
    select author_player_id as player_id from public.feed_threads where id = m.thread_id
    union
    select author_player_id from public.feed_messages where thread_id = m.thread_id
  ) r
  join public.player_accounts a on a.player_id = r.player_id and a.is_active
  where r.player_id is distinct from m.author_player_id
    and not exists (
      select 1 from public.feed_mentions fm where fm.message_id = m.id and fm.player_id = r.player_id
    )
  on conflict (recipient_player_id, thread_id) where kind = 'reply' and read_at is null
  do update set
    event_count = public.notifications.event_count + 1,
    message_id = excluded.message_id,
    actor_player_id = excluded.actor_player_id,
    created_at = now();
end;
$fn$;

revoke all on function public.notify_feed_reply(bigint) from public;
revoke execute on function public.notify_feed_reply(bigint) from anon, authenticated;

-- Editing the text re-reads the tags; hiding a message removes its notifications; showing it again
-- brings back the tag notifications of recent messages.
create or replace function public.feed_messages_after_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.hidden and not old.hidden then
    delete from public.notifications where message_id = new.id;
  elsif old.hidden and not new.hidden then
    perform public.sync_feed_mentions(new.id, new.created_at > now() - interval '30 days');
  elsif new.body is distinct from old.body then
    perform public.sync_feed_mentions(new.id);
  end if;
  return new;
end;
$$;

drop trigger if exists feed_messages_after_update on public.feed_messages;
create trigger feed_messages_after_update
  after update of body, hidden on public.feed_messages
  for each row execute function public.feed_messages_after_update();

-- Hiding a thread removes its notifications.
create or replace function public.feed_threads_after_update()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.hidden and not old.hidden then
    delete from public.notifications where thread_id = new.id;
  end if;
  return new;
end;
$$;

drop trigger if exists feed_threads_after_update on public.feed_threads;
create trigger feed_threads_after_update
  after update of hidden on public.feed_threads
  for each row execute function public.feed_threads_after_update();

-- Reactions: the author of the message gets one notification per message, with the number of other
-- people who reacted. It comes back as unread only when that number goes up.
create or replace function public.feed_reactions_after_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  mid bigint;
  reactor bigint;
  m public.feed_messages%rowtype;
  thread_hidden boolean;
  cnt int;
begin
  if tg_op = 'DELETE' then
    mid := old.message_id;
    reactor := old.player_id;
  else
    mid := new.message_id;
    reactor := new.player_id;
  end if;

  select * into m from public.feed_messages where id = mid;
  if not found or m.author_player_id is null then
    return null; -- message already gone (deleted together with its reactions) or posted by staff
  end if;
  if reactor = m.author_player_id then
    return null; -- reacting to your own message never notifies
  end if;
  select hidden into thread_hidden from public.feed_threads where id = m.thread_id;
  if m.hidden or coalesce(thread_hidden, true) then
    return null;
  end if;
  if not exists (select 1 from public.player_accounts where player_id = m.author_player_id and is_active) then
    return null;
  end if;

  select count(distinct player_id) into cnt
    from public.feed_reactions where message_id = mid and player_id <> m.author_player_id;

  if cnt = 0 then
    delete from public.notifications
      where kind = 'reaction' and recipient_player_id = m.author_player_id and message_id = mid;
    return null;
  end if;

  insert into public.notifications (recipient_player_id, kind, thread_id, message_id, actor_player_id, event_count)
  values (m.author_player_id, 'reaction', m.thread_id, mid, reactor, cnt)
  on conflict (recipient_player_id, message_id) where kind = 'reaction'
  do update set
    event_count = excluded.event_count,
    actor_player_id = case when excluded.event_count > public.notifications.event_count
                           then excluded.actor_player_id else public.notifications.actor_player_id end,
    read_at = case when excluded.event_count > public.notifications.event_count
                   then null else public.notifications.read_at end,
    created_at = case when excluded.event_count > public.notifications.event_count
                      then now() else public.notifications.created_at end;
  return null;
end;
$$;

drop trigger if exists feed_reactions_after_change on public.feed_reactions;
create trigger feed_reactions_after_change
  after insert or delete on public.feed_reactions
  for each row execute function public.feed_reactions_after_change();

-- Deletes read notifications older than 15 days and unread ones older than 30. Returns how many.
create or replace function public.purge_old_notifications()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  removed integer;
begin
  delete from public.notifications
    where (read_at is not null and read_at < now() - interval '15 days')
       or (read_at is null and created_at < now() - interval '30 days');
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function public.purge_old_notifications() from public;
revoke execute on function public.purge_old_notifications() from anon, authenticated;

-- Fallback when pg_cron is not available: about 1 in 20 inserts that create notifications also
-- purges. Harmless (and cheap, the table stays tiny) when pg_cron is running as well.
create or replace function public.notifications_after_insert_purge()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if random() < 0.05 then
    perform public.purge_old_notifications();
  end if;
  return null;
end;
$$;

drop trigger if exists notifications_after_insert_purge on public.notifications;
create trigger notifications_after_insert_purge
  after insert on public.notifications
  for each statement execute function public.notifications_after_insert_purge();

-- Daily clean-up at 03:17 UTC through pg_cron. Wrapped so that a project without pg_cron (or
-- without permission to schedule) just skips this step instead of failing the whole file.
do $cron$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'purge-old-notifications';
  perform cron.schedule('purge-old-notifications', '17 3 * * *', 'select public.purge_old_notifications()');
exception when others then
  raise notice 'pg_cron is not available (%). Old notifications are purged on insert instead.', sqlerrm;
end;
$cron$;

-- Members who may be tagged: players with an active member login, except the caller. Names only.
create or replace function public.get_taggable_players()
returns table (player_id bigint, player_name text)
language sql
stable
security definer
set search_path = public
as $$
  select p.id, p.player_name
  from public.players p
  join public.player_accounts a on a.player_id = p.id and a.is_active
  where p.id is distinct from public.current_player_id()
  order by p.player_name;
$$;

revoke all on function public.get_taggable_players() from public;
grant execute on function public.get_taggable_players() to authenticated;

create or replace function public.mark_notification_read(p_id bigint)
returns void
language sql
security definer
set search_path = public
as $$
  update public.notifications set read_at = now()
  where id = p_id and recipient_player_id = public.current_player_id() and read_at is null;
$$;

create or replace function public.mark_all_notifications_read()
returns void
language sql
security definer
set search_path = public
as $$
  update public.notifications set read_at = now()
  where recipient_player_id = public.current_player_id() and read_at is null;
$$;

revoke all on function public.mark_notification_read(bigint) from public;
revoke all on function public.mark_all_notifications_read() from public;
grant execute on function public.mark_notification_read(bigint) to authenticated;
grant execute on function public.mark_all_notifications_read() to authenticated;

alter table public.feed_mentions enable row level security;
alter table public.notifications enable row level security;

-- A tag can be read wherever its message can (RLS on feed_messages hides tags of hidden messages).
drop policy if exists "read feed mentions" on public.feed_mentions;
create policy "read feed mentions"
  on public.feed_mentions for select
  to anon, authenticated
  using (exists (select 1 from public.feed_messages m where m.id = feed_mentions.message_id));

-- Members read only their own notifications. There are no write policies on purpose.
drop policy if exists "members read own notifications" on public.notifications;
create policy "members read own notifications"
  on public.notifications for select
  to authenticated
  using (recipient_player_id = public.current_player_id());

revoke insert, update, delete, truncate, references, trigger on public.feed_mentions from anon, authenticated;
revoke all on public.notifications from anon;
revoke insert, update, delete, truncate, references, trigger on public.notifications from authenticated;
revoke execute on function public.get_taggable_players() from anon;
revoke execute on function public.mark_notification_read(bigint) from anon;
revoke execute on function public.mark_all_notifications_read() from anon;

-- ---------------------------------------------------------------------------------------------
-- FIFA-style cards (teammate ratings)
--
-- Who may do what:
--   * a member (active login with a player) rates teammates through rate_player(); a rating can be
--     changed or removed later, and nobody can rate themselves;
--   * votes are private from other members: a member can read only their own, and staff cannot read
--     the table either. The card numbers come from get_fifa_cards(), which returns averages only.
--     Only an admin can see who rated whom, through admin_rating_raters() / admin_rating_votes()
--     (the Rating Insights tab), and the app says so to members;
--   * a card shows only once 3 or more teammates have rated the player (hard-coded below and in
--     src/utils/fifa-cards.js: keep both in step);
--   * every player has one official role (position + player type) in player_card_overrides, set by
--     staff through staff_set_player_role(); raters never choose a position, and a player with no
--     role yet cannot be rated. The roles are public (they show on the cards);
--   * staff (admin/editor) can also clear all the votes of one rater through staff_clear_rating_votes()
--     if someone is clearly gaming it.
-- Nothing writes to the votes table directly: the insert and update privileges are revoked, so
-- every change goes through rate_player() and the rater is always the caller.
-- ---------------------------------------------------------------------------------------------

alter table public.player_rating_votes enable row level security;
alter table public.player_card_overrides enable row level security;

drop policy if exists "members read own rating votes" on public.player_rating_votes;
create policy "members read own rating votes"
  on public.player_rating_votes for select
  to authenticated
  using (rater_player_id = public.current_player_id());

drop policy if exists "members remove own rating votes" on public.player_rating_votes;
create policy "members remove own rating votes"
  on public.player_rating_votes for delete
  to authenticated
  using (rater_player_id = public.current_player_id());

-- Roles are readable by everyone but written only through staff_set_player_role() (below), which
-- also keeps the existing votes consistent with the new role.
drop policy if exists "staff manage card positions" on public.player_card_overrides;
drop policy if exists "everyone reads player roles" on public.player_card_overrides;
create policy "everyone reads player roles"
  on public.player_card_overrides for select
  to anon, authenticated
  using (true);

revoke all on public.player_rating_votes from anon;
revoke all on public.player_card_overrides from anon;
grant select on public.player_card_overrides to anon;
revoke insert, update, delete, truncate, references, trigger on public.player_card_overrides from authenticated;
revoke insert, update, truncate, references, trigger on public.player_rating_votes from authenticated;

-- Add or change the caller's rating of one teammate. Returns nothing; raises a readable error when
-- refused. The caller is the rater (current_player_id), so the browser never sends a rater. The
-- position is not an input: it is the player's official role, and a player without one cannot be rated.
-- The earlier version took a position argument: drop it so nobody can still call it.
drop function if exists public.rate_player(bigint, text, int, int, int, int, int, int);

create or replace function public.rate_player(
  p_player_id bigint,
  p_pac int,
  p_sho int,
  p_pas int,
  p_dri int,
  p_def int,
  p_phy int
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me bigint := public.current_player_id();
  role_position text;
begin
  if me is null then
    raise exception 'Sign in as a member to rate teammates.' using errcode = '42501';
  end if;
  if p_player_id is null or not exists (select 1 from public.players where id = p_player_id) then
    raise exception 'That player does not exist.' using errcode = 'P0001';
  end if;
  if p_player_id = me then
    raise exception 'You cannot rate yourself.' using errcode = 'P0001';
  end if;
  select o.position into role_position from public.player_card_overrides o where o.player_id = p_player_id;
  if role_position is null then
    raise exception 'This player''s position has not been set yet, so they cannot be rated.' using errcode = 'P0001';
  end if;
  if least(p_pac, p_sho, p_pas, p_dri, p_def, p_phy) < 1
     or greatest(p_pac, p_sho, p_pas, p_dri, p_def, p_phy) > 99
     or p_pac is null or p_sho is null or p_pas is null or p_dri is null or p_def is null or p_phy is null then
    raise exception 'Every rating must be a whole number from 1 to 99.' using errcode = 'P0001';
  end if;

  insert into public.player_rating_votes as v
    (rater_player_id, player_id, position, pac, sho, pas, dri, def, phy)
  values
    (me, p_player_id, role_position, p_pac, p_sho, p_pas, p_dri, p_def, p_phy)
  on conflict (rater_player_id, player_id) do update
    set position = excluded.position,
        pac = excluded.pac, sho = excluded.sho, pas = excluded.pas,
        dri = excluded.dri, def = excluded.def, phy = excluded.phy,
        updated_at = now();
end;
$$;

revoke all on function public.rate_player(bigint, int, int, int, int, int, int) from public;
revoke execute on function public.rate_player(bigint, int, int, int, int, int, int) from anon;
grant execute on function public.rate_player(bigint, int, int, int, int, int, int) to authenticated;

-- Staff: set (or clear, with a null position) a player's official role. Returns how many existing
-- votes about that player were deleted. Goalkeeper and outfield ratings measure different things, so
-- moving a player across that line removes the old votes; any other change just relabels them with
-- the new position. Staff still never read the votes.
create or replace function public.staff_set_player_role(
  p_player_id bigint,
  p_position text,
  p_player_type text default null
)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  removed int := 0;
  clean_type text := nullif(btrim(coalesce(p_player_type, '')), '');
begin
  if not public.is_feed_staff() then
    raise exception 'Only admins and editors can do that.' using errcode = '42501';
  end if;
  if p_player_id is null or not exists (select 1 from public.players where id = p_player_id) then
    raise exception 'That player does not exist.' using errcode = 'P0001';
  end if;

  if p_position is null then
    delete from public.player_card_overrides where player_id = p_player_id;
    return 0;
  end if;
  if p_position not in ('GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'SS', 'ST') then
    raise exception 'That is not a valid position.' using errcode = 'P0001';
  end if;
  if clean_type is not null and char_length(clean_type) > 24 then
    raise exception 'The player type can be at most 24 characters.' using errcode = 'P0001';
  end if;

  insert into public.player_card_overrides as o (player_id, position, player_type, updated_by, updated_at)
  values (p_player_id, p_position, clean_type, auth.uid(), now())
  on conflict (player_id) do update
    set position = excluded.position,
        player_type = excluded.player_type,
        updated_by = excluded.updated_by,
        updated_at = now();

  delete from public.player_rating_votes v
  where v.player_id = p_player_id and (v.position = 'GK') <> (p_position = 'GK');
  get diagnostics removed = row_count;
  update public.player_rating_votes v set position = p_position where v.player_id = p_player_id;
  return removed;
end;
$$;

revoke all on function public.staff_set_player_role(bigint, text, text) from public;
revoke execute on function public.staff_set_player_role(bigint, text, text) from anon;
grant execute on function public.staff_set_player_role(bigint, text, text) to authenticated;

-- Staff moderation: delete every vote cast by one rater (optionally only about one player).
-- Returns how many votes were removed. Staff never get to read the votes themselves.
create or replace function public.staff_clear_rating_votes(p_rater_player_id bigint, p_player_id bigint default null)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  removed int;
begin
  if not public.is_feed_staff() then
    raise exception 'Only admins and editors can do that.' using errcode = '42501';
  end if;
  delete from public.player_rating_votes
  where rater_player_id = p_rater_player_id
    and (p_player_id is null or player_id = p_player_id);
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function public.staff_clear_rating_votes(bigint, bigint) from public;
revoke execute on function public.staff_clear_rating_votes(bigint, bigint) from anon;
grant execute on function public.staff_clear_rating_votes(bigint, bigint) to authenticated;

-- The cards everyone can see: one row per player with 3 or more teammate votes.
--   * goalkeeper votes and outfield votes are never mixed (the six stats mean different things):
--     the side with more votes wins and a tie goes to outfield;
--   * stats are the plain average of that side's votes, rounded to a whole number;
--   * position (and player type) is the player's official role when staff have set one, and that
--     role's side (goalkeeper or outfield) is the one averaged; a player with no role yet falls back to
--     the most-voted position (ties go to the earlier one in the list), which only matters for votes
--     cast before roles existed;
--   * raters is how many votes were counted, and a player needs at least 3 of them.
-- Runs as the owner so it can average votes the caller may not read; it returns no single vote.
-- (Dropped first: the result gained player_type, and a function cannot change its result in place.)
drop function if exists public.get_fifa_cards();

create or replace function public.get_fifa_cards()
returns table (
  player_id bigint,
  player_name text,
  "position" text,
  player_type text,
  pac int,
  sho int,
  pas int,
  dri int,
  def int,
  phy int,
  raters int,
  photo_path text,
  photo_updated_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  with votes as (
    select v.*, (v.position = 'GK') as is_gk from public.player_rating_votes v
  ),
  sides as (
    select votes.player_id, votes.is_gk, count(*) as n from votes group by votes.player_id, votes.is_gk
  ),
  -- The official role's side wins when there is one; otherwise the side with more votes (tie: outfield).
  winner as (
    select distinct on (sides.player_id) sides.player_id, sides.is_gk
    from sides
    left join public.player_card_overrides o on o.player_id = sides.player_id
    order by
      sides.player_id,
      (o.position is not null and (o.position = 'GK') = sides.is_gk) desc,
      sides.n desc,
      sides.is_gk asc
  ),
  -- The role only applies on the side being averaged (always true once staff_set_player_role has
  -- run, which removes votes from the other side).
  chosen as (
    select
      w.player_id,
      w.is_gk,
      case when (o.position = 'GK') = w.is_gk then o.position end as override_position
    from winner w
    left join public.player_card_overrides o on o.player_id = w.player_id
  ),
  counted as (
    select
      v.player_id,
      count(*)::int as raters,
      round(avg(v.pac))::int as pac,
      round(avg(v.sho))::int as sho,
      round(avg(v.pas))::int as pas,
      round(avg(v.dri))::int as dri,
      round(avg(v.def))::int as def,
      round(avg(v.phy))::int as phy
    from votes v
    join chosen c on c.player_id = v.player_id and c.is_gk = v.is_gk
    group by v.player_id
  ),
  position_counts as (
    select v.player_id, v.position, count(*) as n
    from votes v
    join chosen c on c.player_id = v.player_id and c.is_gk = v.is_gk
    group by v.player_id, v.position
  ),
  top_position as (
    select distinct on (pc.player_id) pc.player_id, pc.position
    from position_counts pc
    order by
      pc.player_id,
      pc.n desc,
      array_position(array['GK', 'CB', 'LB', 'RB', 'CDM', 'CM', 'CAM', 'LM', 'RM', 'LW', 'RW', 'SS', 'ST'], pc.position)
  )
  select
    p.id,
    p.player_name,
    coalesce(c.override_position, t.position),
    o.player_type,
    k.pac, k.sho, k.pas, k.dri, k.def, k.phy,
    k.raters,
    mp.photo_path,
    mp.photo_updated_at
  from counted k
  join chosen c on c.player_id = k.player_id
  join top_position t on t.player_id = k.player_id
  join public.players p on p.id = k.player_id
  left join public.player_card_overrides o on o.player_id = k.player_id
  left join public.member_profiles mp on mp.player_id = p.id
  where k.raters >= 3
  order by p.player_name;
$$;

revoke all on function public.get_fifa_cards() from public;
grant execute on function public.get_fifa_cards() to anon, authenticated;

-- The FIFA Cards "waiting for ratings" list: every player who can be rated (tracked, with an official
-- role) and how many teammates have rated them so far, with no stats. The app shows the ones that do not
-- have a card yet as "?" placeholders. Only votes on the role's side (goalkeeper or outfield) count, the
-- same as in get_fifa_cards. Runs as the owner (members cannot read other people's votes) and returns
-- only a count, never who rated.
create or replace function public.get_fifa_card_waitlist()
returns table (
  player_id bigint,
  player_name text,
  "position" text,
  player_type text,
  raters int,
  photo_path text,
  photo_updated_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    p.id,
    p.player_name,
    o.position,
    o.player_type,
    (
      select count(*)::int
      from public.player_rating_votes v
      where v.player_id = p.id and (v.position = 'GK') = (o.position = 'GK')
    ),
    mp.photo_path,
    mp.photo_updated_at
  from public.player_card_overrides o
  join public.players p on p.id = o.player_id
  left join public.member_profiles mp on mp.player_id = p.id
  where p.is_tracked
  order by p.player_name;
$$;

revoke all on function public.get_fifa_card_waitlist() from public;
grant execute on function public.get_fifa_card_waitlist() to anon, authenticated;

-- How many players each member has rated, for the "N players rated" and "Top rater" badges. It
-- returns only a name and a count: never who was rated, the position or any number. Open to guests
-- like get_fifa_cards(); members who have rated nobody are not listed.
create or replace function public.get_rater_counts()
returns table (
  player_name text,
  rated int
)
language sql
stable
security definer
set search_path = public
as $$
  select p.player_name, count(*)::int
  from public.player_rating_votes v
  join public.players p on p.id = v.rater_player_id
  group by p.player_name;
$$;

revoke all on function public.get_rater_counts() from public;
grant execute on function public.get_rater_counts() to anon, authenticated;

-- Admins Corner "Rating Insights": which members rated whom, and what they gave. Admin only (not
-- editors): members rate on the understanding that other members cannot see individual ratings, and
-- the app tells them an admin can. Both functions return nothing to anyone else.
-- Every member with a login (a player_accounts row), with how many players they have rated. It is
-- computed on every call, so a login added later shows up straight away.
create or replace function public.admin_rating_raters()
returns table (player_id bigint, player_name text, is_active boolean, ratings_given int)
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
      p.id,
      p.player_name,
      a.is_active,
      (select count(*)::int from public.player_rating_votes v where v.rater_player_id = p.id)
    from public.player_accounts a
    join public.players p on p.id = a.player_id
    order by p.player_name;
end;
$$;

revoke all on function public.admin_rating_raters() from public;
revoke execute on function public.admin_rating_raters() from anon;
grant execute on function public.admin_rating_raters() to authenticated;

-- Every rating one member has given, with the rated player's name and photo.
create or replace function public.admin_rating_votes(p_rater_player_id bigint)
returns table (
  player_id bigint,
  player_name text,
  "position" text,
  pac int,
  sho int,
  pas int,
  dri int,
  def int,
  phy int,
  updated_at timestamptz,
  photo_path text,
  photo_updated_at timestamptz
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
      p.id,
      p.player_name,
      v.position,
      v.pac::int, v.sho::int, v.pas::int, v.dri::int, v.def::int, v.phy::int,
      v.updated_at,
      mp.photo_path,
      mp.photo_updated_at
    from public.player_rating_votes v
    join public.players p on p.id = v.player_id
    left join public.member_profiles mp on mp.player_id = p.id
    where v.rater_player_id = p_rater_player_id
    order by p.player_name;
end;
$$;

revoke all on function public.admin_rating_votes(bigint) from public;
revoke execute on function public.admin_rating_votes(bigint) from anon;
grant execute on function public.admin_rating_votes(bigint) to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Member activity (how often signed-in members visit)
--
-- The app calls record_member_visit() when a signed-in member opens it (and again when a tab that
-- stayed open comes back after a while). It only ever records the caller's own player: guests cannot
-- call it, and a staff login with no player is ignored. One row per member per day (UTC); `visits`
-- goes up only when the last ping was more than 30 minutes ago, so reloads do not inflate it.
-- Nobody can read or write member_activity directly: admins read it through admin_member_activity().
-- ---------------------------------------------------------------------------------------------

alter table public.member_activity enable row level security;
revoke all on public.member_activity from anon, authenticated;

create or replace function public.record_member_visit()
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me bigint := public.current_player_id();
begin
  if me is null then
    return;
  end if;
  insert into public.member_activity as a (player_id, day, visits, first_seen, last_seen)
  values (me, (now() at time zone 'utc')::date, 1, now(), now())
  on conflict (player_id, day) do update
    set visits = a.visits + case when now() - a.last_seen > interval '30 minutes' then 1 else 0 end,
        last_seen = now();
end;
$$;

revoke all on function public.record_member_visit() from public;
revoke execute on function public.record_member_visit() from anon;
grant execute on function public.record_member_visit() to authenticated;

-- Admin only: per member with a login, visits and active days over the last 7 and 30 days, all-time
-- totals and the last time they were seen. Members who were never seen come back with zeros.
create or replace function public.admin_member_activity()
returns table (
  player_name text,
  visits_7d int,
  visits_30d int,
  active_days_30d int,
  total_visits int,
  active_days int,
  first_seen timestamptz,
  last_seen timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  today date := (now() at time zone 'utc')::date;
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'admin only' using errcode = '42501';
  end if;
  return query
    select
      p.player_name,
      coalesce(sum(m.visits) filter (where m.day > today - 7), 0)::int,
      coalesce(sum(m.visits) filter (where m.day > today - 30), 0)::int,
      (count(m.day) filter (where m.day > today - 30))::int,
      coalesce(sum(m.visits), 0)::int,
      count(m.day)::int,
      min(m.first_seen),
      max(m.last_seen)
    from public.player_accounts a
    join public.players p on p.id = a.player_id
    left join public.member_activity m on m.player_id = p.id
    group by p.id, p.player_name
    order by p.player_name;
end;
$$;

revoke all on function public.admin_member_activity() from public;
revoke execute on function public.admin_member_activity() from anon;
grant execute on function public.admin_member_activity() to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Draft lineups (Create Lineup)
--
--   * everyone, even signed out, can read a match's lineup;
--   * nobody writes the table directly: save_match_lineup() lets a member (a login linked to a
--     player) or staff (admin/editor) replace the lineup of a match that is not final yet. It stamps
--     who saved it, so nobody can save as someone else;
--   * members are locked out once match day is over (the day after the match date, in UTC, which
--     leaves room for every timezone); staff can edit until the match is saved as played or cancelled;
--   * the lineup is deleted when its match is saved as played or cancelled, and a daily clean-up
--     removes any left more than 14 days after the match.
-- ---------------------------------------------------------------------------------------------

alter table public.match_lineups enable row level security;

drop policy if exists "public read match lineups" on public.match_lineups;
create policy "public read match lineups"
  on public.match_lineups for select
  to authenticated, anon
  using (true);

-- True for a payload of the shape the app saves; keeps junk and oversized data out of the table.
create or replace function public.is_valid_lineup_payload(p jsonb)
returns boolean
language sql
immutable
as $$
  select coalesce(jsonb_typeof(p) = 'object', false)
    and pg_column_size(p) <= 4000
    and (p->>'mode') in ('8v8', '9v9')
    and jsonb_typeof(p->'team1') = 'array'
    and jsonb_typeof(p->'team2') = 'array'
    and jsonb_array_length(p->'team1') <= 12
    and jsonb_array_length(p->'team2') <= 12
    and char_length(coalesce(p->>'team1Color', '')) between 1 and 12
    and char_length(coalesce(p->>'team2Color', '')) between 1 and 12
    and not exists (
      select 1
      from jsonb_array_elements((p->'team1') || (p->'team2')) as slot
      where jsonb_typeof(slot) is distinct from 'object'
         or jsonb_typeof(slot->'name') is distinct from 'string'
         or jsonb_typeof(slot->'position') is distinct from 'string'
         or char_length(slot->>'name') > 60
         or char_length(slot->>'position') > 4
    );
$$;

-- Saves (replaces) the lineup of a match. Returns the time it was saved.
create or replace function public.save_match_lineup(in_match_id text, in_payload jsonb)
returns timestamptz
language plpgsql
security definer
set search_path = public
as $$
declare
  match_row record;
  caller_player bigint;
  caller_is_staff boolean;
  saved_at timestamptz;
begin
  if auth.uid() is null then
    raise exception 'Sign in to save a lineup.' using errcode = '42501';
  end if;
  caller_player := public.current_player_id();
  caller_is_staff := coalesce(public.get_my_role() in ('admin', 'editor'), false);
  if caller_player is null and not caller_is_staff then
    raise exception 'Only members can save a lineup.' using errcode = '42501';
  end if;

  select match_date, match_played, match_cancelled into match_row
  from public.weekly_tracker_matches where id = in_match_id;
  if not found then
    raise exception 'That match does not exist.' using errcode = 'P0001';
  end if;
  if match_row.match_played or match_row.match_cancelled then
    raise exception 'That match is already final, so its lineup is closed.' using errcode = 'P0001';
  end if;
  if not caller_is_staff and (now() at time zone 'utc')::date > match_row.match_date + 1 then
    raise exception 'Match day is over, so the lineup is locked. Ask an admin to change it.' using errcode = '42501';
  end if;
  if not coalesce(public.is_valid_lineup_payload(in_payload), false) then
    raise exception 'That lineup could not be saved: it is not in the expected format.' using errcode = 'P0001';
  end if;

  insert into public.match_lineups(match_id, payload, updated_by_player_id, updated_by_user_id)
  values (in_match_id, in_payload, caller_player, auth.uid())
  on conflict (match_id) do update
    set payload = excluded.payload,
        updated_by_player_id = excluded.updated_by_player_id,
        updated_by_user_id = excluded.updated_by_user_id,
        updated_at = now()
  returning updated_at into saved_at;
  return saved_at;
end;
$$;

revoke all on function public.save_match_lineup(text, jsonb) from public;
revoke execute on function public.save_match_lineup(text, jsonb) from anon;
grant execute on function public.save_match_lineup(text, jsonb) to authenticated;

-- Staff only: removes a match's lineup.
create or replace function public.clear_match_lineup(in_match_id text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not coalesce(public.get_my_role() in ('admin', 'editor'), false) then
    raise exception 'Only admins can clear a lineup.' using errcode = '42501';
  end if;
  delete from public.match_lineups where match_id = in_match_id;
end;
$$;

revoke all on function public.clear_match_lineup(text) from public;
revoke execute on function public.clear_match_lineup(text) from anon;
grant execute on function public.clear_match_lineup(text) to authenticated;

-- The plan is no longer needed once the real entry exists (played) or the match is off (cancelled).
create or replace function public.drop_lineup_when_match_final()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.match_played or new.match_cancelled then
    delete from public.match_lineups where match_id = new.id;
  end if;
  return null;
end;
$$;

drop trigger if exists drop_lineup_when_match_final on public.weekly_tracker_matches;
create trigger drop_lineup_when_match_final
  after insert or update on public.weekly_tracker_matches
  for each row execute function public.drop_lineup_when_match_final();

-- Safety net for matches that are never finalised: lineups more than 14 days past their match date.
create or replace function public.purge_stale_match_lineups()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  removed integer;
begin
  delete from public.match_lineups l
  using public.weekly_tracker_matches m
  where m.id = l.match_id
    and m.match_date < (now() at time zone 'utc')::date - 14;
  get diagnostics removed = row_count;
  return removed;
end;
$$;

revoke all on function public.purge_stale_match_lineups() from public;
revoke execute on function public.purge_stale_match_lineups() from anon, authenticated;

-- Fallback when pg_cron is not available: about 1 in 20 saves also purges.
create or replace function public.match_lineups_after_insert_purge()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if random() < 0.05 then
    perform public.purge_stale_match_lineups();
  end if;
  return null;
end;
$$;

drop trigger if exists match_lineups_after_insert_purge on public.match_lineups;
create trigger match_lineups_after_insert_purge
  after insert on public.match_lineups
  for each statement execute function public.match_lineups_after_insert_purge();

do $cron$
begin
  create extension if not exists pg_cron;
  perform cron.unschedule(jobid) from cron.job where jobname = 'purge-stale-match-lineups';
  perform cron.schedule('purge-stale-match-lineups', '23 3 * * *', 'select public.purge_stale_match_lineups()');
exception when others then
  raise notice 'pg_cron is not available (%). Stale lineups are purged on insert instead.', sqlerrm;
end;
$cron$;

-- Tell the members when a lineup is first posted for a match (not on every edit): one notification
-- each, except for whoever posted it. Clearing the lineup and posting again does not notify twice,
-- because of the unique index on (recipient, match) for lineup rows.
create or replace function public.notify_lineup_posted()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.notifications(recipient_player_id, kind, match_id, actor_player_id)
  select a.player_id, 'lineup', new.match_id, new.updated_by_player_id
  from public.player_accounts a
  where a.is_active and a.player_id is distinct from new.updated_by_player_id
  on conflict do nothing;
  return null;
end;
$$;

revoke all on function public.notify_lineup_posted() from public;

drop trigger if exists notify_lineup_posted on public.match_lineups;
create trigger notify_lineup_posted
  after insert on public.match_lineups
  for each row execute function public.notify_lineup_posted();

notify pgrst, 'reload schema';

-- Admins Corner "Rating Insights", "Rated by whom": every rating given to anyone, with who gave it.
-- Admin only, like the two functions above. One call feeds both the per-player counts and the cards.
create or replace function public.admin_all_rating_votes()
returns table (
  rater_player_id bigint,
  rater_name text,
  player_id bigint,
  player_name text,
  "position" text,
  pac int,
  sho int,
  pas int,
  dri int,
  def int,
  phy int,
  updated_at timestamptz,
  photo_path text,
  photo_updated_at timestamptz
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
      v.rater_player_id,
      r.player_name,
      p.id,
      p.player_name,
      v.position,
      v.pac::int, v.sho::int, v.pas::int, v.dri::int, v.def::int, v.phy::int,
      v.updated_at,
      mp.photo_path,
      mp.photo_updated_at
    from public.player_rating_votes v
    join public.players p on p.id = v.player_id
    join public.players r on r.id = v.rater_player_id
    left join public.member_profiles mp on mp.player_id = p.id
    order by p.player_name, r.player_name;
end;
$$;

revoke all on function public.admin_all_rating_votes() from public;
revoke execute on function public.admin_all_rating_votes() from anon;
grant execute on function public.admin_all_rating_votes() to authenticated;

-- Birthday celebrations: everyone can read them (guests see the celebration too); only admins can
-- add, change or delete them (Admins Corner > Birthdays).
alter table public.birthday_celebrations enable row level security;

drop policy if exists "public read birthday celebrations" on public.birthday_celebrations;
create policy "public read birthday celebrations"
  on public.birthday_celebrations for select
  to authenticated, anon
  using (true);

drop policy if exists "admins can mutate birthday celebrations" on public.birthday_celebrations;
create policy "admins can mutate birthday celebrations"
  on public.birthday_celebrations for all
  to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

-- ---------------------------------------------------------------------------------------------
-- Ballon d'Or (tables are in schema.sql)
--
--   * Settings (title, points, places) and the nominee list are public once a season leaves
--     "draft": they hold nothing secret. Admins can edit every row directly (Admins Corner, or SQL).
--   * Votes are private. A member reads only their own ballot and writes it only through
--     cast_ballon_dor_votes(), so the voter is always the caller. Self-votes are allowed. Only an
--     admin can see who voted for whom (admin_ballon_dor_votes) and the live standings.
--   * The results page reads get_ballon_dor_results(), open to guests, which returns only the places
--     already revealed. Hidden places never leave the database: tallies are not in any public table.
--   * Reveal times (ballon_dor_reveals) are admin only; the public function applies them.
-- ---------------------------------------------------------------------------------------------

alter table public.ballon_dor_seasons enable row level security;
alter table public.ballon_dor_nominees enable row level security;
alter table public.ballon_dor_votes enable row level security;
alter table public.ballon_dor_reveals enable row level security;

drop policy if exists "public read open ballon dor seasons" on public.ballon_dor_seasons;
create policy "public read open ballon dor seasons"
  on public.ballon_dor_seasons for select
  to anon, authenticated
  using (status <> 'draft');

drop policy if exists "admins manage ballon dor seasons" on public.ballon_dor_seasons;
create policy "admins manage ballon dor seasons"
  on public.ballon_dor_seasons for all
  to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "public read open ballon dor nominees" on public.ballon_dor_nominees;
create policy "public read open ballon dor nominees"
  on public.ballon_dor_nominees for select
  to anon, authenticated
  using (
    exists (
      select 1 from public.ballon_dor_seasons s
      where s.season_year = ballon_dor_nominees.season_year and s.status <> 'draft'
    )
  );

drop policy if exists "admins manage ballon dor nominees" on public.ballon_dor_nominees;
create policy "admins manage ballon dor nominees"
  on public.ballon_dor_nominees for all
  to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

drop policy if exists "members read own ballon dor votes" on public.ballon_dor_votes;
create policy "members read own ballon dor votes"
  on public.ballon_dor_votes for select
  to authenticated
  using (voter_player_id = public.current_player_id());

drop policy if exists "admins manage ballon dor reveals" on public.ballon_dor_reveals;
create policy "admins manage ballon dor reveals"
  on public.ballon_dor_reveals for all
  to authenticated
  using (public.current_user_role() = 'admin')
  with check (public.current_user_role() = 'admin');

revoke insert, update, delete, truncate, references, trigger on public.ballon_dor_seasons from anon;
revoke insert, update, delete, truncate, references, trigger on public.ballon_dor_nominees from anon;
revoke all on public.ballon_dor_votes from anon;
revoke all on public.ballon_dor_reveals from anon;
revoke insert, update, delete, truncate, references, trigger on public.ballon_dor_votes from authenticated;

-- tiebreak_order is the admin's private call between players level on votes: members must not be able
-- to read it (it would show who is tied before the results are released). Everything else on a nominee
-- is public, so only that column is left out of the read grant. Admins read it through
-- admin_ballon_dor_standings() and write it with a plain update.
revoke select on public.ballon_dor_nominees from anon, authenticated;
grant select (season_year, player_id, matches_played, weekend_matches, weekday_matches, goals, hat_tricks, wins, clean_sheets, is_goalkeeper, win_pct, is_manual, created_at)
  on public.ballon_dor_nominees to anon, authenticated;

-- The tally for one season, best first: points are first/second/third-choice votes times the season's
-- points. Ties on points go to more first-place votes, then more second-place votes, then more third-place
-- votes, then more matches played that season, then the admin's tiebreak_order (lower first), then name,
-- so every nominee always has a distinct place. `is_tied` is true while players are still level on all of
-- those and the admin has not separated them.
-- Internal: it exposes every tally, so nobody can call it directly. The admin and results functions
-- below call it with the owner's rights.
create or replace function public.ballon_dor_standings(p_season int)
returns table (
  player_id bigint,
  player_name text,
  points int,
  first_votes int,
  second_votes int,
  third_votes int,
  total_votes int,
  place int,
  is_tied boolean
)
language sql
stable
security definer
set search_path = public
as $$
  with tally as (
    select
      n.player_id as pid,
      n.tiebreak_order as tb,
      coalesce(n.matches_played, 0) as mp,
      (count(*) filter (where v.choice = 1))::int as c1,
      (count(*) filter (where v.choice = 2))::int as c2,
      (count(*) filter (where v.choice = 3))::int as c3
    from public.ballon_dor_nominees n
    left join public.ballon_dor_votes v
      on v.season_year = n.season_year and v.nominee_player_id = n.player_id
    where n.season_year = p_season
    group by n.player_id, n.tiebreak_order, n.matches_played
  ),
  scored as (
    select
      t.pid, t.tb, t.mp, t.c1, t.c2, t.c3,
      (t.c1 * s.points_first + t.c2 * s.points_second + t.c3 * s.points_third)::int as pts
    from tally t
    cross join public.ballon_dor_seasons s
    where s.season_year = p_season
  )
  select
    sc.pid,
    p.player_name,
    sc.pts,
    sc.c1,
    sc.c2,
    sc.c3,
    sc.c1 + sc.c2 + sc.c3,
    (row_number() over (order by sc.pts desc, sc.c1 desc, sc.c2 desc, sc.c3 desc, sc.mp desc, sc.tb asc nulls last, p.player_name))::int,
    (count(*) over (partition by sc.pts, sc.c1, sc.c2, sc.c3, sc.mp, coalesce(sc.tb, -1)) > 1)
  from scored sc
  join public.players p on p.id = sc.pid
  order by 8;
$$;

revoke all on function public.ballon_dor_standings(int) from public;
revoke execute on function public.ballon_dor_standings(int) from anon, authenticated;

-- The database clock, for the voting countdown: a phone with a wrong clock would otherwise show a
-- wrong time left. Anyone may ask; it reveals nothing but the time.
create or replace function public.ballon_dor_server_time()
returns timestamptz
language sql
stable
as $$
  select now();
$$;

revoke all on function public.ballon_dor_server_time() from public;
grant execute on function public.ballon_dor_server_time() to anon, authenticated;

-- Is voting open right now for a season? Status must be "voting" and the cut-off (if any) not passed,
-- judged by the database clock. The one place that decides it: the cast function and the votes trigger
-- both use it, so a vote cannot get in after "Stop voting" or after the cut-off.
create or replace function public.ballon_dor_voting_open(p_season int)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select s.status = 'voting' and (s.voting_closes_at is null or s.voting_closes_at > now())
     from public.ballon_dor_seasons s where s.season_year = p_season),
    false
  );
$$;

revoke all on function public.ballon_dor_voting_open(int) from public;
revoke execute on function public.ballon_dor_voting_open(int) from anon;
grant execute on function public.ballon_dor_voting_open(int) to authenticated;

-- Safety net below the functions: nothing can insert or change a vote row unless voting is open
-- (deleting stays possible for the admin's "clear votes"). This holds even for a crafted call.
create or replace function public.ballon_dor_guard_votes()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.ballon_dor_voting_open(new.season_year) then
    raise exception 'Voting is closed for this season.' using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists ballon_dor_guard_votes on public.ballon_dor_votes;
create trigger ballon_dor_guard_votes
  before insert or update on public.ballon_dor_votes
  for each row execute function public.ballon_dor_guard_votes();

-- Cast or change the caller's ballot: first, second and third choice, all three at once, only while
-- voting is open. The caller is the voter (current_player_id); the browser never sends one. A member
-- may pick themselves; the three picks must be different nominees.
create or replace function public.cast_ballon_dor_votes(
  p_season int,
  p_first bigint,
  p_second bigint,
  p_third bigint
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  me bigint := public.current_player_id();
begin
  if me is null then
    raise exception 'Sign in as a member to vote.' using errcode = '42501';
  end if;
  if not public.ballon_dor_voting_open(p_season) then
    raise exception 'Voting is closed for this season.' using errcode = 'P0001';
  end if;
  if p_first is null or p_second is null or p_third is null then
    raise exception 'Pick a first, a second and a third choice.' using errcode = 'P0001';
  end if;
  if p_first = p_second or p_first = p_third or p_second = p_third then
    raise exception 'Pick three different players.' using errcode = 'P0001';
  end if;
  if (
    select count(*) from public.ballon_dor_nominees n
    where n.season_year = p_season and n.player_id in (p_first, p_second, p_third)
  ) <> 3 then
    raise exception 'Every choice must be one of the nominees.' using errcode = 'P0001';
  end if;

  delete from public.ballon_dor_votes v where v.season_year = p_season and v.voter_player_id = me;
  insert into public.ballon_dor_votes (season_year, voter_player_id, choice, nominee_player_id)
  values (p_season, me, 1, p_first), (p_season, me, 2, p_second), (p_season, me, 3, p_third);
end;
$$;

revoke all on function public.cast_ballon_dor_votes(int, bigint, bigint, bigint) from public;
revoke execute on function public.cast_ballon_dor_votes(int, bigint, bigint, bigint) from anon;
grant execute on function public.cast_ballon_dor_votes(int, bigint, bigint, bigint) to authenticated;

-- The results page. Open to guests. Returns the published places that are visible right now:
-- all of them once the season is "final", while "revealing" only those whose reveal time has passed,
-- and nothing in any other status. Places are numbers (1 = winner), best first.
-- The result columns changed (is_goalkeeper), and Postgres cannot change them in place.
drop function if exists public.get_ballon_dor_results(int);
create or replace function public.get_ballon_dor_results(p_season int)
returns table (
  place int,
  player_id bigint,
  player_name text,
  points int,
  first_votes int,
  second_votes int,
  third_votes int,
  matches_played int,
  goals int,
  hat_tricks int,
  wins int,
  win_pct numeric,
  clean_sheets int,
  is_goalkeeper boolean,
  photo_path text,
  photo_updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_status text;
  v_places int;
begin
  select s.status, s.places_to_publish into v_status, v_places
  from public.ballon_dor_seasons s where s.season_year = p_season;
  if v_status is null or v_status not in ('revealing', 'final') then
    return;
  end if;
  return query
    select
      st.place,
      st.player_id,
      st.player_name,
      st.points,
      st.first_votes,
      st.second_votes,
      st.third_votes,
      n.matches_played,
      n.goals,
      n.hat_tricks,
      n.wins,
      n.win_pct::numeric,
      n.clean_sheets,
      n.is_goalkeeper,
      mp.photo_path,
      mp.photo_updated_at
    from public.ballon_dor_standings(p_season) st
    join public.ballon_dor_nominees n on n.season_year = p_season and n.player_id = st.player_id
    left join public.ballon_dor_reveals r on r.season_year = p_season and r.place = st.place
    left join public.member_profiles mp on mp.player_id = st.player_id
    where st.place <= v_places
      and (v_status = 'final' or (r.reveal_at is not null and r.reveal_at <= now()))
    order by st.place;
end;
$$;

revoke all on function public.get_ballon_dor_results(int) from public;
grant execute on function public.get_ballon_dor_results(int) to anon, authenticated;

-- Admin only: the whole results table as it stands right now (every published place, with points), whatever
-- the season's status and whether or not any place has been revealed. Same columns as get_ballon_dor_results,
-- so the results page can show it as a preview. Members and guests get nothing from it.
create or replace function public.admin_ballon_dor_results_preview(p_season int)
returns table (
  place int,
  player_id bigint,
  player_name text,
  points int,
  first_votes int,
  second_votes int,
  third_votes int,
  matches_played int,
  goals int,
  hat_tricks int,
  wins int,
  win_pct numeric,
  clean_sheets int,
  is_goalkeeper boolean,
  photo_path text,
  photo_updated_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_places int;
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'admin only' using errcode = '42501';
  end if;
  select s.places_to_publish into v_places from public.ballon_dor_seasons s where s.season_year = p_season;
  if v_places is null then
    return;
  end if;
  return query
    select
      st.place,
      st.player_id,
      st.player_name,
      st.points,
      st.first_votes,
      st.second_votes,
      st.third_votes,
      n.matches_played,
      n.goals,
      n.hat_tricks,
      n.wins,
      n.win_pct::numeric,
      n.clean_sheets,
      n.is_goalkeeper,
      mp.photo_path,
      mp.photo_updated_at
    from public.ballon_dor_standings(p_season) st
    join public.ballon_dor_nominees n on n.season_year = p_season and n.player_id = st.player_id
    left join public.member_profiles mp on mp.player_id = st.player_id
    where st.place <= v_places
    order by st.place;
end;
$$;

revoke all on function public.admin_ballon_dor_results_preview(int) from public;
revoke execute on function public.admin_ballon_dor_results_preview(int) from anon;
grant execute on function public.admin_ballon_dor_results_preview(int) to authenticated;

-- ----- Admin only (admins, not editors): every function below returns or changes nothing for anyone else.

-- Start a season. With no p_copy_from it copies the settings (title, cut-off, points, places, tab
-- labels) of the latest earlier season, or uses the defaults when there is none. Status starts as
-- "draft" and both tabs start hidden.
create or replace function public.admin_ballon_dor_create_season(p_season int, p_copy_from int default null)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_source int;
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if exists (select 1 from public.ballon_dor_seasons s where s.season_year = p_season) then
    raise exception 'Season % already exists.', p_season using errcode = 'P0001';
  end if;
  v_source := coalesce(
    p_copy_from,
    (select max(s.season_year) from public.ballon_dor_seasons s where s.season_year < p_season)
  );
  insert into public.ballon_dor_seasons
    (season_year, title, eligibility_pct, eligibility_basis, points_first, points_second, points_third, places_to_publish,
     voting_tab_label, results_tab_label)
  select p_season, s.title, s.eligibility_pct, s.eligibility_basis, s.points_first, s.points_second, s.points_third, s.places_to_publish,
         s.voting_tab_label, s.results_tab_label
  from public.ballon_dor_seasons s
  where s.season_year = v_source;
  if not found then
    insert into public.ballon_dor_seasons (season_year) values (p_season);
  end if;
end;
$$;

revoke all on function public.admin_ballon_dor_create_season(int, int) from public;
revoke execute on function public.admin_ballon_dor_create_season(int, int) from anon;
grant execute on function public.admin_ballon_dor_create_season(int, int) to authenticated;

-- (Re)build the nominee list from that season's stats_leaderboard_players rows. Weekend and weekday
-- matches are judged separately. The reference (100%) is, by eligibility_basis, either the top
-- attendee's matches in each kind (top_attendee) or the number of games played that season in each
-- kind (all_games, from attendance_leaderboard_summary). A player is a nominee when they reached
-- eligibility_pct of the reference in either one (rounded up: 50% of 27 is 14). A player who qualifies
-- on both is still one nominee. Only while the season is a draft; after that the list is
-- frozen (edit single nominees instead). Nominees added by hand (is_manual) are kept. Resolves to how
-- many nominees the season has afterwards.
create or replace function public.admin_ballon_dor_build_nominees(p_season int)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_pct int;
  v_basis text;
  v_ref_weekend int;
  v_ref_weekday int;
  v_min_weekend int;
  v_min_weekday int;
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'admin only' using errcode = '42501';
  end if;
  select s.status, s.eligibility_pct, s.eligibility_basis into v_status, v_pct, v_basis
  from public.ballon_dor_seasons s where s.season_year = p_season;
  if v_status is null then
    raise exception 'Create the season first.' using errcode = 'P0001';
  end if;
  if v_status <> 'draft' then
    raise exception 'The nominee list is frozen once voting has opened.' using errcode = 'P0001';
  end if;
  if not exists (
    select 1 from public.stats_leaderboard_players l where l.season_year = p_season and l.matches > 0
  ) then
    raise exception 'The database has no player stats for % yet.', p_season using errcode = 'P0001';
  end if;

  if v_basis = 'all_games' then
    select a.weekend_games, a.midweek_games into v_ref_weekend, v_ref_weekday
    from public.attendance_leaderboard_summary a where a.season_year = p_season;
    if not found or coalesce(v_ref_weekend, 0) + coalesce(v_ref_weekday, 0) = 0 then
      raise exception 'The database has no game counts for % yet (attendance summary).', p_season using errcode = 'P0001';
    end if;
  else
    -- The join to players is only there because a vote needs a player id; there is no other filter.
    select max(l.weekend_matches), max(l.weekday_matches) into v_ref_weekend, v_ref_weekday
    from public.stats_leaderboard_players l
    join public.players pl on pl.player_name = l.player_name
    where l.season_year = p_season and l.matches > 0;
  end if;
  v_min_weekend := ceil(coalesce(v_ref_weekend, 0) * v_pct / 100.0)::int;
  v_min_weekday := ceil(coalesce(v_ref_weekday, 0) * v_pct / 100.0)::int;

  delete from public.ballon_dor_nominees n where n.season_year = p_season and not n.is_manual;
  insert into public.ballon_dor_nominees
    (season_year, player_id, matches_played, weekend_matches, weekday_matches, goals, hat_tricks, wins, clean_sheets, is_goalkeeper)
  select p_season, pl.id, l.matches, l.weekend_matches, l.weekday_matches, l.goals, l.hat_tricks, l.wins, l.clean_sheets,
         public.ballon_dor_is_goalkeeper(pl.id, p_season)
  from public.stats_leaderboard_players l
  join public.players pl on pl.player_name = l.player_name
  where l.season_year = p_season and l.matches > 0
    and (
      (l.weekend_matches > 0 and l.weekend_matches >= v_min_weekend)
      or (l.weekday_matches > 0 and l.weekday_matches >= v_min_weekday)
    )
  on conflict (season_year, player_id) do nothing;

  return (select count(*)::int from public.ballon_dor_nominees n where n.season_year = p_season);
end;
$$;

revoke all on function public.admin_ballon_dor_build_nominees(int) from public;
revoke execute on function public.admin_ballon_dor_build_nominees(int) from anon;
grant execute on function public.admin_ballon_dor_build_nominees(int) to authenticated;

-- Move a season along: draft -> voting -> closed -> revealing -> final, with the way back one step
-- (voting -> draft only while nobody has voted; revealing -> closed hides everything again).
-- Opening voting needs at least 3 nominees and no more places to publish than nominees.
create or replace function public.admin_ballon_dor_set_status(p_season int, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_status text;
  v_places int;
  v_nominees int;
  v_votes int;
  v_closes timestamptz;
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'admin only' using errcode = '42501';
  end if;
  select s.status, s.places_to_publish, s.voting_closes_at into v_status, v_places, v_closes
  from public.ballon_dor_seasons s where s.season_year = p_season for update;
  if v_status is null then
    raise exception 'That season does not exist.' using errcode = 'P0001';
  end if;
  if p_status = v_status then
    return;
  end if;
  if not (
    (v_status = 'draft' and p_status = 'voting')
    or (v_status = 'voting' and p_status in ('closed', 'draft'))
    or (v_status = 'closed' and p_status in ('voting', 'revealing'))
    or (v_status = 'revealing' and p_status in ('closed', 'final'))
    or (v_status = 'final' and p_status = 'revealing')
  ) then
    raise exception 'A season cannot go from % to %.', v_status, p_status using errcode = 'P0001';
  end if;

  select count(*)::int into v_nominees from public.ballon_dor_nominees n where n.season_year = p_season;
  select count(*)::int into v_votes from public.ballon_dor_votes v where v.season_year = p_season;
  if v_status = 'draft' and p_status = 'voting' then
    if v_nominees < 3 then
      raise exception 'Build the nominee list first (at least 3 nominees).' using errcode = 'P0001';
    end if;
    if v_places > v_nominees then
      raise exception 'Places to publish (%) is more than the nominees (%).', v_places, v_nominees using errcode = 'P0001';
    end if;
  end if;
  if p_status = 'voting' and v_closes is not null and v_closes <= now() then
    raise exception 'The voting cut-off has already passed. Set a new cut-off time (or clear it) before opening voting.' using errcode = 'P0001';
  end if;
  if p_status = 'draft' and v_votes > 0 then
    raise exception 'Votes have been cast, so the season cannot go back to draft.' using errcode = 'P0001';
  end if;
  if v_status = 'closed' and p_status = 'revealing' and v_votes = 0 then
    raise exception 'Nobody has voted, so there is nothing to reveal.' using errcode = 'P0001';
  end if;

  update public.ballon_dor_seasons s set status = p_status where s.season_year = p_season;
end;
$$;

revoke all on function public.admin_ballon_dor_set_status(int, text) from public;
revoke execute on function public.admin_ballon_dor_set_status(int, text) from anon;
grant execute on function public.admin_ballon_dor_set_status(int, text) to authenticated;

-- Every nominee with their stats, tally and place (best first), whether the place is published, and
-- its reveal time (null: hidden). This is the monitoring view, so it counts votes cast so far.
create or replace function public.admin_ballon_dor_standings(p_season int)
returns table (
  place int,
  player_id bigint,
  player_name text,
  points int,
  first_votes int,
  second_votes int,
  third_votes int,
  total_votes int,
  is_tied boolean,
  tiebreak_order int,
  published boolean,
  reveal_at timestamptz,
  matches_played int,
  goals int,
  hat_tricks int,
  wins int,
  win_pct numeric,
  clean_sheets int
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
      st.place,
      st.player_id,
      st.player_name,
      st.points,
      st.first_votes,
      st.second_votes,
      st.third_votes,
      st.total_votes,
      st.is_tied,
      n.tiebreak_order,
      (st.place <= s.places_to_publish),
      r.reveal_at,
      n.matches_played,
      n.goals,
      n.hat_tricks,
      n.wins,
      n.win_pct::numeric,
      n.clean_sheets
    from public.ballon_dor_standings(p_season) st
    join public.ballon_dor_nominees n on n.season_year = p_season and n.player_id = st.player_id
    join public.ballon_dor_seasons s on s.season_year = p_season
    left join public.ballon_dor_reveals r on r.season_year = p_season and r.place = st.place
    order by st.place;
end;
$$;

revoke all on function public.admin_ballon_dor_standings(int) from public;
revoke execute on function public.admin_ballon_dor_standings(int) from anon;
grant execute on function public.admin_ballon_dor_standings(int) to authenticated;

-- Every member with a login, and who they voted for (all null until they vote).
create or replace function public.admin_ballon_dor_votes(p_season int)
returns table (
  voter_player_id bigint,
  voter_name text,
  is_active boolean,
  voted_at timestamptz,
  first_player_id bigint,
  first_name text,
  second_player_id bigint,
  second_name text,
  third_player_id bigint,
  third_name text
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
      p.id,
      p.player_name,
      a.is_active,
      (select max(v.created_at) from public.ballon_dor_votes v
        where v.season_year = p_season and v.voter_player_id = p.id),
      v1.nominee_player_id, p1.player_name,
      v2.nominee_player_id, p2.player_name,
      v3.nominee_player_id, p3.player_name
    from public.player_accounts a
    join public.players p on p.id = a.player_id
    left join public.ballon_dor_votes v1 on v1.season_year = p_season and v1.voter_player_id = p.id and v1.choice = 1
    left join public.players p1 on p1.id = v1.nominee_player_id
    left join public.ballon_dor_votes v2 on v2.season_year = p_season and v2.voter_player_id = p.id and v2.choice = 2
    left join public.players p2 on p2.id = v2.nominee_player_id
    left join public.ballon_dor_votes v3 on v3.season_year = p_season and v3.voter_player_id = p.id and v3.choice = 3
    left join public.players p3 on p3.id = v3.nominee_player_id
    order by p.player_name;
end;
$$;

revoke all on function public.admin_ballon_dor_votes(int) from public;
revoke execute on function public.admin_ballon_dor_votes(int) from anon;
grant execute on function public.admin_ballon_dor_votes(int) to authenticated;

-- Delete one member's ballot for a season (or every ballot with a null p_voter). Resolves to how many
-- votes were removed. For when someone is clearly gaming it, or asks to start over after voting closed.
create or replace function public.admin_ballon_dor_clear_votes(p_season int, p_voter bigint default null)
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_removed int;
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if exists (select 1 from public.ballon_dor_seasons s where s.season_year = p_season and s.status in ('revealing', 'final')) then
    raise exception 'Votes cannot be removed once the reveal has started. Set the season back to closed first.' using errcode = 'P0001';
  end if;
  delete from public.ballon_dor_votes v
  where v.season_year = p_season and (p_voter is null or v.voter_player_id = p_voter);
  get diagnostics v_removed = row_count;
  return v_removed;
end;
$$;

revoke all on function public.admin_ballon_dor_clear_votes(int, bigint) from public;
revoke execute on function public.admin_ballon_dor_clear_votes(int, bigint) from anon;
grant execute on function public.admin_ballon_dor_clear_votes(int, bigint) to authenticated;

-- Set when one place is revealed (a past time = revealed, a future time = scheduled, null = hidden).
create or replace function public.admin_ballon_dor_set_reveal(p_season int, p_place int, p_at timestamptz)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_places int;
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'admin only' using errcode = '42501';
  end if;
  select s.places_to_publish into v_places from public.ballon_dor_seasons s where s.season_year = p_season;
  if v_places is null then
    raise exception 'That season does not exist.' using errcode = 'P0001';
  end if;
  if p_place is null or p_place < 1 or p_place > v_places then
    raise exception 'Place must be between 1 and %.', v_places using errcode = 'P0001';
  end if;
  insert into public.ballon_dor_reveals (season_year, place, reveal_at)
  values (p_season, p_place, p_at)
  on conflict (season_year, place) do update set reveal_at = excluded.reveal_at;
end;
$$;

revoke all on function public.admin_ballon_dor_set_reveal(int, int, timestamptz) from public;
revoke execute on function public.admin_ballon_dor_set_reveal(int, int, timestamptz) from anon;
grant execute on function public.admin_ballon_dor_set_reveal(int, int, timestamptz) to authenticated;

-- Reveal one place right now, by the database clock (so a wrong clock in the browser cannot matter).
create or replace function public.admin_ballon_dor_reveal_now(p_season int, p_place int)
returns void
language sql
security definer
set search_path = public
as $$
  select public.admin_ballon_dor_set_reveal(p_season, p_place, now());
$$;

revoke all on function public.admin_ballon_dor_reveal_now(int, int) from public;
revoke execute on function public.admin_ballon_dor_reveal_now(int, int) from anon;
grant execute on function public.admin_ballon_dor_reveal_now(int, int) to authenticated;

-- Schedule every published place at once: the last place at p_start, then each place above it
-- p_gap_seconds later, so the winner comes last. Replaces any times set before.
create or replace function public.admin_ballon_dor_schedule_reveals(p_season int, p_start timestamptz, p_gap_seconds int)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_places int;
begin
  if public.get_my_role() is distinct from 'admin' then
    raise exception 'admin only' using errcode = '42501';
  end if;
  if p_start is null or p_gap_seconds is null or p_gap_seconds < 0 then
    raise exception 'Give a start time and a gap of zero or more seconds.' using errcode = 'P0001';
  end if;
  select s.places_to_publish into v_places from public.ballon_dor_seasons s where s.season_year = p_season;
  if v_places is null then
    raise exception 'That season does not exist.' using errcode = 'P0001';
  end if;
  insert into public.ballon_dor_reveals (season_year, place, reveal_at)
  select p_season, g.place, p_start + ((v_places - g.place) * p_gap_seconds) * interval '1 second'
  from generate_series(1, v_places) as g(place)
  on conflict (season_year, place) do update set reveal_at = excluded.reveal_at;
end;
$$;

revoke all on function public.admin_ballon_dor_schedule_reveals(int, timestamptz, int) from public;
revoke execute on function public.admin_ballon_dor_schedule_reveals(int, timestamptz, int) from anon;
grant execute on function public.admin_ballon_dor_schedule_reveals(int, timestamptz, int) to authenticated;

-- Lock: once the reveal has started (revealing or final) the numbers behind the places must not move,
-- or a player already shown at #10 could change place. Points, places, the cut-off, nominee stats and
-- tie-breaks are therefore frozen; set the season back to closed first to change them. Titles and the
-- tab switches and names can still be edited at any time.
create or replace function public.ballon_dor_guard_season()
returns trigger
language plpgsql
as $$
begin
  if old.status in ('revealing', 'final') and (
    new.points_first is distinct from old.points_first
    or new.points_second is distinct from old.points_second
    or new.points_third is distinct from old.points_third
    or new.places_to_publish is distinct from old.places_to_publish
    or new.eligibility_pct is distinct from old.eligibility_pct
    or new.eligibility_basis is distinct from old.eligibility_basis
  ) then
    raise exception 'Points and places are locked while the results are being revealed. Set the season back to closed first.'
      using errcode = 'P0001';
  end if;
  return new;
end;
$$;

drop trigger if exists ballon_dor_guard_season on public.ballon_dor_seasons;
create trigger ballon_dor_guard_season
  before update on public.ballon_dor_seasons
  for each row execute function public.ballon_dor_guard_season();

create or replace function public.ballon_dor_guard_nominees()
returns trigger
language plpgsql
as $$
declare
  v_status text;
begin
  select s.status into v_status
  from public.ballon_dor_seasons s
  where s.season_year = coalesce(new.season_year, old.season_year);
  if v_status in ('revealing', 'final') then
    raise exception 'Nominees and tie-breaks are locked while the results are being revealed. Set the season back to closed first.'
      using errcode = 'P0001';
  end if;
  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

drop trigger if exists ballon_dor_guard_nominees on public.ballon_dor_nominees;
create trigger ballon_dor_guard_nominees
  before insert or update or delete on public.ballon_dor_nominees
  for each row execute function public.ballon_dor_guard_nominees();

notify pgrst, 'reload schema';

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
