/* Only the current member's observed achievement thresholds; presentation, not new rewards. */
(()=>{
'use strict';
const memory=new Map();
const words=()=>{
 const lang=(()=>{try{return localStorage.getItem('lang')||document.documentElement.lang}catch(_){return 'ru'}})();
 return ({ru:['Новое достижение','Закрыть достижение'],uk:['Нове досягнення','Закрити досягнення'],en:['New achievement','Close achievement'],de:['Neue Errungenschaft','Errungenschaft schließen'],bg:['Ново постижение','Затвори постижението'],ar:['إنجاز جديد','إغلاق الإنجاز']})[lang]||['New achievement','Close achievement'];
};
const el=(tag,cls,txt)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(txt)n.textContent=txt;return n};
function sync(box,user,catalog,stats){
 if(!box?.isConnected||!user||!stats)return;
 const key='syndicate:achievement-moments:'+user;
 let previous=memory.get(key);
 if(!previous)try{previous=JSON.parse(localStorage.getItem(key))}catch(_){}
 const baseline=previous&&typeof previous==='object'&&!Array.isArray(previous),next={},earned=[];
 for(const [id,icon,title,what,steps] of catalog){
  if(!Object.prototype.hasOwnProperty.call(stats,id)){if(baseline&&Number.isInteger(previous[id]))next[id]=previous[id];continue}
  const value=Number(stats[id]);if(!Number.isFinite(value)||value<0)continue;
  const tier=steps.filter(n=>value>=n).length,old=baseline&&Number.isInteger(previous[id])?previous[id]:tier;
  next[id]=Math.max(old,tier);
  if(baseline&&tier>old)earned.push({icon,title,what,tier,threshold:steps[tier-1]});
 }
 if(!Object.keys(next).length)return;
 memory.set(key,next);try{localStorage.setItem(key,JSON.stringify(next))}catch(_){}
 if(!earned.length)return;
 const banner=el('section','ach-moment');banner.setAttribute('role','status');
 const first=earned[0];banner.dataset.tier=String(Math.max(...earned.map(x=>x.tier)));
 const medal=el('div','ach-moment-medal',first.icon);medal.setAttribute('aria-hidden','true');
 const labels=words(),copy=el('div','ach-moment-copy'),title=el('strong','',labels[0]),detail=el('span','',earned.map(x=>x.title+' · '+x.tier+'/3').join(' • '));
 // Local visual recognition only; no new public event is created.
 copy.append(title,detail);
 const close=el('button','ach-moment-close','×');close.type='button';close.setAttribute('aria-label',labels[1]);close.onclick=()=>banner.remove();
 banner.append(medal,copy,close);
 const share=el('button','ach-moment-share','Поделиться в личку');share.type='button';
 share.onclick=()=>window.openForwardSheet?.('Карточка достижений Syndicate · '+earned.map(x=>x.title+' '+x.tier+'/3').join(' • '));
 banner.append(share);box.append(banner);
}
window.AchievementMoment={sync};
})();
