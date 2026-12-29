-- Автор и отметка «важное» у новостей.
alter table public.news add column if not exists author text;
alter table public.news add column if not exists important boolean not null default false;

do $m$
declare def text; neu text;
begin
  select pg_get_functiondef('public.api_core(text,text,jsonb)'::regprocedure) into def;
  neu := replace(def, 'insert into news(title,body,img) values(p_data->>''title'',p_data->>''body'',pic);',
                      'insert into news(title,body,img,author) values(p_data->>''title'',p_data->>''body'',pic,me.nick);');
  if neu <> def then execute neu; end if;
  select pg_get_functiondef('public.poll_api(text,text,jsonb)'::regprocedure) into def;
  neu := replace(def, 'insert into news(title, body, poll, poll_pinned) values (q, ''Опрос союза. Выберите вариант ниже.'', opts, pin);',
                      'insert into news(title, body, poll, poll_pinned, author) values (q, ''Опрос союза. Выберите вариант ниже.'', opts, pin, me.nick);');
  if neu <> def then execute neu; end if;
end $m$;

create or replace function public.news_important(p_code text, p_id bigint, p_on boolean)
returns void language plpgsql security definer set search_path = public
as $f$
begin
  if not exists(select 1 from invites where code = p_code and (is_owner is true or is_admin is true)) then
    raise exception 'forbidden';
  end if;
  update news set important = coalesce(p_on, false) where id = p_id;
end
$f$;
revoke all on function public.news_important(text, bigint, boolean) from public;
grant execute on function public.news_important(text, bigint, boolean) to anon, authenticated;
