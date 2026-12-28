-- Временное имя регистрации не попадает в ленту; при смене ника старые записи переименовываются,
-- чтобы при исключении они находились по текущему нику.
create or replace function private.member_renamed() returns trigger
language plpgsql security definer set search_path = public, private as $f$
declare ids bigint[];
begin
  begin
    if starts_with(old.nick,'__pending__') then
      insert into private.feed(body) values('👋 '||new.nick||' теперь в союзе');
    else
      update private.feed set body = split_part(body,' ',1)||' '||new.nick||substr(body, strpos(body,' ')+1+length(old.nick))
       where starts_with(substr(body,strpos(body,' ')+1), old.nick||': ')
          or substr(body,strpos(body,' ')+1) = old.nick||' теперь в союзе';
      update private.notes set body = replace(body,'«'||old.nick||'»','«'||new.nick||'»')
       where strpos(body,'Поздравляем, «'||old.nick||'»')>0;
      update private.notes set body = split_part(body,' ',1)||' '||new.nick||substr(body, strpos(body,' ')+1+length(old.nick))
       where starts_with(substr(body,strpos(body,' ')+1), old.nick||' теперь в союзе')
          or starts_with(substr(body,strpos(body,' ')+1), old.nick||' лайкнул(а)')
          or starts_with(substr(body,strpos(body,' ')+1), old.nick||' отреагировал(а)')
          or starts_with(substr(body,strpos(body,' ')+1), old.nick||' отправил(а)');
      update public.chat set body = replace(body,'«'||old.nick||'»','«'||new.nick||'»')
       where nick='🏆 СИСТЕМА' and strpos(body,'Поздравляем, «'||old.nick||'»')>0;
    end if;
  exception when others then null; -- лента не должна мешать смене ника
  end;
  return new;
end $f$;

drop trigger if exists member_renamed on public.invites;
create trigger member_renamed after update of nick on public.invites
  for each row when (old.nick is distinct from new.nick) execute function private.member_renamed();

do $m$
declare d text := pg_get_functiondef('private.feed_track'::regproc);
  old_line text := $s$if tg_op='INSERT' then insert into feed(body) values('👋 '||new.nick||' теперь в союзе');$s$;
  new_line text := $s$if tg_op='INSERT' then if not starts_with(new.nick,'__pending__') then insert into feed(body) values('👋 '||new.nick||' теперь в союзе'); end if;$s$;
begin
  if strpos(d,new_line)=0 then
    if strpos(d,old_line)=0 then raise exception 'feed_track changed'; end if;
    execute replace(d,old_line,new_line);
  end if;
end $m$;
