-- Read-only progression derived from the existing, deduplicated rewards ledger.
create or replace function public.player_progress(p_code text)
returns jsonb
language plpgsql stable security definer
set search_path = ''
as $function$
declare
  missions bigint;
  expeditions bigint;
  xp bigint;
begin
  if not exists (
    select 1 from public.invites
    where code = p_code and pg_catalog.left(nick, 11) <> '__pending__'
  ) then
    raise exception 'invite';
  end if;

  select count(*) filter (where reason = 'mission'),
         count(*) filter (where reason = 'expedition')
  into missions, expeditions
  from syndicate_rewards.ledger
  where player = p_code and reason in ('mission', 'expedition');

  xp := missions * 10 + expeditions * 25;
  return pg_catalog.jsonb_build_object(
    'xp', xp,
    'level', 1 + xp / 100,
    'level_xp', xp % 100,
    'level_size', 100,
    'missions', missions,
    'expeditions', expeditions
  );
end;
$function$;

revoke all on function public.player_progress(text) from public;
grant execute on function public.player_progress(text) to anon, authenticated;
