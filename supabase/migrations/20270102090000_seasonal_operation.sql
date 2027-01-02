-- Read-only season score over confirmed expedition ledger entries.
-- Each 28-day season starts at 00:00 Europe/Moscow on its first Monday.
create function public.syndicate_season(p_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  today date := (now() at time zone 'Europe/Moscow')::date;
  anchor constant date := date '2027-01-04';
  starts date := anchor + greatest(0, (today - anchor) / 28) * 28;
  ends date := starts + 28;
  goal constant integer := 2;
  eligible boolean;
  participants integer;
  contributed boolean;
begin
  select not i.is_test into eligible
  from public.invites i
  where i.code = p_code and left(i.nick, 11) <> '__pending__';
  if not found then raise exception 'invite'; end if;

  select count(distinct l.player), coalesce(bool_or(l.player = p_code), false)
  into participants, contributed
  from syndicate_rewards.ledger l
  join public.invites i on i.code = l.player
  where today >= starts
    and l.reason = 'expedition'
    and l.period >= to_char(starts, 'YYYY-MM-DD')
    and l.period <= to_char(today, 'YYYY-MM-DD')
    and not i.is_test
    and left(i.nick, 11) <> '__pending__';

  return jsonb_build_object(
    'starts', starts, 'ends', ends, 'goal', goal, 'participants', participants,
    'eligible', eligible, 'contributed', contributed,
    'status', case when today < starts then 'upcoming'
                   when participants >= goal then 'complete' else 'active' end
  );
end
$$;
revoke all on function public.syndicate_season(text) from public;
grant execute on function public.syndicate_season(text) to anon, authenticated;
