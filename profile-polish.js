/* Profile controls share the same stroke icons as the chat and shop. */
(()=>{
 const I=window.SyndicateIcon;
 if(!I)return;
 for(const [id,name] of [['myAch','Medal'],['openFrames','Trophy'],['settingsOpen','Settings']]){
  const button=document.getElementById(id);if(!button)continue;
  const box=document.createElement('span');box.className='profile-line-icon';box.setAttribute('aria-hidden','true');box.append(I(name));
  for(const node of [...button.childNodes])if(node.nodeType===3)node.remove();
  button.prepend(box);
 }
 const label=document.querySelector('#pfPhoto .file');
 if(label){for(const node of [...label.childNodes])if(node.nodeType===3)node.remove();label.prepend(I('Camera',20))}
})();
