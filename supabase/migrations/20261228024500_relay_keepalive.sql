-- Резервный сервер на Render (free) засыпает после 15 минут простоя.
-- Пингуем его каждые 10 минут. Отключить: select cron.unschedule('relay-keepalive');
create extension if not exists pg_cron;
create extension if not exists pg_net;

select cron.schedule('relay-keepalive', '*/10 * * * *',
  $$select net.http_get(url := 'https://syndicate-relay.onrender.com/healthz', timeout_milliseconds := 90000)$$);
