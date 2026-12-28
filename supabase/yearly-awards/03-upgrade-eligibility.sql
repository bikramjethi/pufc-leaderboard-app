-- YEARLY AWARDS, UPGRADE: only if you installed the FIRST version of this feature (where an award could be
-- limited to defenders, midfielders or forwards). Run this, then run 02-security-and-functions.sql again.
-- A fresh install does not need this file.
--
-- What it does: awards limited to defenders, midfielders or forwards become "Everyone", and the allowed values
-- narrow to Everyone, Goalkeepers only and Rookies only. Votes are not touched (widening a rule never invalidates
-- one). It only touches the yearly_awards table, and nothing else, so it cannot deadlock with other tables.
--
-- Run it when the site is quiet. If it still reports a lock timeout or a deadlock, nothing was changed:
-- just run it again.

set lock_timeout = '15s';

do $$
begin
  if exists (select 1 from public.yearly_awards where eligibility in ('def', 'mid', 'fwd')) then
    -- The awards guard trigger would refuse (or clear votes for) these edits, so it is off for this one update.
    alter table public.yearly_awards disable trigger yearly_award_guard_awards;
    update public.yearly_awards set eligibility = 'everyone' where eligibility in ('def', 'mid', 'fwd');
    alter table public.yearly_awards enable trigger yearly_award_guard_awards;
  end if;
  alter table public.yearly_awards drop constraint if exists yearly_awards_eligibility_check;
  alter table public.yearly_awards
    add constraint yearly_awards_eligibility_check check (eligibility in ('everyone', 'gk', 'rookie'));
end
$$;

reset lock_timeout;
