-- Only before players purchase any of the new items; otherwise stop without losing ownership.
begin;
do $rollback$
declare
 src text := pg_get_functiondef('public.syndicate_rewards(text,text,text,text)'::regprocedure);
 prev_prices text := '{"northern":20,"sunset":55,"aurora":110,"fox":35,"pilot":75,"crown":160}';
 next_prices text := '{"northern":20,"sunset":55,"aurora":110,"fox":35,"pilot":75,"crown":160,"sentinel":90,"compass":130,"phoenix":190}';
 prev_kind text := $s$p_value in ('fox','pilot','crown')$s$;
 next_kind text := $s$p_value in ('fox','pilot','crown','sentinel','compass','phoenix')$s$;
begin
 -- Serialize with reward writes before checking that no acquired item would be lost.
 lock table syndicate_rewards.ledger in share row exclusive mode;
 if exists(select from syndicate_rewards.ledger where reason='buy' and period in ('sentinel','compass','phoenix')) then
  raise exception 'Rollback refused: purchased items exist; retain ownership and retire new sales instead';
 end if;
 if length(src)-length(replace(src,next_prices,''))<>length(next_prices)
    or length(src)-length(replace(src,next_kind,''))<>length(next_kind) then
  raise exception 'Rollback refused: deployed function differs from reviewed expansion';
 end if;
 execute replace(replace(src,next_prices,prev_prices),next_kind,prev_kind);
end
$rollback$;
commit;
