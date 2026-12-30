begin;
-- Run inside a transaction ending with ROLLBACK. No credentials leave Postgres.
do $test$
declare
 c text; d text; r jsonb; k int; arr int[];
begin
 if has_table_privilege('anon','syndicate_rewards.wallet','SELECT') or has_table_privilege('authenticated','syndicate_rewards.ledger','INSERT') then raise exception 'grant'; end if;
 begin
  perform public.syndicate_rewards('');raise exception 'accepted invalid account';
 exception when others then if sqlerrm<>'invite' then raise;end if;end;
  select code into strict c from public.invites where left(nick,11)<>'__pending__' and is_test and not exists(select 1 from syndicate_rewards.wallet where player=code) limit 1;
  r:=public.syndicate_rewards(c);d:=r->>'day';
  if r->>'balance'<>'0' or r->>'hits'<>'[]' then raise exception 'initial';end if;
  begin perform public.syndicate_rewards(c,'equip','crown',d);raise exception 'unowned';
  exception when others then if sqlerrm<>'not_owned' then raise;end if;end;
  r:=public.syndicate_rewards(c,'claim','',d);
  if (r->>'balance')::int<>20 then raise exception 'daily';end if;
  begin perform public.syndicate_rewards(c,'claim','',d);raise exception 'duplicate';
  exception when others then if sqlerrm<>'already' then raise;end if;end;
  begin perform public.syndicate_rewards(c,'buy','crown',d);raise exception 'overdraft';
  exception when others then if sqlerrm<>'low_balance' then raise;end if;end;
  r:=public.syndicate_rewards(c,'buy','northern',d);
  if r->>'skin'<>'northern' or r->>'balance'<>'0' then raise exception 'purchase'; end if;
  r:=public.syndicate_rewards(c,'mission','medic',d);
  select treasure into arr from syndicate_rewards.wallet where player=c;
  foreach k in array arr loop r:=public.syndicate_rewards(c,'scan',k::text,d); end loop;
  if r->>'found'<>'3' or r->>'balance'<>'40' then raise exception 'scan';end if;
  begin perform public.syndicate_rewards(c,'buy','northern',d);raise exception 'duplicate purchase';
  exception when others then if sqlerrm<>'already' then raise;end if;end;
  r:=public.syndicate_rewards(c,'buy','fox',d);
  if r->>'balance'<>'5' or r->>'badge'<>'fox' then raise exception 'badge';end if;
  begin perform public.syndicate_rewards(c,'mission','scout',d);raise exception 'duplicate mission';
  exception when others then if sqlerrm<>'already' then raise;end if;end;
  begin perform public.syndicate_rewards(c,'scan','3','2000-01-01');raise exception 'stale day';
  exception when others then if sqlerrm<>'new_day' then raise;end if;end;
  update syndicate_rewards.ledger set period='previous:'||period where player=c and reason='scan';
  update syndicate_rewards.wallet set opened='{}',treasure='{2,4,9}' where player=c;
  r:=public.syndicate_rewards(c,'scan','5',d);
  if (r->'clues'->>'5')::int is distinct from 2 then raise exception 'clues';end if;
  foreach k in array array[1,3,6,7,8] loop r:=public.syndicate_rewards(c,'scan',k::text,d);end loop;
  begin perform public.syndicate_rewards(c,'scan','2',d);raise exception 'too many scans';
  exception when others then if sqlerrm<>'already' then raise;end if;end;
  if r->>'balance'<>'5' or (r->'clues'->>'1')::int is distinct from 2 then raise exception 'miss';end if;
  if (select sum(amount) from syndicate_rewards.ledger where player=c)<>5 then raise exception 'ledger';end if;
  if position(c in r::text)>0 then raise exception 'private data in response';end if;
end $test$;
rollback;
