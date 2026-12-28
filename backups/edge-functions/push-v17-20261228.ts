import webpush from 'npm:web-push@3.6.7';
import { createClient } from 'npm:@supabase/supabase-js@2.45.4';
const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
const cors = { 'Access-Control-Allow-Origin': '*', 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'GET, POST, OPTIONS' };
const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });
const hosts = /(^|\.)(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)$/;

async function keys() {
  let { data } = await db.from('push_keys').select('*').maybeSingle();
  if (!data) {
    const k = webpush.generateVAPIDKeys();
    await db.from('push_keys').insert({ public: k.publicKey, private: k.privateKey });
    ({ data } = await db.from('push_keys').select('*').single());
  }
  return data;
}

async function push(subs: any[], titleText: string, bodyText: string, tag: string) {
  if (!subs.length) return 0;
  const k = await keys();
  webpush.setVapidDetails(Deno.env.get('SUPABASE_URL')!, k.public, k.private);
  let sent = 0;
  const clean = (value: unknown) => String(value ?? '')
    .replace(/https?:\/\/\S+\/public\/files\/\S+/g, '📎 файл')
    .replace(/^from\s+1st\s+Syndicate\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  const title = clean(titleText).slice(0, 72) || '1st Syndicate';
  const body = clean(bodyText).slice(0, 160);
  await Promise.all(subs.map(async (s) => {
    try {
      await webpush.sendNotification(s.sub, JSON.stringify({ title, body, tag }), { TTL: 86400 });
      sent++;
    } catch (e) {
      const status = (e as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) await db.from('push_subs').delete().eq('endpoint', s.endpoint);
      else console.error(status, (e as Error).message);
    }
  }));
  return sent;
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (req.method === 'GET') return reply({ ok: true, service: 'push' });
  if (req.method !== 'POST') return reply({ error: 'method_not_allowed' }, 405);
  try {
    const rawBody = await req.text();
    if (!rawBody.trim()) return reply({ error: 'empty_request_body' }, 400);
    let payload: any;
    try {
      payload = JSON.parse(rawBody);
    } catch {
      return reply({ error: 'invalid_json' }, 400);
    }
    const { code, action, sub, kind, to, ext, item_id } = payload;
    const { data: me } = await db.from('invites').select('*').eq('code', String(code)).maybeSingle();
    if (!me) return reply({ error: 'invite' }, 403);
    if (action === 'key') return reply({ key: (await keys()).public });
    if (action === 'sub') {
      const url = new URL(sub.endpoint);
      if (url.protocol !== 'https:' || !hosts.test(url.hostname)) return reply({ error: 'endpoint' }, 400);
      const { error } = await db.from('push_subs').upsert({ endpoint: sub.endpoint, code: me.code, sub });
      if (error) throw error;
      return reply({ ok: true });
    }
    if (action === 'unsub') {
      const endpoint = String(sub?.endpoint ?? '');
      if (!endpoint) return reply({ error: 'endpoint' }, 400);
      const { error } = await db.from('push_subs').delete().eq('endpoint', endpoint).eq('code', me.code);
      if (error) throw error;
      return reply({ ok: true });
    }
    if (action === 'test') {
      const { data: subs, error } = await db.from('push_subs').select('*').eq('code', me.code);
      if (error) throw error;
      if (!subs?.length) return reply({ sent: 0, reason: 'device_not_subscribed' });
      const sent = await push(subs, me.nick, '🤔', 'push-test-' + me.code);
      return reply({ sent, reason: sent ? 'ok' : 'web_push_rejected_or_unavailable' });
    }
    if (action === 'upload') {
      if (!/^(mp3|m4a|aac|wav|ogg|flac|mp4|mov|webm|jpg|jpeg|png|gif|webp|heic|heif|pdf|txt|zip|doc|docx|xls|xlsx)$/.test(String(ext))) return reply({ error: 'type' }, 400);
      const store = db.storage.from('files');
      const { data: old } = await store.list('', { limit: 100, sortBy: { column: 'created_at', order: 'asc' } });
      const gone = (old ?? []).filter((f) => Date.now() - Date.parse(f.created_at) > 86400000).map((f) => f.name);
      if (gone.length) await store.remove(gone);
      const path = crypto.randomUUID() + '.' + ext;
      const { data, error } = await store.createSignedUploadUrl(path);
      if (error) throw error;
      return reply({ path, token: data.token });
    }
    if (action === 'send' && kind === 'dm_group') {
      const groupId = String(ext ?? '');
      const { data: membership } = await db.from('dm_group_members').select('group_id').eq('group_id', groupId).eq('code', me.code).maybeSingle();
      if (!membership) return reply({ error: 'forbidden' }, 403);
      const { data: item, error: itemError } = await db.from('dm_group_messages').select('id,body,created_at,group_id,sender')
        .eq('id', Number(item_id)).eq('group_id', groupId).eq('sender', me.code).maybeSingle();
      if (itemError) throw itemError;
      if (!item || Date.now() - Date.parse(item.created_at) > 300000) return reply({ sent: 0, reason: 'message_not_found_or_expired' });
      const { data: group } = await db.from('dm_groups').select('name').eq('id', groupId).maybeSingle();
      const { data: members, error: memberError } = await db.from('dm_group_members').select('code').eq('group_id', groupId).neq('code', me.code);
      if (memberError) throw memberError;
      const codes = (members ?? []).map((m) => m.code);
      const { data: subs, error: subError } = codes.length
        ? await db.from('push_subs').select('*').in('code', codes)
        : { data: [], error: null };
      if (subError) throw subError;
      if (!subs?.length) return reply({ sent: 0, reason: 'group_members_have_no_push_subscriptions' });
      const { error: dup } = await db.from('pushed').insert({ kind, item: item.id });
      if (dup) return reply({ sent: 0, reason: 'already_processed' });
      const sent = await push(subs, me.nick, (group?.name ? group.name + ' · ' : '') + (item.body || '📎 Вложение'), 'group-' + item.id);
      if (!sent) {
        await db.from('pushed').delete().eq('kind', kind).eq('item', item.id);
        return reply({ sent: 0, reason: 'web_push_rejected_or_unavailable' });
      }
      return reply({ sent });
    }
    if (action === 'send' && kind === 'dm') {
      const { data: other, error: otherError } = await db.from('invites').select('code,nick').eq('nick', String(to ?? '').trim()).maybeSingle();
      if (otherError) throw otherError;
      if (!other) return reply({ sent: 0, reason: 'recipient_not_found' });
      const { data: item, error: itemError } = await db.from('dm').select('id,body,created_at,sender,recipient')
        .eq('id', Number(item_id)).eq('sender', me.code).eq('recipient', other.code).maybeSingle();
      if (itemError) throw itemError;
      if (!item || Date.now() - Date.parse(item.created_at) > 300000) return reply({ sent: 0, reason: 'message_not_found_or_expired' });
      // Skip OS push while the recipient is actively viewing this exact DM.
      const { data: active, error: presenceError } = await db.from('dm_presence').select('active_at')
        .eq('code', other.code).eq('peer_code', me.code)
        .gt('active_at', new Date(Date.now() - 20000).toISOString()).maybeSingle();
      if (presenceError) throw presenceError;
      if (active) return reply({ sent: 0, reason: 'recipient_viewing_conversation' });
      const { data: subs, error: subError } = await db.from('push_subs').select('*').eq('code', other.code);
      if (subError) throw subError;
      if (!subs?.length) return reply({ sent: 0, reason: 'recipient_has_no_push_subscription' });
      const { error: dup } = await db.from('pushed').insert({ kind, item: item.id });
      if (dup) return reply({ sent: 0, reason: 'already_processed' });
      const sent = await push(subs, me.nick, item.body || '📎 Вложение', 'dm-' + item.id);
      if (!sent) {
        await db.from('pushed').delete().eq('kind', kind).eq('item', item.id);
        return reply({ sent: 0, reason: 'web_push_rejected_or_unavailable' });
      }
      return reply({ sent });
    }
    if (kind === 'chat') return reply({ sent: 0, reason: 'chat_push_disabled' });
    if (action !== 'send' || !['news', 'event'].includes(kind)) return reply({ error: 'action' }, 400);
    if (kind === 'news' && !me.is_admin) return reply({ error: 'forbidden' }, 403);
    if (kind === 'event' && !me.is_admin && !me.is_owner) return reply({ error: 'forbidden' }, 403);

    if (kind === 'event') {
      const { data: item, error } = await db.from('events').select('*').eq('id', Number(item_id)).maybeSingle();
      if (error) throw error;
      if (!item) return reply({ sent: 0, reason: 'event_not_found' });
      const { error: dup } = await db.from('pushed').insert({ kind, item: item.id });
      if (dup) return reply({ sent: 0, reason: 'already_processed' });
      const { data: eventSubs, error: subError } = await db.from('push_subs').select('*').neq('code', me.code);
      if (subError) throw subError;
      const when = item.starts ? new Date(item.starts).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }) : '';
      const sent = await push(eventSubs ?? [], 'Событие', item.title + (when ? ' · ' + when : ''), 'event-' + item.id);
      if (!sent) await db.from('pushed').delete().eq('kind', kind).eq('item', item.id);
      return reply({ sent, reason: sent ? 'ok' : (eventSubs?.length ? 'web_push_rejected_or_unavailable' : 'no_active_subscriptions') });
    }

    if (kind === 'news') {
      const { data: rows, error: rowError } = await db.from('news').select('*').order('id', { ascending: false }).limit(1);
      if (rowError) throw rowError;
      const item = rows?.[0];
      if (!item || (item.created_at && Date.now() - Date.parse(item.created_at) > 60000)) return reply({ sent: 0 });
      const { error: dup } = await db.from('pushed').insert({ kind, item: item.id });
      if (dup) return reply({ sent: 0, reason: 'already_processed' });
      const { data: subs, error: subError } = await db.from('push_subs').select('*').neq('code', me.code);
      if (subError) throw subError;
      const sent = await push(subs ?? [], 'Новости', item.title + (item.body ? ' · ' + item.body : ''), 'news-' + item.id);
      if (!sent) await db.from('pushed').delete().eq('kind', kind).eq('item', item.id);
      return reply({ sent, reason: sent ? 'ok' : (subs?.length ? 'web_push_rejected_or_unavailable' : 'no_active_subscriptions') });
    }

    let q = db.from('chat').select('*').order('id', { ascending: false }).limit(1);
    if (item_id) q = q.eq('id', Number(item_id));
    q = q.eq('nick', me.nick);
    const { data: rows, error: rowError } = await q;
    if (rowError) throw rowError;
    const item = rows?.[0];
    if (!item || (item.created_at && Date.now() - Date.parse(item.created_at) > 60000)) return reply({ sent: 0, reason: 'message_not_found_or_expired' });
    const { error: dup } = await db.from('pushed').insert({ kind, item: item.id });
    if (dup) return reply({ sent: 0, reason: 'already_processed' });
    const { data: subs, error: subError } = await db.from('push_subs').select('*').neq('code', me.code);
    if (subError) throw subError;
    const body = item.body || (item.img ? '📷 Фото' : item.poll ? '📊 Опрос' : 'Новое сообщение');
    const sent = await push(subs ?? [], me.nick, body, 'chat-' + item.id);
    if (!sent) await db.from('pushed').delete().eq('kind', kind).eq('item', item.id);
    return reply({ sent, reason: sent ? 'ok' : (subs?.length ? 'web_push_rejected_or_unavailable' : 'no_active_subscriptions') });
  } catch (e) {
    console.error(e);
    return reply({ error: 'server' }, 500);
  }
});
