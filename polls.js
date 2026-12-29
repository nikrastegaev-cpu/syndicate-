/* Опросы: пост в ленте новостей + плашка в общем чате. Данные только через RPC poll_api,
   обычные сообщения, их закрепление и VS не затрагиваются. */
(()=>{
'use strict';
let db=null,code=null,polls=[],boss=false,busy=false,last=0,open=false,drawn='';
const $=s=>document.querySelector(s);
const el=(tag,cls,text)=>{const e=document.createElement(tag);if(cls)e.className=cls;if(text!=null)e.textContent=text;return e};
const button=(cls,text,fn)=>{const b=el('button',cls,text);b.type='button';b.onclick=e=>{e.stopPropagation();fn(b)};return b};
const note=text=>{const n=el('div','poll-toast',text);n.setAttribute('role','status');document.body.append(n);setTimeout(()=>n.remove(),3500)};

async function call(action,data={}){
  const c=code,r=await db.rpc('poll_api',{p_code:c,p_action:action,p_data:data});
  if(r.error)throw r.error;
  if(c!==code)return;
  polls=r.data.polls||[];boss=!!r.data.boss;paint(true);
}
const act=(action,data,control)=>{if(control)control.disabled=true;
  return call(action,data).then(()=>true,()=>{if(control)control.disabled=false;note('Не получилось. Проверьте связь и повторите.');return false})};

function card(p){
  const box=el('div','poll-box'),total=p.counts.reduce((a,b)=>a+b,0),voted=p.my!=null;
  p.options.forEach((text,i)=>{
    const share=total?Math.round(p.counts[i]*100/total):0;
    const b=button('poll-option'+(p.my===i?' mine':''),null,x=>act('vote',{id:p.id,opt:i},x));
    b.setAttribute('aria-pressed',p.my===i?'true':'false');
    const fill=el('i','poll-fill');fill.style.width=(voted?share:0)+'%';
    b.append(fill,el('span','poll-text',(p.my===i?'✓ ':'')+text),el('span','poll-share',voted?share+'% · '+p.counts[i]:''));
    box.append(b);
  });
  const foot=el('div','poll-foot');foot.append(el('small',null,'Голосов: '+total));
  if(boss)foot.append(button('poll-pin',p.pinned?'Открепить из чата':'📌 Закрепить в чате',x=>act('pin',{id:p.id,pin:!p.pinned},x)));
  box.append(foot);return box;
}

function composer(){
  const list=$('#newsList');if(!list)return;
  let wrap=$('#pollComposer');
  if(!wrap){
    wrap=el('div');wrap.id='pollComposer';
    const toggle=button('poll-new','📊 Создать опрос',()=>{form.hidden=!form.hidden});
    const form=el('form','poll-form');form.hidden=true;
    const q=el('input');q.placeholder='Вопрос';q.maxLength=100;q.required=true;
    const rows=el('div','poll-rows');
    const add=()=>{if(rows.children.length>=8)return;const i=el('input');i.placeholder='Вариант '+(rows.children.length+1);i.maxLength=80;i.required=rows.children.length<2;rows.append(i);more.hidden=rows.children.length>=8};
    const more=button('poll-more','+ Вариант',()=>add());
    const label=el('label','poll-check'),pin=el('input');pin.type='checkbox';label.append(pin,document.createTextNode(' Закрепить в общем чате'));
    const send=el('button','main','Опубликовать опрос');send.type='submit';
    form.append(q,rows,more,label,send);add();add();
    form.onsubmit=async e=>{e.preventDefault();
      const options=[...rows.children].map(i=>i.value.trim()).filter(Boolean);
      if(!q.value.trim()||options.length<2){note('Нужны вопрос и хотя бы два варианта.');return}
      if(await act('create',{q:q.value.trim(),options,pin:pin.checked},send)){
        send.disabled=false;form.reset();rows.replaceChildren();add();add();form.hidden=true;
        if(typeof api==="function")api().catch(()=>{});
      }};
    wrap.append(toggle,form);list.before(wrap);
    new MutationObserver(()=>{wrap.hidden=!boss||list.hidden}).observe(list,{attributes:true,attributeFilter:['hidden']});
  }
  wrap.hidden=!boss||list.hidden;
}

function bar(){
  const log=$('#log');if(!log)return;
  let box=$('#pollPin');
  if(!box){box=el('div');box.id='pollPin';($('#pinnedNotice')||log).before(box)}
  const p=polls.find(x=>x.pinned);box.hidden=!p;box.replaceChildren();if(!p)return;
  const head=button('poll-head',null,()=>{open=!open;bar()});head.setAttribute('aria-expanded',open?'true':'false');
  head.append(el('b',null,'📊 '+p.q),el('small',null,p.my==null?'Голосовать':'Результат'),el('span','poll-chevron',open?'▴':'▾'));
  box.append(head);if(open)box.append(card(p));
}

/* перерисовываем, только если что-то изменилось, чтобы плашка не мигала */
function paint(force){
  const state=JSON.stringify([boss,polls]),changed=state!==drawn;drawn=state;
  composer();
  if(changed||force||!$('#pollPin'))bar();
  document.querySelectorAll('[data-poll]').forEach(slot=>{
    if(!changed&&!force&&slot.firstChild)return;
    const p=polls.find(x=>String(x.id)===slot.dataset.poll);slot.replaceChildren();if(p)slot.append(card(p));
  });
}

window.Polls={
  slot(id){const s=el('div');s.dataset.poll=id;const p=polls.find(x=>x.id===id);if(p)s.append(card(p));return s},
  sync(client,key){
    if(key!==code){polls=[];boss=false;drawn='';last=0;busy=false}
    db=client;code=key;
    if(busy||Date.now()-last<4000)return;
    busy=true;last=Date.now();
    call('load').catch(()=>{}).finally(()=>{busy=false});
  }
};
})();
