/* FAQ: поиск по вопросам и ответам, фильтр по разделам */
(()=>{
  const hub=document.getElementById('faqHub');if(!hub)return;
  const search=hub.querySelector('#faqSearch'),chips=hub.querySelector('#faqChips');
  const norm=s=>s.toLowerCase().replace(/ё/g,'е').trim();
  let section='';
  const apply=()=>{
    const q=norm(search.value);let found=0;
    for(const card of hub.querySelectorAll('article')){
      let shown=0;
      for(const item of card.querySelectorAll('details')){
        const hit=(!section||card.dataset.c===section)&&(!q||norm(item.textContent).includes(q));
        item.hidden=!hit;item.open=!!q&&hit;shown+=hit;
      }
      card.hidden=!shown;found+=shown;
    }
    hub.querySelector('#faqEmpty').hidden=!!found;
  };
  search.addEventListener('input',apply);
  chips.addEventListener('click',e=>{
    const b=e.target.closest('button');if(!b)return;
    section=b.dataset.c;
    for(const x of chips.children)x.setAttribute('aria-pressed',String(x===b));
    apply();
  });
})();
