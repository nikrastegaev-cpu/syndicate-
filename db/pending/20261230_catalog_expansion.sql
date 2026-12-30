-- Optional catalog expansion; review against deployed function before applying.
-- Does not grant balances, create ownership, alter authorization or touch player rows.
begin;
do $migration$
declare
 src text := pg_get_functiondef('public.syndicate_rewards(text,text,text,text)'::regprocedure);
 prev_prices text := '{"northern":20,"sunset":55,"aurora":110,"fox":35,"pilot":75,"crown":160}';
 next_prices text := '{"northern":20,"sunset":55,"aurora":110,"fox":35,"pilot":75,"crown":160,"sentinel":90,"compass":130,"phoenix":190}';
 prev_kind text := $s$p_value in ('fox','pilot','crown')$s$;
 next_kind text := $s$p_value in ('fox','pilot','crown','sentinel','compass','phoenix')$s$;
begin
 if length(src)-length(replace(src,prev_prices,''))<>length(prev_prices)
    or length(src)-length(replace(src,prev_kind,''))<>length(prev_kind) then
  raise exception 'Catalog activation refused: deployed function differs from reviewed baseline';
 end if;
 execute replace(replace(src,prev_prices,next_prices),prev_kind,next_kind);
end
$migration$;
commit;
