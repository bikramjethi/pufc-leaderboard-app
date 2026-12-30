-- YEARLY AWARDS, UPDATE: vote counts on the winner tiles + the admin results preview.
--
-- Run this on a site that already has the Yearly Awards installed (steps 1 and 2). It touches only two
-- functions and nothing else: no table, no vote and no winner is read, changed or deleted.
--   * get_yearly_award_results: now also returns the winner's vote count (nobody else's).
--   * admin_yearly_award_results_preview (new): admins only, the winners page from the live votes.
-- A function's result columns cannot change in place, so each one is dropped and created again in this same
-- script (it runs as one transaction, so the app never sees the function missing). Safe to run twice.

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

notify pgrst, 'reload schema';
