'use strict';
document.documentElement.classList.add('js');
const $=s=>document.querySelector(s);
const all=s=>Array.from(document.querySelectorAll(s));
const zh=document.documentElement.lang.startsWith('zh');
const t=(en,cn)=>zh?cn:en;
const dir=document.body.dataset.base+'assets/';
const menu=$('.menu'), nav=$('#nav');
function showMenu(on){
 menu.setAttribute('aria-expanded',String(on));
 nav.classList.toggle('open',on);
}
menu.addEventListener('click',()=>showMenu(!nav.classList.contains('open')));
document.addEventListener('click',ev=>{if(!menu.contains(ev.target))showMenu(false)});
document.addEventListener('focusin',ev=>{if(!ev.target.closest('header'))showMenu(false)});
document.addEventListener('keydown',ev=>{
 if(ev.key==='Escape'&&nav.classList.contains('open')){showMenu(false);menu.focus()}
});
matchMedia('(max-width:710px)').addEventListener('change',()=>showMenu(false));
const langLink=$('.language'),switchTo=langLink.getAttribute('href');
function syncLink(){langLink.setAttribute('href',switchTo+(['#how','#try','#faq','#download'].includes(location.hash)?location.hash:''))}
syncLink();addEventListener('hashchange',syncLink);
const steps=all('[data-shot]'), shot=$('#shot'), mode=$('#mode');
const reduced=matchMedia('(prefers-reduced-motion:reduce)');
let active=0,dark=false;
function highlight(btn,isActive){btn.setAttribute('aria-pressed',String(isActive))}
function showShot(i,night=false){
 active=i;dark=i===0&&night;
 steps.forEach((btn,n)=>highlight(btn,n===i));
 mode.hidden=i!==0;
 mode.querySelector('span').textContent=dark?t('Light preview','浅色预览'):t('Dark preview','深色预览');
 highlight(mode,dark);
 shot.alt=steps[i].dataset.alt+(dark?t(' in dark mode','，深色外观'):'');
 shot.src=dir+(dark?'dark':steps[i].dataset.shot)+'.png';
}
function activateSet(btns,action){
 btns.forEach((b,i)=>{
  b.addEventListener('click',()=>action(i));
  b.addEventListener('keydown',ev=>{
   const n=btns.length;
   const target={ArrowRight:(i+1)%n,ArrowDown:(i+1)%n,ArrowLeft:(i+n-1)%n,ArrowUp:(i+n-1)%n,Home:0,End:n-1}[ev.key];
   if(!Number.isInteger(target))return;
   ev.preventDefault();action(target);btns[target].focus({preventScroll:true});
   const rect=btns[target].getBoundingClientRect();
   if(rect.top<$('header').offsetHeight||rect.bottom>innerHeight)btns[target].scrollIntoView({block:'center',behavior:'instant'});
  });
 });
}
activateSet(steps,i=>{
 const y=steps[i].getBoundingClientRect().top;
 showShot(i,i===0&&dark);
 if(matchMedia('(max-width:860px)').matches){
  const delta=steps[i].getBoundingClientRect().top-y;
  if(Math.abs(delta)>2&&scrollY>0)window.scrollBy({top:delta,behavior:'instant'});
 }
});
mode.addEventListener('click',()=>showShot(0,!dark));
shot.addEventListener('load',()=>{if(!reduced.matches&&shot.animate)shot.animate([{opacity:.75},{opacity:1}],{duration:175,easing:'ease-out'})});
const team=all('[data-player]'),replies=all('.reply');
activateSet(team,i=>{
 team.forEach((btn,n)=>{highlight(btn,i===n);replies[n].hidden=i!==n});
});
const dialog=$('#viewer'),full=$('#full'),movie=$('#movie'),video=$('video'),title=$('#viewer-title');
$('#show-large').addEventListener('click',()=>{
 title.textContent=steps[active].querySelector('span').textContent;
 full.alt=shot.alt;full.src=shot.src;full.hidden=false;movie.hidden=true;
 dialog.showModal();
});
$('#watch').addEventListener('click',e=>{
 if(typeof dialog.showModal!=='function'||!video.canPlayType('video/mp4')||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey)return;
 e.preventDefault();
 title.textContent=t('Youxia in 23 seconds','23 秒看懂游匣');
 full.hidden=true;movie.hidden=false;
 dialog.showModal();
 if(video.textTracks.length)video.textTracks[0].mode='showing';
 video.play().catch(()=>{});
});
$('#close').addEventListener('click',()=>dialog.close());
dialog.addEventListener('click',e=>{
 const r=dialog.getBoundingClientRect();
 if(e.target===dialog&&(e.clientX<r.left||e.clientY<r.top||e.clientX>r.right||e.clientY>r.bottom))dialog.close()
});
dialog.addEventListener('close',()=>{if(!movie.hidden){video.pause();if(video.readyState)video.currentTime=0}full.removeAttribute('src')});
const copy=$('#copy'),code=$('.hash code');
let reset;
copy.addEventListener('click',async()=>{
 const value=code.textContent;
 let ok=false;
 try{await navigator.clipboard.writeText(value);ok=true}catch{
  const sel=getSelection();sel.removeAllRanges();const r=document.createRange();r.selectNodeContents(code);sel.addRange(r);
  try{ok=document.execCommand('copy')}catch{}
  if(ok)sel.removeAllRanges();
 }
 const label=copy.querySelector('span');
 label.textContent=ok?t('Copied','已复制'):t('Select and copy','请手动复制');
 clearTimeout(reset);reset=setTimeout(()=>{label.textContent=t('Copy','复制')},2600);
});
