-- Keep a pinned chat message independent from its original chat row.
create table if not exists public.chat_pin (
  id bigint primary key,
  nick text not null,
  body text not null,
  created_at timestamptz not null,
  poll jsonb
);

alter table public.chat_pin enable row level security;
revoke all on table public.chat_pin from anon, authenticated;

create or replace function public.sync_chat_pin_snapshot()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'DELETE' then
    if old.pinned then
      insert into public.chat_pin(id,nick,body,created_at,poll)
      values(old.id,old.nick,old.body,old.created_at,old.poll)
      on conflict(id) do update set
        nick=excluded.nick, body=excluded.body,
        created_at=excluded.created_at, poll=excluded.poll;
    end if;
    return old;
  elsif tg_op = 'INSERT' then
    if new.pinned then
      insert into public.chat_pin(id,nick,body,created_at,poll)
      values(new.id,new.nick,new.body,new.created_at,new.poll)
      on conflict(id) do update set
        nick=excluded.nick, body=excluded.body,
        created_at=excluded.created_at, poll=excluded.poll;
    end if;
    return new;
  elsif tg_op = 'UPDATE' then
    if new.pinned then
      insert into public.chat_pin(id,nick,body,created_at,poll)
      values(new.id,new.nick,new.body,new.created_at,new.poll)
      on conflict(id) do update set
        nick=excluded.nick, body=excluded.body,
        created_at=excluded.created_at, poll=excluded.poll;
    else
      delete from public.chat_pin where id=old.id;
    end if;
    return new;
  end if;
  return null;
end;
$$;

drop trigger if exists chat_pin_snapshot_sync on public.chat;
create trigger chat_pin_snapshot_sync
after insert or update or delete on public.chat
for each row execute function public.sync_chat_pin_snapshot();

insert into public.chat_pin(id,nick,body,created_at,poll)
select id,nick,body,created_at,poll from public.chat where pinned
on conflict(id) do update set
  nick=excluded.nick, body=excluded.body,
  created_at=excluded.created_at, poll=excluded.poll;

create or replace function public.api_v1(
  p_code text,
  p_action text default 'load',
  p_data jsonb default '{}'::jsonb
)
returns jsonb
language plpgsql
security definer
set search_path to 'public'
as $function$
declare
  r jsonb;
  act text := p_action;
  f text := p_data->>'frame';
  me invites;
  mid bigint;
begin
  select * into me from invites where code=p_code;
  if me.code is null then raise exception 'invite'; end if;
  if act='del_chat' and not (me.is_owner is true or me.rank=4) then raise exception 'forbidden'; end if;

  if act='frame' then
    update invites set frame=f
    where code=p_code and (f is null or exists(select 1 from badges b where b.code=p_code and b.badge=f));
    act:='load';
  elsif act='message_frame' then
    if f is not null and f not in (
      'silver_ice','gold','crimson','arcane_violet','frost_blue',
      'emerald','pearl','bloodsteel','amethyst','bronze'
    ) then raise exception 'message_frame'; end if;
    update invites set message_frame=f where code=p_code;
    act:='load';
  elsif act in ('poll','vote','pin') then
    mid := (p_data->>'id')::bigint;
    if act='poll' then
      if jsonb_array_length(p_data->'options') not between 2 and 8 or length(p_data::text)>1500
         or coalesce(trim(p_data->>'q'),'')='' then raise exception 'poll'; end if;
      insert into chat(nick,body,poll) values(me.nick,trim(p_data->>'q'),p_data->'options');
    elsif act='vote' then
      insert into votes
      select id,p_code,(p_data->>'opt')::int from chat
      where id=mid and (p_data->>'opt')::int >= 0
        and (p_data->>'opt')::int < jsonb_array_length(poll)
      on conflict(chat_id,code) do update set opt=excluded.opt;
    else
      if not me.is_admin then raise exception 'forbidden'; end if;
      if exists(select 1 from chat where id=mid) then
        update chat set pinned = (id=mid and not pinned) where pinned or id=mid;
      else
        -- The original message may already have been deleted; this still unpins its saved snapshot.
        delete from chat_pin where id=mid;
      end if;
    end if;
    act:='load';
  end if;

  r := api_mid(p_code,act,p_data);
  if act='img' then return r; end if;
  return r || jsonb_build_object(
    'mine',(select coalesce(jsonb_agg(badge order by badge),'[]') from badges where code=p_code),
    'frames',(select coalesce(jsonb_object_agg(nick,frame),'{}') from invites where frame is not null),
    'message_frames',(select coalesce(jsonb_object_agg(nick,message_frame),'{}') from invites where message_frame is not null),
    'pinned',(select to_jsonb(cp) from chat_pin cp order by created_at desc limit 1),
    'votes',(select coalesce(jsonb_agg(jsonb_build_object('id',chat_id,'opt',opt,'n',n,'my',my)),'[]') from
      (select chat_id,opt,count(*) n,bool_or(code=p_code) my from votes group by chat_id,opt) v)
  );
end
$function$;
