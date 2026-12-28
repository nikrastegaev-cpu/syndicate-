-- При удалении участника убираем следы о нём из лент и чужих уведомлений.
create or replace function private.forget_member() returns trigger
language plpgsql security definer set search_path = public, private as $f$
declare who text := old.nick; feed_ids bigint[]; chat_ids bigint[];
begin
  delete from private.ach_log where code=old.code; delete from private.visits where code=old.code;
  delete from private.birthdays where code=old.code; delete from private.cheers where code=old.code;
  delete from private.note_read where code=old.code;

  -- общая лента: вступление, рамки, ранги, медали
  select array_agg(id) into feed_ids from private.feed
   where body = '👋 '||who||' теперь в союзе'
      or starts_with(body,'🖼️ '||who||': ') or starts_with(body,'⬆️ '||who||': ')
      or starts_with(body,'↔️ '||who||': ') or starts_with(body,'🎖 '||who||': ');
  delete from private.feed where id = any(feed_ids);

  -- системные поздравления в общем чате
  select array_agg(id) into chat_ids from public.chat
   where nick='🏆 СИСТЕМА' and strpos(body,'Поздравляем, «'||who||'»')>0;
  delete from public.chat where id = any(chat_ids);

  -- уведомления: свои, общие про него и чужие от него
  delete from private.notes n
   where n.code=old.code
      or strpos(n.key,old.code)>0
      or n.key in (select 'feed:'||x from unnest(feed_ids) x)
      or n.key in (select 'chat:'||x from unnest(chat_ids) x)
      or strpos(n.body,'Поздравляем, «'||who||'»')>0
      or starts_with(substr(n.body,strpos(n.body,' ')+1), who||' лайкнул(а)')
      or starts_with(substr(n.body,strpos(n.body,' ')+1), who||' отреагировал(а)')
      or starts_with(substr(n.body,strpos(n.body,' ')+1), who||' отправил(а)');

  delete from public.chat_pin where nick=who;
  delete from public.splats where by_nick=who or target_nick=who;
  delete from public.like_pushed where sender in (old.code,who) or receiver in (old.code,who);
  delete from public.news_comment_likes where code=old.code;
  return old;
end $f$;
