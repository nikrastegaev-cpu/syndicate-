-- Apply only to the reviewed six-item RPC. Existing grants and wallet rows are unchanged.
do $guard$
begin
 if pg_get_functiondef('public.syndicate_rewards(text,text,text,text)'::regprocedure) is distinct from $old$CREATE OR REPLACE FUNCTION public.syndicate_rewards(p_code text, p_action text DEFAULT 'load'::text, p_value text DEFAULT ''::text, p_day text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 today date := (now() at time zone 'Europe/Moscow')::date;
 monday date := today-(extract(isodow from today)::int-1);
 daykey text:=to_char(today,'YYYY-MM-DD');
 weekkey text:=to_char(monday,'YYYY-MM-DD');
 w syndicate_rewards.wallet%rowtype;
 issued int:=0; k int; found_count int; total int; contributed boolean; role_today text;
 why text; period_key text:=daykey; detail_value text:=''; feedback text:='';
 prices jsonb:='{"northern":20,"sunset":55,"aurora":110,"fox":35,"pilot":75,"crown":160}';
 owned jsonb; history jsonb; marks jsonb;
begin
 perform 1 from public.invites i where i.code=p_code and left(i.nick,11)<>'__pending__' for key share;
 if not found then raise exception 'invite'; end if;
 if p_action is null or p_value is null or length(p_value)>24 then raise exception 'bad_request'; end if;
 if p_action<>'load' and p_day is distinct from daykey then raise exception 'new_day'; end if;
 insert into syndicate_rewards.wallet(player) values(p_code) on conflict do nothing;
 select * into strict w from syndicate_rewards.wallet where player=p_code for update;
 if w.board_date is distinct from today then
  w.board_date:=today; w.opened:='{}';
  w.treasure:=array(select g from generate_series(1,9) g order by random() limit 3);
 end if;
 select count(*),coalesce(bool_or(l.player=p_code),false),
   max(l.detail) filter(where l.player=p_code and l.period=daykey)
 into total,contributed,role_today from syndicate_rewards.ledger l
 where l.reason='mission' and l.period between weekkey and daykey;
 if p_action='claim' then
  if w.last_claim=today then raise exception 'already'; end if;
  w.streak:=case when w.last_claim=today-1 then w.streak+1 else 1 end;
  w.last_claim:=today; issued:=20+5*least(w.streak-1,6); why:='daily';
 elsif p_action='mission' then
  if role_today is not null then raise exception 'already'; end if;
  if p_value not in ('scout','medic','builder') then raise exception 'bad_role'; end if;
  why:='mission'; detail_value:=p_value; role_today:=p_value; issued:=10;total:=total+1;contributed:=true;
 elsif p_action='chest' then
  if total<7 or not contributed then raise exception 'locked'; end if;
  why:='chest';period_key:=weekkey;issued:=60;
 elsif p_action='scan' then
  if p_value !~ '^[1-9]$' then raise exception 'bad_cell'; end if;
  k:=p_value::int;
  if k=any(w.opened) or cardinality(w.opened)>=6 or w.treasure <@ w.opened then raise exception 'already'; end if;
  w.opened:=array_append(w.opened,k);
  why:='scan'; period_key:=daykey||':'||p_value;
  if k=any(w.treasure) then
   issued:=case when w.treasure <@ w.opened then 20 else 5 end;
   feedback:=case when issued=20 then 'complete' else 'hit' end;
  else feedback:='miss'; end if;
 elsif p_action in ('buy','equip') then
  if not (prices ? p_value) then raise exception 'bad_item'; end if;
  if p_action='buy' then
   why:='buy';period_key:=p_value;detail_value:=p_value;issued:=-(prices->>p_value)::int;
   if w.balance+issued<0 then raise exception 'low_balance'; end if;
  elsif not exists(select from syndicate_rewards.ledger where player=p_code and reason='buy' and period=p_value) then
   raise exception 'not_owned';
  end if;
  if p_value in ('fox','pilot','crown') then w.badge:=p_value;else w.skin:=p_value;end if;
 elsif p_action='remove' and p_value='badge' then w.badge:=null;
 elsif p_action='remove' and p_value='skin' then w.skin:=null;
 elsif p_action<>'load' then raise exception 'bad_request';
 end if;
 if why is not null then
  insert into syndicate_rewards.ledger(player,reason,period,amount,detail)
   values(p_code,why,period_key,issued,detail_value) on conflict do nothing;
  if not found then raise exception 'already';end if;
  w.balance:=w.balance+issued;
 end if;
 update syndicate_rewards.wallet set balance=w.balance,streak=w.streak,last_claim=w.last_claim,
  badge=w.badge,skin=w.skin,board_date=w.board_date,treasure=w.treasure,opened=w.opened
 where player=p_code and (p_action<>'load' or board_date is distinct from today);
 select count(*) into found_count from unnest(w.opened) x where x=any(w.treasure);
 select coalesce(jsonb_agg(l.period),'[]') into owned from syndicate_rewards.ledger l where player=p_code and reason='buy';
 select coalesce(jsonb_agg(h order by h.at_time desc),'[]') into history from (
  select l.created_at at_time,l.reason,l.amount,l.detail from syndicate_rewards.ledger l
  where l.player=p_code and l.amount<>0 order by l.created_at desc limit 15) h;
 select coalesce(jsonb_object_agg(i.nick,t.badge),'{}') into marks from syndicate_rewards.wallet t
  join public.invites i on i.code=t.player where t.badge is not null;
 return jsonb_build_object(
 'day',daykey,'week',weekkey,'weekEnd',to_char(monday+6,'DD.MM'),'operation',((monday-date '2020-01-06')/7)%3,
 'balance',w.balance,'delta',issued,'feedback',feedback,'owned',owned,'prices',prices,'badge',w.badge,'skin',w.skin,'marks',marks,
 'streak',case when w.last_claim>=today-1 then w.streak else 0 end,
 'claimed',coalesce(w.last_claim=today,false),'bonus',20+5*least(case when w.last_claim=today-1 then w.streak when w.last_claim=today then w.streak-1 else 0 end,6),
 'role',role_today,'total',total,'contributed',contributed,
 'chest',exists(select from syndicate_rewards.ledger where player=p_code and reason='chest' and period=weekkey),
 'roles',(select coalesce(jsonb_object_agg(q.detail,q.n),'{}') from (select detail,count(*) n from syndicate_rewards.ledger where reason='mission' and period between weekkey and daykey group by detail) q),
 'clues',(select coalesce(jsonb_object_agg(cell,nearby),'{}') from (
   select cell,(select count(*) from unnest(w.treasure) t
    where abs((cell-1)/3-(t-1)/3)+abs((cell-1)%3-(t-1)%3)=1) nearby
   from unnest(w.opened) cell where not (cell=any(w.treasure))) hints),
 'found',found_count,'opened',w.opened,'hits',array(select x from unnest(w.opened) x where x=any(w.treasure)),'history',history);
end $function$
$old$ then
  raise exception 'Unexpected reward function version';
 end if;
end $guard$;
CREATE OR REPLACE FUNCTION public.syndicate_rewards(p_code text, p_action text DEFAULT 'load'::text, p_value text DEFAULT ''::text, p_day text DEFAULT ''::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 today date := (now() at time zone 'Europe/Moscow')::date;
 monday date := today-(extract(isodow from today)::int-1);
 daykey text:=to_char(today,'YYYY-MM-DD');
 weekkey text:=to_char(monday,'YYYY-MM-DD');
 w syndicate_rewards.wallet%rowtype;
 issued int:=0; k int; found_count int; total int; contributed boolean; role_today text;
 why text; period_key text:=daykey; detail_value text:=''; feedback text:='';
 prices jsonb:='{"northern":20,"sunset":55,"aurora":110,"fox":35,"pilot":75,"crown":160,"sentinel":90,"compass":130,"phoenix":190,"eclipse":220,"orca":65,"summit":115}';
 route_id int:=(today-date '2020-01-06')%3;
 owned jsonb; history jsonb; marks jsonb;
begin
 perform 1 from public.invites i where i.code=p_code and left(i.nick,11)<>'__pending__' for key share;
 if not found then raise exception 'invite'; end if;
 if p_action is null or p_value is null or length(p_value)>24 then raise exception 'bad_request'; end if;
 if p_action<>'load' and p_day is distinct from daykey then raise exception 'new_day'; end if;
 insert into syndicate_rewards.wallet(player) values(p_code) on conflict do nothing;
 select * into strict w from syndicate_rewards.wallet where player=p_code for update;
 if w.board_date is distinct from today then
  w.board_date:=today; w.opened:='{}';
  w.treasure:=array(select g from generate_series(1,9) g order by random() limit 3);
 end if;
 select count(*),coalesce(bool_or(l.player=p_code),false),
   max(l.detail) filter(where l.player=p_code and l.period=daykey)
 into total,contributed,role_today from syndicate_rewards.ledger l
 where l.reason='mission' and l.period between weekkey and daykey;
 if p_action='claim' then
  if w.last_claim=today then raise exception 'already'; end if;
  w.streak:=case when w.last_claim=today-1 then w.streak+1 else 1 end;
  w.last_claim:=today; issued:=20+5*least(w.streak-1,6); why:='daily';
 elsif p_action='mission' then
  if role_today is not null then raise exception 'already'; end if;
  if p_value not in ('scout','medic','builder') then raise exception 'bad_role'; end if;
  why:='mission'; detail_value:=p_value; role_today:=p_value; issued:=10;total:=total+1;contributed:=true;
 elsif p_action='expedition' then
  if role_today is null or w.last_claim is distinct from today or cardinality(w.opened)<3
     or (route_id=1 and cardinality(w.opened)<5 and not (w.treasure <@ w.opened))
     or (route_id=2 and cardinality(w.opened)<6 and not (w.treasure <@ w.opened))
  then raise exception 'locked';end if;
  why:='expedition';issued:=15+5*route_id;detail_value:=route_id::text;
 elsif p_action='chest' then
  if total<7 or not contributed then raise exception 'locked'; end if;
  why:='chest';period_key:=weekkey;issued:=60;
 elsif p_action='scan' then
  if p_value !~ '^[1-9]$' then raise exception 'bad_cell'; end if;
  k:=p_value::int;
  if k=any(w.opened) or cardinality(w.opened)>=6 or w.treasure <@ w.opened then raise exception 'already'; end if;
  w.opened:=array_append(w.opened,k);
  why:='scan'; period_key:=daykey||':'||p_value;
  if k=any(w.treasure) then
   issued:=case when w.treasure <@ w.opened then 20 else 5 end;
   feedback:=case when issued=20 then 'complete' else 'hit' end;
  else feedback:='miss'; end if;
 elsif p_action in ('buy','equip') then
  if not (prices ? p_value) then raise exception 'bad_item'; end if;
  if p_action='buy' then
   why:='buy';period_key:=p_value;detail_value:=p_value;issued:=-(prices->>p_value)::int;
   if w.balance+issued<0 then raise exception 'low_balance'; end if;
  elsif not exists(select from syndicate_rewards.ledger where player=p_code and reason='buy' and period=p_value) then
   raise exception 'not_owned';
  end if;
  if p_value in ('fox','pilot','crown','sentinel','compass','phoenix','eclipse','orca','summit') then w.badge:=p_value;else w.skin:=p_value;end if;
 elsif p_action='remove' and p_value='badge' then w.badge:=null;
 elsif p_action='remove' and p_value='skin' then w.skin:=null;
 elsif p_action<>'load' then raise exception 'bad_request';
 end if;
 if why is not null then
  insert into syndicate_rewards.ledger(player,reason,period,amount,detail)
   values(p_code,why,period_key,issued,detail_value) on conflict do nothing;
  if not found then raise exception 'already';end if;
  w.balance:=w.balance+issued;
 end if;
 update syndicate_rewards.wallet set balance=w.balance,streak=w.streak,last_claim=w.last_claim,
  badge=w.badge,skin=w.skin,board_date=w.board_date,treasure=w.treasure,opened=w.opened
 where player=p_code and (p_action<>'load' or board_date is distinct from today);
 select count(*) into found_count from unnest(w.opened) x where x=any(w.treasure);
 select coalesce(jsonb_agg(l.period),'[]') into owned from syndicate_rewards.ledger l where player=p_code and reason='buy';
 select coalesce(jsonb_agg(h order by h.at_time desc),'[]') into history from (
  select l.created_at at_time,l.reason,l.amount,l.detail from syndicate_rewards.ledger l
  where l.player=p_code and l.amount<>0 order by l.created_at desc limit 15) h;
 select coalesce(jsonb_object_agg(i.nick,t.badge),'{}') into marks from syndicate_rewards.wallet t
  join public.invites i on i.code=t.player where t.badge is not null;
 return jsonb_build_object(
 'route',route_id,'completed',exists(select from syndicate_rewards.ledger where player=p_code and reason='expedition' and period=daykey),
 'day',daykey,'week',weekkey,'weekEnd',to_char(monday+6,'DD.MM'),'operation',((monday-date '2020-01-06')/7)%3,
 'balance',w.balance,'delta',issued,'feedback',feedback,'owned',owned,'prices',prices,'badge',w.badge,'skin',w.skin,'marks',marks,
 'streak',case when w.last_claim>=today-1 then w.streak else 0 end,
 'claimed',coalesce(w.last_claim=today,false),'bonus',20+5*least(case when w.last_claim=today-1 then w.streak when w.last_claim=today then w.streak-1 else 0 end,6),
 'role',role_today,'total',total,'contributed',contributed,
 'chest',exists(select from syndicate_rewards.ledger where player=p_code and reason='chest' and period=weekkey),
 'roles',(select coalesce(jsonb_object_agg(q.detail,q.n),'{}') from (select detail,count(*) n from syndicate_rewards.ledger where reason='mission' and period between weekkey and daykey group by detail) q),
 'clues',(select coalesce(jsonb_object_agg(cell,nearby),'{}') from (
   select cell,(select count(*) from unnest(w.treasure) t
    where abs((cell-1)/3-(t-1)/3)+abs((cell-1)%3-(t-1)%3)=1) nearby
   from unnest(w.opened) cell where not (cell=any(w.treasure))) hints),
 'found',found_count,'opened',w.opened,'hits',array(select x from unnest(w.opened) x where x=any(w.treasure)),'history',history);
end $function$
;
