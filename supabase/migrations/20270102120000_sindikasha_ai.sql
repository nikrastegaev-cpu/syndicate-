begin;
create schema if not exists private;
create table if not exists private.sindikasha_usage (
 subject text primary key,
 day date not null,
 used integer not null check (used between 1 and 100),
 last_at timestamptz not null
);
alter table private.sindikasha_usage enable row level security;
revoke all on private.sindikasha_usage from public, anon, authenticated;
create table if not exists private.sindikasha_attempts (like private.sindikasha_usage including all);
create table if not exists private.sindikasha_sessions (
 member_key text primary key,
 token_hash bytea unique not null,
 credential_hash bytea not null,
 expires_at timestamptz not null
);
alter table private.sindikasha_attempts enable row level security;
alter table private.sindikasha_sessions enable row level security;
revoke all on private.sindikasha_attempts, private.sindikasha_sessions from public, anon, authenticated;
create function public.unlock_sindikasha(p_code text,p_password text) returns text
language plpgsql security definer set search_path = '' as $$
declare
 member_key text;
 credential text;
 token text;
 stamp timestamptz;
 today date;
begin
 if p_code is null or p_code !~ '^[a-f0-9]{32}$' or p_password is null
    or octet_length(p_password) not between 1 and 72 then return 'denied'; end if;
 select password_hash into credential from public.invites where code=p_code and password_hash is not null
   and is_test is false and left(nick,11)<>'__pending__' for share;
 if not found then return 'denied'; end if;
 member_key:=encode(sha256(convert_to('sindi:'||p_code,'UTF8')),'hex');
 perform pg_advisory_xact_lock(728419,24);
 stamp:=clock_timestamp();
 today:=(stamp at time zone 'UTC')::date;
 if exists(select 1 from private.sindikasha_attempts where
   (subject=member_key and last_at>stamp-interval '15 seconds') or
   (day=today and ((subject='global' and used>=100) or (subject=member_key and used>=5))))
 then return 'limit'; end if;
 insert into private.sindikasha_attempts as a values ('global',today,1,stamp),(member_key,today,1,stamp)
 on conflict(subject) do update set day=today,used=case when a.day=today then a.used+1 else 1 end,last_at=stamp;
 if extensions.crypt(p_password,credential) is distinct from credential then return 'denied'; end if;
 token:=encode(extensions.gen_random_bytes(32),'hex');
 insert into private.sindikasha_sessions values (member_key,sha256(convert_to(token,'UTF8')),
   sha256(convert_to(credential,'UTF8')),stamp+interval '12 hours')
 on conflict on constraint sindikasha_sessions_pkey do update set token_hash=excluded.token_hash,
   credential_hash=excluded.credential_hash,expires_at=excluded.expires_at;
 return token;
end $$;
revoke all on function public.unlock_sindikasha(text,text) from public, anon, authenticated;
grant execute on function public.unlock_sindikasha(text,text) to service_role;
create function public.reserve_sindikasha(p_token text) returns text
language plpgsql security definer set search_path = '' as $$
declare
 member_key text;
 stamp timestamptz;
 today date;
begin
 if p_token is null or p_token !~ '^[a-f0-9]{64}$' then return 'denied'; end if;
 select s.member_key into member_key from private.sindikasha_sessions s
 join public.invites i on s.member_key=encode(sha256(convert_to('sindi:'||i.code,'UTF8')),'hex')
 where s.token_hash=sha256(convert_to(p_token,'UTF8')) and s.expires_at>clock_timestamp()
 and s.credential_hash=sha256(convert_to(i.password_hash,'UTF8'))
 and i.is_test is false and left(i.nick,11)<>'__pending__'
 for share of s,i;
 if not found then return 'denied'; end if;
 perform pg_advisory_xact_lock(728419,23);
 stamp:=clock_timestamp();
 today:=(stamp at time zone 'UTC')::date;
 if exists(select 1 from private.sindikasha_usage where subject=member_key and last_at>stamp-interval '15 seconds')
 then return 'burst'; end if;
 if exists(select 1 from private.sindikasha_usage where day=today and
    ((subject='global' and used>=100) or (subject=member_key and used>=5)))
 then return 'limit'; end if;
 insert into private.sindikasha_usage as u values ('global',today,1,stamp),(member_key,today,1,stamp)
 on conflict(subject) do update set day=today,used=case when u.day=today then u.used+1 else 1 end,last_at=stamp;
 return 'ok';
end $$;
revoke all on function public.reserve_sindikasha(text) from public, anon, authenticated;
grant execute on function public.reserve_sindikasha(text) to service_role;
commit;
