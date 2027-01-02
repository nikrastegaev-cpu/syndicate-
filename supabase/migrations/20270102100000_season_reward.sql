-- Read-only season score over confirmed expedition ledger entries.
-- Each 28-day season starts at 00:00 Europe/Moscow on its first Monday.
create or replace function public.syndicate_season(p_code text)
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
    'eligible', eligible, 'contributed', contributed, 'reward', 40,
    'claimed', exists (
      select from syndicate_rewards.ledger
      where player = p_code and reason = 'season' and period = to_char(starts,'YYYY-MM-DD')
    ),
    'status', case when today < starts then 'upcoming'
                   when participants >= goal then 'complete' else 'active' end
  );
end
$$;

-- The wallet lock uses the same lock order as syndicate_rewards.
create function public.syndicate_claim_season(p_code text,p_season text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  season jsonb;
  balance_after integer;
  amount_awarded integer;
  awarded_at timestamptz;
begin
  perform from public.invites i
  where i.code = p_code and not i.is_test and left(i.nick,11) <> '__pending__'
  for key share;
  if not found then raise exception 'invite'; end if;

  select balance into balance_after from syndicate_rewards.wallet
  where player = p_code for update;
  if not found then raise exception 'locked'; end if;

  season := public.syndicate_season(p_code);
  if p_season is distinct from season->>'starts' then raise exception 'season_expired'; end if;
  if season->>'status' is distinct from 'complete'
     or season->>'contributed' is distinct from 'true'
     or season->>'eligible' is distinct from 'true' then
    raise exception 'locked';
  end if;

  insert into syndicate_rewards.ledger (player,reason,period,amount,detail)
  values (p_code,'season',p_season,(season->>'reward')::int,'signal_chain')
  on conflict (player,reason,period) do nothing
  returning amount,created_at into amount_awarded,awarded_at;
  if found then
    update syndicate_rewards.wallet set balance = balance + amount_awarded
    where player = p_code returning balance into balance_after;
  end if;

  return jsonb_build_object(
    'balance', balance_after, 'delta', coalesce(amount_awarded,0),
    'at_time', awarded_at, 'season', season || '{"claimed":true}'::jsonb
  );
end
$$;
revoke all on function public.syndicate_claim_season(text,text) from public;
grant execute on function public.syndicate_claim_season(text,text) to anon, authenticated;
