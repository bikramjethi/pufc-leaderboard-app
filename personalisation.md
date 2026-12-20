# Personalisation

Ideas for the member-login experience. Guests keep the full read-only app; login only adds to it.

## In scope (decided)

| Id | Idea | Notes |
|----|------|-------|
| A1 | Your row stands out | Highlight the member's row on the leaderboard and a sticky "You: #n" bar when it is scrolled out of view. |
| A2 | My Card | Personal summary: rank, goals, matches, attendance %, hat tricks, streaks, this season vs last. |
| B4 | Chase list | "3 goals behind X, 2 ahead of Y" (no Head-to-Head link for now). |
| B5 | Milestones | "2 goals from 50", unlocked badges on My Card. |
| B6 | Since your last visit | Rank movement and the matches missed. Needs a `last_seen` value. |
| D11 | Member logins (admin) | Admins Corner tab for admins: who has logged in and when (`last_sign_in_at`, via an admin-only RPC), and who has never logged in. |
| C10 | Profile + Player Cards | Built: My Profile tab (members) with eight optional fields (nickname, shirt number, best position, favourite club, football hero, celebration, superpower, bio) stored in `member_profiles`, and a public Player Cards grid tab. Avatars use the existing player photos; uploads are not built. |

## Parked (not now)

| Id | Idea | Notes |
|----|------|-------|
| B3 | Smart defaults | Open the leaderboard on the member's usual team (midweek/weekend) and season. |
| C7 | MVP / Man of the Match vote | One vote per member per match, enforced by the account. Open questions: who may vote (everyone, or only members who played that match), and how votes surface on the leaderboard. Needs a votes table and RLS. |
| C8 | Availability | "I'm in / out / maybe" for the next game, with a visible list. Needs a table and RLS (members write only their own row). |
| C9 | Predictions game | Predict the winner or top scorer for points in a season-long mini-leaderboard. |
| H2H | Head-to-Head shortcuts | Pre-selecting the member in Head-to-Head, and the "chase" link into it. |

## Open product questions

- Privacy: can members see each other's profile details (C10), or only the public stats?
- Session policy: should members have to log in again after some time (Supabase Sessions time-box)?
- `is_active` is not enforced yet: a deactivated member stays signed in until their token is revoked.
