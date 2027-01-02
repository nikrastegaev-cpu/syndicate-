begin;
-- Preserve the own-code comparison for cached clients, never disclose other bearer codes.
CREATE OR REPLACE FUNCTION public.dm_reaction_list(p_code text, p_with text, p_ids bigint[])
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare gid uuid; other text;
begin
  if not exists(select 1 from invites where code=p_code) then raise exception 'invite'; end if;
  if p_with like 'group:%' then
    begin gid:=substring(p_with from 7)::uuid; exception when others then raise exception 'group'; end;
    if not exists(select 1 from dm_group_members where group_id=gid and code=p_code) then raise exception 'forbidden'; end if;
    return coalesce((select jsonb_agg(jsonb_build_object('message_id',r.message_id,'code',case when r.code=p_code then p_code else null end,'emoji',r.emoji,'nick',i.nick) order by r.message_id,r.code)
      from dm_reactions r join invites i on i.code=r.code join dm_group_messages m on m.id=r.message_id and m.group_id=gid
      where r.group_id=gid and r.message_id=any(coalesce(p_ids,'{}'::bigint[]))), '[]'::jsonb);
  end if;
  select code into other from invites where nick=p_with and code<>p_code;
  if other is null then raise exception 'nobody'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('message_id',r.message_id,'code',case when r.code=p_code then p_code else null end,'emoji',r.emoji,'nick',i.nick) order by r.message_id,r.code)
    from dm_reactions r join invites i on i.code=r.code join dm d on d.id=r.message_id
    where r.group_id is null and r.message_id=any(coalesce(p_ids,'{}'::bigint[]))
      and ((d.sender=p_code and d.recipient=other) or (d.sender=other and d.recipient=p_code))), '[]'::jsonb);
end $function$
;
commit;

