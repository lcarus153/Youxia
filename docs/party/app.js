import * as R from './room.js';
import * as S from './store.js';

const zh = document.documentElement.lang.startsWith('zh');
const t = (cn, en) => zh ? cn : en;
const root = document.querySelector('#app');
const here = new URL('./', location.href).href;
const switcher = document.querySelector('#language');
const other = switcher.href;
const errors = {
  invalid:t('链接不完整或不是游匣网页链接，请让对方重新复制。','This link is incomplete or invalid. Ask for a fresh link.'),
  name:t('请填写可见文字，游戏名最多 32 个字，昵称最多 14 个字。','Use visible text, up to 32 characters for games and 14 for nicknames.'),
  games:t('选 1 至 10 款你已安装的游戏。','Choose 1 to 10 installed games.'),
  duplicate:t('已经选过这款了。','Already on the list.'),
  missing:t('请回到创建这局的设备和浏览器打开回复。如果已清除记录或超过 7 天，请重新组局。','Open the reply in the browser that created this invite. If the room expired or was cleared, start a new one.'),
  mismatch:t('这条回复对应另一局或另一份游戏清单，请核对邀请。','This reply belongs to another invite or game list.'),
  paste:t('请粘贴一条完整的网页回复链接。桌面联机码请在游匣 Windows 版中打开。','Paste a single web reply link. Import desktop codes in Youxia for Windows.'),
  full:t('这局人已到齐。可以先移除填错的回复。','The group is full. Remove an incorrect reply first.'),
  expired:t('这次邀请已满 7 天，请让房主重新组局。','This invitation is over 7 days old. Ask for a new one.'),
  storage:t('浏览器无法保存。请清理旧组局或换一个浏览器重试。','Could not save. Remove old rooms or use another browser.'),
  changed:t('另一窗口已修改这条记录，请重新核对。','Another tab changed this entry. Review it again.'),
  long:t('邀请太长，请缩短几个游戏名。','This invitation is too long. Shorten a few game names.')
};
function el(tag, cls, ...children) {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  e.append(...children.filter(v => v != null));
  return e;
}
function button(text, cls, action) {
  const e = el('button', cls, text);
  e.type = 'button';
  e.addEventListener('click', action);
  return e;
}
function anchor(text, cls, href) {
  const a = el('a', cls, text);
  a.href = href;
  return a;
}
function live(cls='alert') {
  const e = el('p', cls);
  e.setAttribute('role','status');
  return e;
}
function field(placeholder, id, max) {
  const i = el('input');
  i.type='text';
  i.id=id;
  i.placeholder=placeholder;
  i.maxLength=max;
  i.autocomplete='off';
  return i;
}
const explain = err => errors[err.message] || errors.invalid;
const active = r => t((1+r.replies.length)+' / '+r.size+' 人已填', (1+r.replies.length)+' of '+r.size+' checked in');
const startText=t('我也组一局','Start my own group');
const homeLink=()=>anchor(t('我的组局','My groups'),'textlink',here);
const joinLink=r=>here+R.invite(r);
const hostLink=r=>'#host='+r.id;
// Only fixed action names cross this boundary. The optional listener never receives a group.
function step(name) {
  document.dispatchEvent(new CustomEvent('youxia:step', {detail:name}));
}
function launch() {
  const link = anchor(startText, 'action secondary', here+'#new');
  link.addEventListener('click', e => {
    if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey || e.defaultPrevented) return;
    e.preventDefault();
    history.pushState(null, '', here+'#new');
    home(true, true);
  });
  return link;
}
const memoryNote = () => S.persistent()
  ? t('组局保存在当前浏览器，7 天后再打开会自动清理。','Saved in this browser. Expired groups are cleared on your next visit after 7 days.')
  : t('浏览器禁止存储。请保留当前页面，粘贴回复链接，刷新或关页会丢失结果。','Storage is blocked. Keep this tab open and paste replies here. Reloading or closing it loses this group.');
function render(kicker, title, subtitle, content, extra) {
  const h = el('h1','',title);
  h.tabIndex = -1;
  const side = el('div','side',el('section','scene', el('p','eyebrow',kicker), h, el('p','sub',subtitle)));
  if (extra) side.append(extra);
  root.replaceChildren(side, el('div','stack',...content));
  document.title = title + t(' · 游匣组局',' · Youxia');
  window.scrollTo(0,0);
  h.focus({preventScroll:true});
}
function route(hash='', replace=false) {
  history[replace ? 'replaceState':'pushState'](null,'',here+hash);
  page();
}
function box(...c) { return el('section','card',...c); }
function help(msg) { return el('p','note',msg); }
function board(...args) { return el('div','bar',...args); }
function goBack(text, href) {return anchor(text || t('回到我的组局','Back to my groups'),'textlink',href || here);}
function share(url, caption, after, kind) {
  let exported = false;
  function success() {
    if (!exported && (kind === 'invite' || kind === 'reply')) step(kind);
    exported = true;
    after?.();
  }
  const status = live('notice');
  const manual = el('textarea','copyfield');
  manual.readOnly = true;
  manual.value = url;
  manual.rows = 3;
  manual.hidden = true;
  manual.setAttribute('aria-label',caption);
  const copy = button(caption,'action primary grow',async () => {
    try {
      if (!navigator.clipboard?.writeText) throw new Error();
      await navigator.clipboard.writeText(url);
      status.textContent = kind === 'invite' ? t('已复制，请私发给队友。','Copied. Send it privately to your friends.')
        : kind === 'result' ? t('已复制，不含昵称。','Copied without nicknames.')
        : t('已复制，请把这条回复私发给房主。','Copied. Send it privately to the host.');
      manual.hidden = true;
      success();
    } catch {
      manual.hidden = false;
      manual.focus();
      manual.select();
      status.textContent = t('请长按或按 Ctrl+C 复制下方内容。','Select and copy the text below.');
    }
  });
  manual.addEventListener('copy', e => {
    if (e.isTrusted && manual.selectionStart === 0 && manual.selectionEnd === manual.value.length) success();
    else after?.();
  });
  copy.dataset.copy=kind;
  const row=el('div','actions',copy);
  if (kind !== 'result' && navigator.share && (!navigator.canShare || navigator.canShare({url}))) {
    row.append(button(t('分享','Share'),'action secondary', async () => {
      try { await navigator.share({url}); status.textContent=t('已打开分享，请确认发给了对方。','Check that the link reached your friend.'); success(); }
      catch (err) { if (err.name !== 'AbortError') status.textContent=t('请改用复制链接。','Use Copy link instead.'); }
    }));
  }
  return el('div','share',row,status,manual);
}
function confirmChange(title, detail, ok, action, isDanger=false) {
  const d=el('dialog','');
  const message=live();
  const cancel=button(t('取消','Cancel'),'action secondary',()=>d.close());
  const apply=button(ok,'action '+(isDanger?'danger':'primary'), async()=>{
    apply.disabled=true;
    try { await action(); d.close(); }
    catch(err){message.textContent=explain(err);apply.disabled=false;}
  });
  d.append(el('h2','',title),detail,message,el('div','actions',cancel,apply));
  d.setAttribute('aria-label',title);
  document.body.append(d);
  d.addEventListener('close',()=>d.remove(),{once:true});
  d.showModal();
  cancel.focus();
}
const popular = [
  'PEAK','R.E.P.O.',t('致命公司','Lethal Company'),t('星露谷物语','Stardew Valley'),
  t('饥荒联机版','Don’t Starve Together'), t('双人成行','It Takes Two'),t('胡闹厨房 2','Overcooked! 2'),t('深岩银河','Deep Rock Galactic'),
  t('人类一败涂地','Human Fall Flat'),t('求生之路 2','Left 4 Dead 2'),t('森林之子','Sons of the Forest'),t('幻兽帕鲁','Palworld')
];
function home(makeNew, fromReply=false) {
  const recent=S.list();
  const picker=box();
  const picks=el('div','chips');
  const custom=field(t('输入其他游戏名','Another game title'),'other-game',64);
  custom.setAttribute('aria-label',custom.placeholder);
  const error=live();
  const number=el('strong','figure','4');
  number.setAttribute('aria-live','polite');
  const sizeDown=button('−','step',()=>changeSize(-1)), sizeUp=button('+','step',()=>changeSize(1));
  sizeDown.setAttribute('aria-label',t('减少一人','One fewer player'));
  sizeUp.setAttribute('aria-label',t('增加一人','One more player'));
  const counter=el('span','badge');
  counter.setAttribute('aria-live','polite');
  let selected=[], size=4;
  const available=popular.slice();
  function changeSize(n) {
    size=Math.max(2,Math.min(R.MAX_PLAYERS,size+n));
    number.textContent=String(size);sizeDown.disabled=size===2;sizeUp.disabled=size===R.MAX_PLAYERS;
  }
  function refresh() {
    counter.textContent=selected.length+' / '+R.MAX_GAMES;
    for(const c of picks.children) c.setAttribute('aria-pressed',String(selected.includes(c.dataset.title)));
  }
  function toggle(name, addOnly=false) {
    error.textContent='';
    if (selected.includes(name)) {
      if (addOnly) throw new Error('duplicate');
      selected=selected.filter(x=>x!==name);
    } else {
      if (selected.length >= R.MAX_GAMES) throw new Error('games');
      selected.push(name);
    }
    refresh();
  }
  function chip(name) {
    const btn=button(name,'chip',()=>{
      try { toggle(name); } catch(e) {error.textContent=explain(e);}
    });
    btn.dataset.title=name;
    picks.append(btn);
  }
  function addTitle() {
    try {
      const name=R.label(custom.value);
      const known=available.find(g=>R.same(g,name));
      toggle(known || name,true);
      if(!known){available.push(name);chip(name);refresh();}
      custom.value='';
      return true;
    } catch (err) {error.textContent=explain(err);return false;}
  }
  for (const name of available) chip(name);
  refresh();
  custom.addEventListener('keydown',e=>{if (!e.isComposing && e.key==='Enter'){e.preventDefault();addTitle();}});
  const add=button(t('添加','Add'),'action muted',addTitle);
  const create=button(t('生成邀请链接','Create invite link'),'action primary wide',()=>{
    try {
      if(custom.value.trim() && !addTitle()) return;
      const room=R.create(selected,size);
      if(joinLink(room).length>R.MAX_LINK) throw new Error('long');
      S.add(room);
      step('created');
      if (fromReply) step('rehost');
      route(hostLink(room));
    }catch(err){error.textContent=explain(err);}
  });
  create.id='create';
  picker.append(
    board(el('h2','',t('选几款你已装的游戏','Choose games you have installed')),counter),
    help(t('点选或添加游戏，队友会看到这份清单。','Pick or add games. Your friends will see this list.')),
    picks,el('div','inputline',custom,add),error,
    el('div','quantity',el('div','',el('h3','',t('一共几个人？','How many players?')),help(t('算上你自己，2 至 16 人','2 to 16 players, including you'))),
      el('div','stepper',sizeDown,number,sizeUp)), create,
    help(t('邀请里只有游戏名、人数、创建时间和随机编号。','The link contains game titles, group size, creation time and a random ID.')));
  const panels=[picker];
  if(recent.length){
    const old=box(board(el('h2','',t('我的组局','My groups')),el('span','badge',String(recent.length))));
    old.id='recent';
    for (const r of recent) {
      const open=anchor('','history',hostLink(r));
      const date=new Date(r.created).toLocaleString(zh?'zh-CN':'en',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'});
      open.append(el('strong','',r.games.join(' · ')),help(date+'   /   '+active(r)));
      old.append(open);
    }
    panels[makeNew?'push':'unshift'](old);
  }
  const info=el('div','aside',el('h3','',t('不用注册，手机也能填','No sign-up, works on mobile')),
    help(t('把邀请发给队友。他们选好游戏后把回复链接发回来，你点开确认，就能看到大家都装了什么。','Send the invite. Friends return a reply link. Open and confirm each reply to see which games everyone has.')),help(memoryNote()));
  render(t('游匣网页组局','Youxia for the web'),t('今晚玩哪款？','What can we play?'),
    t('不用挨个问。发一张清单，看看大家都装了哪些游戏。','One invite for the group. See which games you all have installed.'),panels,info);
}
const states={y:t('已安装','Installed'),n:t('没安装','Not installed'),u:t('不确定','Unsure')};
function guest(r) {
  if(R.expired(r))throw new Error('expired');
  const nick=field(t('填群里的昵称，最多 14 个字','Nickname, up to 14 characters'),'nickname',28);
  const tag=el('label','',t('你的昵称','Your nickname'));tag.htmlFor=nick.id;
  const rows=el('div','choices');
  const answers=r.games.map(()=>'');
  const err=live();
  const tally=el('span','badge');
  function note() {tally.textContent=answers.filter(Boolean).length+' / '+answers.length;}
  note();
  r.games.forEach((game,i)=>{
    const row=el('fieldset','choice',el('legend','',game));
    const options=el('div','segmented');
    for(const [state,caption] of Object.entries(states)){
      const input=el('input');input.type='radio';input.name='game'+i;input.value=state;
      input.addEventListener('change',()=>{answers[i]=state;err.textContent='';note();});
      options.append(el('label','',input,el('span','',caption)));
    }
    row.append(options);rows.append(row);
  });
  const output=el('div','stack');
  const action=button(t('预览我的回复','Review my reply'),'action primary wide',()=>{
    try {
      err.textContent='';
      const name=R.label(nick.value,14);
      if(answers.includes('')) {
        const first=answers.indexOf('');
        rows.querySelectorAll('fieldset')[first].querySelector('input').focus();
        err.textContent=t('请为每款游戏选一个状态，不清楚可以选“不确定”。','Choose one answer per game. Pick Unsure if you don’t know.');
        return;
      }
      const url=here+R.reply(r,name,answers.join(''));
      const review=box(el('h2','',t('核对后私发给房主','Check and send privately')),help(t('昵称为 ','Nickname is ')+name),
          ...r.games.map((g,i)=>board(el('span','',g),el('strong','state '+answers[i],states[answers[i]]))),
          help(t('链接能还原昵称和选择。发给房主后，对方还要打开确认。','The link reveals your nickname and choices. Your host must open and confirm it.')));
      const next=box(el('h2','',t('下次换你组局？','Your turn next time?')),
        help(t('可以自己选一份新清单。不会带上刚才的昵称和选择。','Start fresh without carrying over this nickname or any answers.')),launch());
      next.hidden=true;
      const show=()=>{if (output.contains(next))next.hidden=false;};
      review.append(share(url,t('复制回复链接','Copy reply link'),show,'reply'));
      output.replaceChildren(review,next);
      review.tabIndex=-1;
      review.focus({preventScroll:true});
      review.scrollIntoView({block:'start'});
    } catch(e){err.textContent=explain(e);nick.focus();}
  });
  action.id='preview';
  const form=box(board(el('h2','',t('你装了哪些？','What have you installed?')),tally),tag,nick,rows,err,action);
  form.addEventListener('input',()=>output.replaceChildren());
  const info=el('div','aside',el('h3','',t('只填这张表','Just this list')),
    help(t('无需安装或登录 Steam。网页不读你的硬盘，不会替你发消息。','No Steam sign-in or download. The page never scans your drive or sends your reply.')));
  if(S.get(r.id))info.append(goBack(t('我是房主，查看汇总','I’m the host. See results'),hostLink(r)));
  render(t('好友邀请 · '+r.size+' 人', 'Invite for '+r.size+' players'),t('今晚一起玩？','Game night?'),
    t('勾选安装情况，再把回复链接发给房主。','Mark your games, then send a reply link to the host.'),[form,output],info);
}
function summary(r) {
  return [t('今晚的游戏清单','Tonight’s game list')+' · '+active(r),
    ...R.tally(r).map(x=>x.title+'  '+x.count+'/'+r.size+' '+t('已装','installed')+
      (x.shared?t('，全员已装',' · Everyone has it'):''))].join('\n');
}
function report(r) {
  const ranked=R.tally(r);
  const waiting=r.size-r.replies.length-1;
  const ready=ranked.filter(x=>x.shared);
  const result=box(board(el('h2','',t('安装情况','Who has what')),el('span','badge',active(r))));
  result.append(help(waiting?t('还差 '+waiting+' 人回复，当前按已安装人数排序。','Waiting for '+waiting+' more. Most installed games first.')
    :ready.length?t('有 '+ready.length+' 款全员已装。联机人数、版本和模组还需单独核对。','Everyone has '+ready.length+' game(s). Check player limits, versions and mods separately.')
    :t('目前没有确认全员已装的游戏。可以先问问还不确定的队友。','No confirmed match yet. Check with anyone who chose Unsure.')));
  for(const row of ranked){
    const line=el('div','result'+(row.shared?' shared':''));
    const title=el('strong','',row.title);
    const count=el('span','score',row.shared?t('全员已装','All installed'):row.count+' / '+r.size+t(' 已装',' installed'));
    const progress=el('progress','');progress.max=r.size;progress.value=row.count;progress.setAttribute('aria-label',row.title);
    line.append(board(title,count),progress);
    if(row.no.length)line.append(help(t('没装 · ','Not installed · ')+row.no.join('、')));
    if(row.unknown.length)line.append(help(t('待确认 · ','Unsure · ')+row.unknown.join('、')));
    result.append(line);
  }
  if(r.replies.length)result.append(share(summary(r),t('复制汇总，不含昵称','Copy summary without names'),null,'result'));
  return result;
}
function importCard(r,value) {
  const i=R.checkReply(r,value);
  const prior=r.replies[i];
  const same=prior?.states===value.states;
  const card=box(el('h2','',same?t('这份回复已收录','Already saved'):t('确认队友的回复','Review this reply')),
    el('strong','name',value.nick),
    ...r.games.map((game,n)=>board(el('span','',game),el('strong','state '+value.states[n],states[value.states[n]]))));
  const err=live();
  if(!same){
    const update=prior?t('替换同名回复','Replace same nickname'):t('确认加入汇总','Add reply');
    if(prior) card.append(help(t('已经有同名队友。确认是同一个人的新回复再替换，否则请队友换个昵称。','This nickname is taken. Replace only if this is an update from the same person.')));
    const doSave=async()=>{
      let firstFull = false;
      await S.update(r.id,fresh=>{
        const other=fresh.replies.find(p=>R.same(p.nick,value.nick));
        if(other?.nonce!==prior?.nonce)throw new Error('changed');
        const updated = R.accept(fresh,value);
        firstFull = !fresh.fullOnce && updated.fullOnce === true;
        return updated;
      });
      if (!prior) step('accepted');
      if (firstFull) step('full');
      route(hostLink(r),true);
      document.querySelector('#feedback').textContent=t('已保存 ','Saved ')+value.nick+t(' 的回复。','’s reply.');
    };
    const submit=button(update,'action primary wide',async()=>{
      if(prior){confirmChange(update,help(t('将覆盖 ','Replace the existing entry for ')+prior.nick+t(' 之前的选择。','?')),update,doSave);return;}
      submit.disabled=true;
      try{await doSave();}catch(e){err.textContent=explain(e);submit.disabled=false;}
    });
    submit.id='accept';card.append(err,submit);
  }
  card.append(button(same?t('查看汇总','View results'):t('暂不加入','Skip for now'),'textlink',()=>route(hostLink(r),true)));
  return card;
}
function host(r,value) {
  if (!r) throw new Error('missing');
  const waiting=r.size-1-r.replies.length;
  const sharePanel=box(el('h2','',t('邀请队友','Invite friends')),
    help(t('私发邀请，等队友把回复链接发回来。用创建这局的浏览器打开回复。','Send this link privately. Open replies in the browser you’re using now.')),
    share(joinLink(r),t('复制邀请链接','Copy invite link'),null,'invite'));
  const feedback=live('notice');feedback.id='feedback';
  const tools=box(el('h2','',t('收队友的回复','Add a friend’s reply')),feedback,
    help(t('也可以把队友发来的链接粘贴到这里，一次一条。','Or paste one reply link here at a time.')));
  const input=field(t('粘贴回复链接','Paste reply link'),'incoming',4096);
  input.setAttribute('aria-label',input.placeholder);
  const err=live();
  function preview() {
    try {
      const v=R.parseReply(input.value);
      R.checkReply(r,v);
      host(r,v);
    } catch(e) {err.textContent=explain(e);}
  }
  input.addEventListener('keydown',e=>{if(!e.isComposing && e.key==='Enter')preview();});
  tools.append(el('div','inputline',input,button(t('核对','Review'),'action muted',preview)),err);
  const team=box(board(el('h2','',t('队友','Players')),el('span','badge',active(r))),board(el('strong','',t('我 · 房主','Me · Host')),help(t('已装全部候选游戏','Has all listed games'))));
  for(const a of r.replies){
    const remove=button(t('移除','Remove'),'textlink dangerText',()=>confirmChange(t('移除这条回复？','Remove this reply?'),help(a.nick),t('移除','Remove'),async()=>{
      await S.update(r.id,fresh=>{
        if(!fresh.replies.some(f=>f.nonce===a.nonce))throw new Error('changed');
        return {...fresh, replies:fresh.replies.filter(p=>p.nonce!==a.nonce)};
      });route(hostLink(r),true);
    },true));
    remove.setAttribute('aria-label',t('移除 ','Remove ')+a.nick);
    team.append(board(el('strong','name',a.nick),remove));
  }
  const day=new Date(r.created).toLocaleString(zh?'zh-CN':'en');
  const end=button(t('删除本机记录','Delete on this device'),'textlink dangerText',()=>{
    confirmChange(t('删除这局？','Delete this group?'),help(t('会删除本机邀请和所有回复，收不到后续回复。已私发的链接仍可查看原内容。','Your local group and replies will be lost. Previously sent links still contain the shared data.')),t('删除','Delete'),async()=>{
      await S.update(r.id,fresh=>{
        if(JSON.stringify(fresh)!==JSON.stringify(r))throw new Error('changed');
        return null;
      }); route('',true);
    },true);
  });
  team.append(help(day+' · '+memoryNote()),board(homeLink(),end));
  const results=report(r);
  const panels=value?[importCard(r,value),results,tools,team]:waiting?[tools,results,team]:[results,team,tools];
  const complete=box(el('h2','',t('下一局','Another round')),
    help(t('现在可以把不含昵称的汇总发给大家。下次再约，可以重新挑选游戏。','Copy the summary without names for the group, or choose fresh games for next time.')),
    anchor(t('再组一局','New group'),'action secondary',here+'#new'));
  render(t('房主 · '+r.size+' 人','Host · '+r.size+' players'),
    waiting?t('等 '+waiting+' 人回复','Waiting for '+waiting):t('人齐了','All checked in'),
    r.games.slice(0,3).join(' · ')+(r.games.length>3?t(' 等 '+r.games.length+' 款',' + '+(r.games.length-3)+' more'):''),
    panels,waiting && !value?sharePanel:value?null:complete);
  if(!waiting && !value)results.insertBefore(feedback,results.children[1]);
  if(!S.persistent())feedback.textContent=memoryNote();
}
function page(){
  const hash=location.hash;
  switcher.href=other+hash;
  try{
    if(!hash||hash==='#new'){home(hash==='#new');return;}
    const result=R.parse(hash);
    if(result.kind==='join')guest(result.room);
    if(result.kind==='host')host(S.get(result.id));
    if(result.kind==='reply')host(S.get(result.value.id),result.value);
  }catch(e){
    const panel=box(el('h2','',t('这次没能打开','Cannot open this link')),el('p','',explain(e)),homeLink());
    if(hash.startsWith('#reply=') && ['missing','full'].includes(e.message)){
      const copy=share(here+hash,t('复制这条回复链接','Copy this reply'),null,'reply');
      panel.append(copy);
    }
    render(t('游匣网页组局','Youxia for the web'),t('核对一下链接','Check the link'),t('请保留原消息。','Keep the original message.'),[panel]);
  }
}
window.addEventListener('hashchange',page);
window.addEventListener('pageshow',e=>{if(e.persisted && location.hash.startsWith('#host='))page();});
window.addEventListener('storage',e=>{
  if(location.hash.startsWith('#host=') && (e.key===null||e.key===R.keyOf(location.hash.slice(6)))) {
    if(!document.querySelector('dialog[open], #accept')&&!document.querySelector('#incoming')?.value)page();
    else if(document.querySelector('#feedback')) document.querySelector('#feedback').textContent=t('另一窗口更新了汇总，操作前请核对。','Updated in another tab. Review your results.');
  }
});
page();
