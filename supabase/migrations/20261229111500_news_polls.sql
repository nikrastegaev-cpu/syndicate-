-- Опросы в ленте новостей с отдельным закреплением в общем чате. Только добавления.
alter table public.news add column if not exists poll jsonb;
alter table public.news add column if not exists poll_pinned boolean not null default false;

create table if not exists public.news_votes (
  news_id bigint not null references public.news(id) on delete cascade,
  code text not null references public.invites(code) on delete cascade,
  opt int not null,
  primary key (news_id, code)
);
alter table public.news_votes enable row level security;
revoke all on table public.news_votes from anon, authenticated;

create or replace function public.poll_api(p_code text, p_action text default 'load', p_data jsonb default '{}'::jsonb)
returns jsonb language plpgsql security definer set search_path = public
as $f$
declare me invites; mid bigint; q text; opts jsonb; v int; pin boolean; boss boolean;
begin
  select * into me from invites where code = p_code;
  if not found or left(me.nick, 11) = '__pending__' then raise exception 'invite'; end if;
  boss := me.is_owner is true or me.is_admin is true;
  if p_action in ('create', 'pin') and not boss then raise exception 'forbidden'; end if;
  if p_action = 'create' then
    q := trim(coalesce(p_data->>'q', ''));
    select jsonb_agg(trim(x.value) order by x.ord) into opts
      from jsonb_array_elements_text(coalesce(p_data->'options', '[]'::jsonb)) with ordinality x(value, ord)
      where trim(x.value) <> '';
    if char_length(q) not between 1 and 100 or coalesce(jsonb_array_length(opts), 0) not between 2 and 8
       or exists(select 1 from jsonb_array_elements_text(opts) t where char_length(t) > 80) then
      raise exception 'poll';
    end if;
    pin := coalesce((p_data->>'pin')::boolean, false);
    if pin then update news set poll_pinned = false where poll_pinned; end if;
    insert into news(title, body, poll, poll_pinned) values (q, 'Опрос союза. Выберите вариант ниже.', opts, pin);
  elsif p_action = 'vote' then
    mid := (p_data->>'id')::bigint; v := (p_data->>'opt')::int;
    insert into news_votes(news_id, code, opt)
      select id, p_code, v from news
      where id = mid and poll is not null and v >= 0 and v < jsonb_array_length(poll)
      on conflict (news_id, code) do update set opt = excluded.opt;
  elsif p_action = 'pin' then
    mid := (p_data->>'id')::bigint; pin := coalesce((p_data->>'pin')::boolean, false);
    if pin then update news set poll_pinned = false where poll_pinned and id <> mid; end if;
    update news set poll_pinned = pin where id = mid and poll is not null;
  end if;
  return jsonb_build_object('boss', boss, 'polls', (
    select coalesce(jsonb_agg(jsonb_build_object(
      'id', n.id, 'q', n.title, 'options', n.poll, 'pinned', n.poll_pinned,
      'my', (select opt from news_votes where news_id = n.id and code = p_code),
      'counts', (select jsonb_agg((select count(*) from news_votes v2 where v2.news_id = n.id and v2.opt = i) order by i)
                 from generate_series(0, jsonb_array_length(n.poll) - 1) i)
    ) order by n.created_at desc), '[]'::jsonb)
    from news n
    where n.poll is not null
      and (n.poll_pinned or n.id in (select id from news order by created_at desc limit 30))
  ));
end
$f$;

revoke all on function public.poll_api(text, text, jsonb) from public;
grant execute on function public.poll_api(text, text, jsonb) to anon, authenticated;
