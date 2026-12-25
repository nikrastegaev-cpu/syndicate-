insert into public.invites (nick, is_test, is_admin, is_owner, rank)
values ('VS', true, false, false, 1)
on conflict do nothing;

create table if not exists public.vs_broadcast_deliveries (
  broadcast_date date not null references public.vs_broadcasts(broadcast_date) on delete cascade,
  recipient_code text not null references public.invites(code) on delete cascade,
  dm_id bigint references public.dm(id) on delete set null,
  delivered_at timestamptz not null default now(),
  primary key (broadcast_date, recipient_code)
);

alter table public.vs_broadcast_deliveries enable row level security;
revoke all on table public.vs_broadcast_deliveries from public, anon, authenticated;

create or replace function public.vs_deliver_pending(p_code text)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $function$
declare
  v_user public.invites%rowtype;
  v_broadcast public.vs_broadcasts%rowtype;
  v_bot_code text;
  v_day date := (now() at time zone 'Europe/Moscow')::date;
  v_body text;
  v_offset integer;
  v_chunk text;
  v_dm_id bigint;
  v_first_dm_id bigint;
  v_inserted_code text;
begin
  select * into v_user
  from public.invites
  where code = p_code and is_test is not true;

  if not found then
    raise exception 'invite';
  end if;

  select code into v_bot_code
  from public.invites
  where nick = 'VS' and is_test is true
  limit 1;

  if v_bot_code is null then
    raise exception 'vs_bot_missing';
  end if;

  if p_code = v_bot_code then
    raise exception 'forbidden';
  end if;

  select * into v_broadcast
  from public.vs_broadcasts
  where broadcast_date = v_day and chat_id is not null;

  if not found then
    return jsonb_build_object('status', 'not_ready', 'date', v_day);
  end if;

  insert into public.vs_broadcast_deliveries (broadcast_date, recipient_code)
  values (v_day, p_code)
  on conflict (broadcast_date, recipient_code) do nothing
  returning recipient_code into v_inserted_code;

  if v_inserted_code is null then
    return jsonb_build_object('status', 'already_sent', 'date', v_day);
  end if;

  v_body := '⚔️ VS — ' || coalesce(v_broadcast.title, 'Объявление')
            || E'\n\n' || coalesce(v_broadcast.body, '');

  for v_offset in 1..char_length(v_body) by 500 loop
    v_chunk := substring(v_body from v_offset for 500);
    insert into public.dm (sender, recipient, body)
    values (v_bot_code, p_code, v_chunk)
    returning id into v_dm_id;

    if v_first_dm_id is null then
      v_first_dm_id := v_dm_id;
    end if;
  end loop;

  update public.vs_broadcast_deliveries
  set dm_id = v_first_dm_id
  where broadcast_date = v_day and recipient_code = p_code;

  return jsonb_build_object('status', 'delivered', 'date', v_day, 'message_id', v_first_dm_id);
end;
$function$;

grant execute on function public.vs_deliver_pending(text) to anon, authenticated;
