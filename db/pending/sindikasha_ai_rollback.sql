-- Disable the Edge function first. Preserve counters for the current UTC day.
begin;
drop function if exists public.reserve_sindikasha(text);
drop function if exists public.unlock_sindikasha(text,text);
delete from private.sindikasha_sessions;
commit;
