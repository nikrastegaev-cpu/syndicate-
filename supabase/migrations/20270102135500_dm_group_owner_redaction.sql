begin;
-- Preserve owner checks in cached clients without revealing group creator credentials.
CREATE OR REPLACE FUNCTION public.dm(p_code text, p_with text DEFAULT NULL::text, p_body text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  other text;
  other_test boolean := false;
  gid uuid;
  new_message_id bigint;
  own_nick text;
begin
  if not exists(select 1 from invites where code=p_code) then raise exception 'invite'; end if;
  if p_with like 'group:%' then
    begin gid := substring(p_with from 7)::uuid; exception when others then raise exception 'group'; end;
    if not exists(select 1 from dm_group_members where group_id=gid and code=p_code) then raise exception 'forbidden'; end if;
    if coalesce(trim(p_body),'')<>'' then
      insert into dm_group_messages(group_id,sender,body) values(gid,p_code,left(p_body,500)) returning id into new_message_id;
      update dm_group_members set last_seen_at=now() where group_id=gid and code=p_code;
      select nick into own_nick from invites where code=p_code;
      return jsonb_build_object('list',jsonb_build_array(jsonb_build_object('id',new_message_id,'body',left(p_body,500),'created_at',now(),'edited_at',null,'mine',true,'nick',own_nick,'seen',false)));
    end if;
    update dm_group_members set last_seen_at=now() where group_id=gid and code=p_code;
    return jsonb_build_object(
      'group',(select jsonb_build_object('id',g.id,'name',g.name,'members',(select count(*) from dm_group_members m where m.group_id=g.id),'created_by',case when g.created_by=p_code then p_code else null end,'avatar_at',g.avatar_at) from dm_groups g where g.id=gid),
      'list',(select coalesce(jsonb_agg(x order by id desc),'[]') from (select m.id,m.body,m.created_at,m.edited_at,m.sender=p_code mine,i.nick,exists(select 1 from dm_group_members r where r.group_id=m.group_id and r.code<>m.sender and r.last_seen_at>=m.created_at) seen from dm_group_messages m join invites i on i.code=m.sender where m.group_id=gid order by m.id desc limit 100) x),
      'unread',(select coalesce(jsonb_object_agg(u.id::text,u.n),'{}') from (select g.id,count(distinct m.id) n from dm_groups g join dm_group_members mine on mine.group_id=g.id and mine.code=p_code left join dm_group_messages m on m.group_id=g.id and m.sender<>p_code and m.created_at>mine.last_seen_at group by g.id) u)
    );
  end if;
  if p_with is not null then
    select code,is_test into other,other_test from invites where nick=p_with and code<>p_code;
    if other is null then raise exception 'nobody'; end if;
    if other_test and lower(p_with)=lower('Тест-бот') and not exists(select 1 from invites where code=p_code and is_owner is true) then raise exception 'nobody'; end if;
    if coalesce(trim(p_body),'')<>'' then
      insert into dm(sender,recipient,body) values(p_code,other,left(p_body,500)) returning id into new_message_id;
      update dm set seen=true where recipient=p_code and sender=other and not seen;
      select nick into own_nick from invites where code=p_code;
      return jsonb_build_object('list',jsonb_build_array(jsonb_build_object('id',new_message_id,'body',left(p_body,500),'created_at',now(),'edited_at',null,'mine',true,'nick',own_nick,'seen',false)));
    end if;
    update dm set seen=true where recipient=p_code and sender=other and not seen;
    return jsonb_build_object(
      'list',(select coalesce(jsonb_agg(x order by id desc),'[]') from (select d.id,d.body,d.created_at,d.edited_at,d.sender=p_code mine,i.nick,d.seen from dm d join invites i on i.code=d.sender where (d.sender=p_code and d.recipient=other) or (d.sender=other and d.recipient=p_code) order by d.id desc limit 100) x),
      'unread',(select coalesce(jsonb_object_agg(nick,n),'{}') from (select i.nick,count(*) n from dm d join invites i on i.code=d.sender where d.recipient=p_code and not d.seen group by i.nick) u)
    );
  end if;
  return jsonb_build_object(
    'list',(select coalesce(jsonb_agg(x order by id desc),'[]') from (select d.id,d.body,d.created_at,d.edited_at,d.sender=p_code mine,i.nick,d.seen from dm d join invites i on i.code=d.sender where (d.sender=p_code and d.recipient=other) or (d.sender=other and d.recipient=p_code) order by d.id desc limit 100) x),
    'unread',(select coalesce(jsonb_object_agg(nick,n),'{}') from (select i.nick,count(*) n from dm d join invites i on i.code=d.sender where d.recipient=p_code and not d.seen group by i.nick) u),
    'conversations',(select coalesce(jsonb_agg(x order by last_at desc),'[]') from (select i.nick,max(d.created_at) last_at,(array_agg(d.body order by d.id desc))[1] preview,count(*) filter(where d.recipient=p_code and not d.seen) unread from dm d join invites i on i.code=case when d.sender=p_code then d.recipient else d.sender end where d.sender=p_code or d.recipient=p_code group by i.nick) x),
    'groups',(select coalesce(jsonb_agg(x order by last_at desc),'[]') from (select g.id,g.name,case when g.created_by=p_code then p_code else null end as created_by,g.avatar_at,max(m.created_at) last_at,(array_agg(i.nick||': '||m.body order by m.id desc))[1] preview,count(distinct m.id) filter(where m.sender<>p_code and m.created_at>mine.last_seen_at) unread,count(distinct gm.code) members from dm_groups g join dm_group_members mine on mine.group_id=g.id and mine.code=p_code join dm_group_members gm on gm.group_id=g.id left join dm_group_messages m on m.group_id=g.id left join invites i on i.code=m.sender group by g.id,g.name,g.created_by,g.avatar_at,mine.last_seen_at) x)
  );
end
$function$
;
commit;

