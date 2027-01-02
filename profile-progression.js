(() => {
'use strict';
const alliance = document.getElementById('home');
const profile = document.getElementById('profile');
const home = document.getElementById('profileHome');
const panel = document.getElementById('pmProgression');
const ctx = window.stickerCtx;
if (!profile || !home || !panel || !ctx?.code) return;

let pending = false;
let last = 0;
let dirty = true;
let summary;

function element(tag, className, text) {
 const node = document.createElement(tag);
 if (className) node.className = className;
 if (text !== undefined) node.textContent = text;
 return node;
}

function button(label, handler, className) {
 const node = element('button', className, label);
 node.type = 'button';
 node.onclick = handler;
 return node;
}

function paint() {
 if (!summary) return;
 const {level, xp, level_xp, level_size, missions, expeditions} = summary;
 const heading = element('div', 'pm-level-heading');
 const title = element('div');
 title.append(element('small', '', 'Полевой уровень'), element('h2', '', 'Уровень ' + level));
 heading.append(title, element('strong', '', xp + ' XP всего'));

 const gauge = element('progress', 'pm-level-gauge');
 gauge.max = level_size;
 gauge.value = level_xp;
 gauge.setAttribute('aria-label', 'Опыт до следующего уровня');
 const next = element('p', 'pm-level-next', 'До уровня ' + (level + 1) + ' · ' + (level_size - level_xp) + ' XP');

 const tasks = element('dl', 'pm-level-tasks');
 for (const [name, count, rate] of [['Выходы с отрядом', missions, 10], ['Завершённые экспедиции', expeditions, 25]]) {
  const row = element('div');
  row.append(element('dt', '', name), element('dd', '', count + ' · +' + rate + ' XP за выход'));
  tasks.append(row);
 }
 const open = button('К экспедиции дня', () => {
  document.querySelector('nav [data-t="home"]')?.click();
  window.SyndicateRewards?.open('events');
 }, 'pm-level-action');
 const children = [heading, gauge, next, tasks, open];

 const trophies = window.syndicateProfileTrophies ?? [];
 if (trophies.length) {
  const shelf = element('div', 'pm-trophy-shelf');
  shelf.append(element('h3', '', 'Открытые рамки'));
  const list = element('ul', 'pm-trophy-list');
  for (const {id, name, icon} of trophies) {
   const item = element('li');
   const art = element('span', 'pm-trophy-art ava f-' + id, icon);
   art.setAttribute('aria-hidden', 'true');
   item.append(art, element('span', '', name));
   list.append(item);
  }
  shelf.append(list, button('Вся коллекция', () => document.getElementById('openFrames')?.click(), 'pm-trophy-link'));
  children.push(shelf);
 }

 panel.replaceChildren(...children);
 panel.hidden = false;
}

async function refresh() {
 const visible = (alliance && !alliance.hidden) || (!profile.hidden && !home.hidden);
 if (!visible || pending || (!dirty && Date.now() - last < 30000)) return;
 dirty = false;
 pending = true;
 last = Date.now();
 const controller = new AbortController();
 const timeout = setTimeout(() => controller.abort(), 10000);
 try {
  const {data, error} = await ctx.db.rpc('player_progress', {p_code:ctx.code}).abortSignal(controller.signal);
  if (error || !data || !['level','xp','level_xp','level_size','missions','expeditions'].every(key => Number.isSafeInteger(data[key]) && data[key] >= 0) || data.level_size < 1) return;
  summary = data;
  window.dispatchEvent(new CustomEvent('syndicate:player-progress',{detail:data}));
  paint();
 } catch {} finally {
  clearTimeout(timeout);
  pending = false;
  if (dirty) refresh();
 }
}

const observer = new MutationObserver(refresh);
for (const node of [alliance, profile, home].filter(Boolean)) observer.observe(node, {attributes:true, attributeFilter:['hidden']});
window.addEventListener('syndicate:profile-trophies', paint);
window.addEventListener('syndicate:field-progress', () => { dirty = true; refresh(); });
refresh();
})();
