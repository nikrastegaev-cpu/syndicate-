DO $migration$
DECLARE
  definition text;
  old_block text := $old$    update dm set seen=true where recipient=p_code and sender=other and not seen;
  end if;
  return jsonb_build_object(
$old$;
  new_block text := $new$    update dm set seen=true where recipient=p_code and sender=other and not seen;
    return jsonb_build_object(
      'list',(select coalesce(jsonb_agg(x order by id desc),'[]') from (select d.id,d.body,d.created_at,d.edited_at,d.sender=p_code mine,i.nick,d.seen from dm d join invites i on i.code=d.sender where (d.sender=p_code and d.recipient=other) or (d.sender=other and d.recipient=p_code) order by d.id desc limit 100) x),
      'unread',(select coalesce(jsonb_object_agg(nick,n),'{}') from (select i.nick,count(*) n from dm d join invites i on i.code=d.sender where d.recipient=p_code and not d.seen group by i.nick) u)
    );
  end if;
  return jsonb_build_object(
$new$;
BEGIN
  SELECT pg_get_functiondef(p.oid) INTO definition
  FROM pg_proc p JOIN pg_namespace n ON n.oid=p.pronamespace
  WHERE n.nspname='public' AND p.proname='dm' AND p.pronargs=3;
  IF definition IS NULL THEN RAISE EXCEPTION 'public.dm(text,text,text) not found'; END IF;
  IF position(old_block in definition)=0 THEN RAISE EXCEPTION 'Expected DM poll block not found; refusing to alter function'; END IF;
  EXECUTE replace(definition,old_block,new_block);
END
$migration$;