CREATE OR REPLACE FUNCTION public.login_camp(p_game_id text, p_password text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
declare
  v_login text := lower(btrim(coalesce(p_game_id, '')));
  v_ip text := 'unknown'; v_headers jsonb; v_code text; v_hash text; v_is_test boolean;
  v_attempts integer; v_locked timestamptz;
begin
  if v_login = '' or p_password is null or octet_length(p_password) > 72 then
    return jsonb_build_object('ok', false, 'error', 'login_failed');
  end if;
  begin
    v_headers := nullif(current_setting('request.headers', true), '')::jsonb;
    v_ip := coalesce(nullif(v_headers->>'cf-connecting-ip', ''),nullif(v_headers->>'x-real-ip', ''),nullif(split_part(coalesce(v_headers->>'x-forwarded-for', ''), ',', 1), ''),'unknown');
  exception when others then v_ip := 'unknown'; end;
  select attempts, locked_until into v_attempts, v_locked from public.login_attempts
   where login_key = v_login and ip_key = v_ip for update;
  if v_locked is not null and v_locked > now() then
    return jsonb_build_object('ok', false, 'error', 'login_locked');
  end if;
  select code, password_hash, is_test into v_code, v_hash, v_is_test from public.invites
   where lower(btrim(coalesce(game_id,''))) = v_login or lower(btrim(nick)) = v_login
   order by case when lower(btrim(coalesce(game_id,''))) = v_login then 0 else 1 end limit 1;
  if v_code is null
     or (v_hash is null and (not coalesce(v_is_test,false) or p_password <> ''))
     or (v_hash is not null and extensions.crypt(p_password, v_hash) <> v_hash) then
    insert into public.login_attempts(login_key, ip_key, attempts, window_started_at, locked_until)
    values (v_login, v_ip, 1, now(), null)
    on conflict (login_key, ip_key) do update
      set attempts = case when public.login_attempts.window_started_at < now() - interval '15 minutes' then 1 else public.login_attempts.attempts + 1 end,
          window_started_at = case when public.login_attempts.window_started_at < now() - interval '15 minutes' then now() else public.login_attempts.window_started_at end,
          locked_until = case when (case when public.login_attempts.window_started_at < now() - interval '15 minutes' then 1 else public.login_attempts.attempts + 1 end) >= 8 then now() + interval '15 minutes' else null end;
    return jsonb_build_object('ok', false, 'error', 'login_failed');
  end if;
  delete from public.login_attempts where login_key = v_login and ip_key = v_ip;
  return jsonb_build_object('ok', true, 'code', v_code);
end;
$function$;
