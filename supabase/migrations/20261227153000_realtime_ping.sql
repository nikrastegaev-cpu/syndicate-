-- Пустой сигнал «есть новое» через Realtime: клиентам не нужно опрашивать сервер каждые 5 секунд.
-- Ни текстов, ни кодов в сигнале нет. Ошибка сигнала никогда не должна мешать записи.
create or replace function private.ping_once(p_topic text) returns void
language plpgsql security definer set search_path = '' as $$
declare sent text := coalesce(current_setting('app.pinged', true), '');
begin
  if strpos(sent, '|' || p_topic || '|') > 0 then return; end if;
  perform set_config('app.pinged', sent || '|' || p_topic || '|', true);
  perform realtime.send('{}'::jsonb, 'ping', p_topic, false);
end $$;

create or replace function private.ping_user(p_code text) returns void
language sql security definer set search_path = '' as $$
  select private.ping_once('u:' || encode(sha256(convert_to(p_code, 'UTF8')), 'hex'));
$$;

create or replace function private.ping_trigger() returns trigger
language plpgsql security definer set search_path = '' as $$
declare r record; m record;
begin
  begin
    if tg_op = 'DELETE' then r := old; else r := new; end if;
    if tg_table_name = 'dm' then
      perform private.ping_user(r.sender);
      perform private.ping_user(r.recipient);
    elsif tg_table_name = 'dm_group_messages' then
      for m in select code from public.dm_group_members where group_id = r.group_id loop
        perform private.ping_user(m.code);
      end loop;
    elsif tg_table_name = 'dm_reactions' then
      if r.group_id is not null then
        for m in select code from public.dm_group_members where group_id = r.group_id loop
          perform private.ping_user(m.code);
        end loop;
      else
        for m in select sender, recipient from public.dm where id = r.message_id loop
          perform private.ping_user(m.sender);
          perform private.ping_user(m.recipient);
        end loop;
      end if;
    else
      perform private.ping_once('sync');
    end if;
  exception when others then
    raise warning 'ping failed: %', sqlerrm;
  end;
  return null;
end $$;

revoke all on function private.ping_once(text), private.ping_user(text), private.ping_trigger() from public, anon, authenticated;

do $$
declare t text;
begin
  foreach t in array array['chat','reactions','votes','news','news_comments','news_reactions','news_comment_likes','events','rsvp','vs_schedule','dm','dm_group_messages','dm_reactions'] loop
    execute format('drop trigger if exists ping_change on public.%I', t);
    execute format('drop trigger if exists ping_update on public.%I', t);
    execute format('create trigger ping_change after insert or delete on public.%I for each row execute function private.ping_trigger()', t);
    execute format('create trigger ping_update after update on public.%I for each row when (old.* is distinct from new.*) execute function private.ping_trigger()', t);
  end loop;
end $$;
