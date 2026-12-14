'use strict';
const $ = (s) => document.querySelector(s);
const main = $('#main'),
  modal = $('#modal'),
  search = $('#search');
const glyph = {
  home: '<path d="m3 10 7.4-6.3a2.5 2.5 0 0 1 3.2 0L21 10v8a2 2 0 0 1-2 2h-4.2v-6.5H9.2V20H5a2 2 0 0 1-2-2Z"/>',
  library: '<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
  puzzle: '<path d="M4 5a1 1 0 0 0-1 1v4a2.8 2.8 0 1 1 0 5v4a2 2 0 0 0 2 2h4a2.8 2.8 0 1 1 5 0h4a1 1 0 0 0 1-1v-5a2.8 2.8 0 1 0 0-5V5h-5a2.8 2.8 0 1 0-5 0Z"/>',
  sidebar: '<rect x="2.5" y="4" width="19" height="16" rx="3"/><path d="M9 4v16M5.6 8h.3m-.3 3h.3"/>',
  contrast: '<circle cx="12" cy="12" r="9"/><path d="M12 3v18a9 9 0 0 0 0-18Z" fill="currentColor" stroke="none"/>',
  swap: '<path d="m8 9 4-4 4 4m-8 6 4 4 4-4"/>',
  shine: '<path d="M10 3c1.3 7 2.2 8 8 9-5.8 1-6.7 2-8 9-1.3-7-2.2-8-8-9 5.8-1 6.7-2 8-9Z" fill="currentColor" stroke="none"/><path d="M18 2v6m-3-3h6M5 3v3M3.5 4.5h3"/>',
  adjust: '<path d="M3 7h3m5 0h10M3 17h10m5 0h3"/><circle cx="8.5" cy="7" r="2.5"/><circle cx="15.5" cy="17" r="2.5"/>',
  list: '<path d="M9 5h12M9 12h12M9 19h12"/><path d="M3 5h.5m-.5 7h.5m-.5 7h.5" stroke-width="3"/>',
  forward: '<path d="m10 5 7 7-7 7" stroke-width="2.5"/>',
  tick: '<path d="m5 12 5 5L20 6" stroke-width="2.5"/>',
  inbox: '<path d="M3 14 5.5 6A2 2 0 0 1 7 5h10a2 2 0 0 1 1.5 1L21 14v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/><path d="M3 14h5l1 2h6l1-2h5"/>',
  search: '<circle cx="10.5" cy="10.5" r="7.5"/><path d="m16 16 5 5"/>',
  refresh: '<path d="M21 4v6h-6M3 20v-6h6M20.4 10a8.6 8.6 0 0 0-15.9-2m-.9 6a8.6 8.6 0 0 0 15.9 2"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-9.2v.5"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 6v6l4 2"/>',
  arrow: '<path d="M5 12h14m-6-6 6 6-6 6"/>',
  left: '<path d="m15 5-7 7 7 7"/>',
  right: '<path d="m9 5 7 7-7 7"/>',
  game: '<path d="M8 6h8q4 0 5 5l1 6q0 4-4 1l-3-3H9l-3 3q-4 3-4-1l1-6q1-5 5-5ZM6 11h4m-2-2v4m7-1h.4m1.6-2h.4"/>',
  dice: '<rect x="3" y="3" width="18" height="18" rx="4"/><path d="M8 8h.1m3.9 4h.1m3.9 4h.1" stroke-width="3"/>',
  star: '<path d="m12 2 3 6.1 6.7 1-4.9 4.8 1.2 6.8-6-3.2-6.1 3.2 1.2-6.8-4.9-4.8 6.8-1Z"/>',
  play: '<path d="M6 4.4a1.1 1.1 0 0 1 1.7-.9l12 7.6a1.1 1.1 0 0 1 0 1.8l-12 7.6a1.1 1.1 0 0 1-1.7-.9Z" fill="currentColor"/>',
  shuffle: '<path d="M3 6h2c7 0 7 12 14 12h2m-3-3 3 3-3 3M3 18h2q3 0 5-3m4-6q2-3 5-3h2m-3-3 3 3-3 3"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  minus: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
  people:
    '<circle cx="9" cy="8" r="3.5"/><path d="M2 20v-1a7 6 0 0 1 14 0v1M16 4.5a3.5 3.5 0 0 1 0 7M18 14q4 1 4 6"/>',
  stack: '<path d="m12 3 10 5-10 5L2 8Zm-10 9 10 5 10-5M2 16l10 5 10-5"/>',
  local: '<rect x="2.5" y="4" width="19" height="14" rx="2.5"/><path d="M12 4v14m-5 3h10"/>',
  calendar:
    '<rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-13 5h2m4 0h2"/>',
  chart: '<path d="M4 20V11m8 9V4m8 16v-6" stroke-width="3.2"/>',
  disk: '<rect x="3" y="12" width="18" height="8" rx="2"/><path d="m3 14 3-10h12l3 10m-5 2h.2m1.8 0h.2"/>',
};
function icon(name, fill = false) {
  return (
    '<svg viewBox="0 0 24 24" fill="' +
    (fill ? 'currentColor' : 'none') +
    '" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    glyph[name] +
    '</svg>'
  );
}
document.querySelectorAll('[data-symbol]').forEach((el) => (el.innerHTML = icon(el.dataset.symbol)));
const modes = {
  solo: '单人',
  multi: '多人',
  online: '在线联机',
  coop: '合作',
  versus: '对战',
  local: '本地同屏',
  remote: '远程同乐',
  workshop: '创意工坊',
};
const parties = {
  all: '不限人数',
  1: '单人',
  multi: '多人组队',
  online: '在线联机',
  local: '本地同屏',
  2: '2 人',
  3: '3 人',
  4: '4 人',
  5: '5 人',
  6: '6 人',
  7: '7 人',
  8: '8 人',
  9: '9 人',
  10: '10 人',
  11: '11 人',
  12: '12 人',
};
const styles = {
  all: '都可以',
  coop: '一起合作',
  versus: '对战竞技',
  casual: '休闲放松',
  fresh: '少玩过的',
  stars: '想玩清单',
};
const sortNames = {
  last: '最近玩过',
  hours: '累计时长',
  recent: '近两周时长',
  size: '安装大小',
  name: '名称顺序',
};
let data,
  games = [],
  prefs = {},
  page = 'home',
  mode = 'all',
  sort = 'last',
  genre = 'all';
let party = 'multi',
  style = 'coop',
  pick = null,
  seen = new Set(),
  seq = 0,
  toastId;
const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const has = (g, k) => g.modes.includes(k);
const byId = (id) => games.find((g) => g.id === id);
const starred = (g) => (prefs.stars || []).includes(g.id);
const ignored = (g) => (prefs.ignore || []).includes(g.id);
const unit = (n) => Number(n).toLocaleString('zh-CN', { maximumFractionDigits: 1 });
const hm = (m) => (!m ? '暂无时长' : m < 60 ? m + ' 分钟' : unit(m / 60) + ' 小时');
const storage = (n) =>
  n >= 2 ** 40
    ? unit(n / 2 ** 40) + ' TiB'
    : n >= 2 ** 30
      ? unit(n / 2 ** 30) + ' GiB'
      : unit(n / 2 ** 20) + ' MiB';
const recent = () => games.filter((g) => g.last);
const total = (key) => games.reduce((a, g) => a + g[key], 0);
const today = (t) => {
  const d = new Date(t * 1000);
  return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000;
};
const since = (g) => (g.last ? today(data.scanned) - today(g.last) : Infinity);
function date(g, full = false) {
  if (!g.last) return '无启动记录';
  let d = new Date(g.last * 1000),
    days = since(g);
  if (!full && days >= 0 && days < 7) return days === 0 ? '今天' : days === 1 ? '昨天' : days + ' 天前';
  let year =
    full || d.getFullYear() !== new Date(data.scanned * 1000).getFullYear() ? d.getFullYear() + '/' : '';
  return year + (d.getMonth() + 1) + '/' + d.getDate();
}
const moveHighlight = Motion.navigation($('#primary'));
const sheet = Motion.sheet(modal);
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const pageNames = {
  home: '现在玩', library: '全部游戏', stars: '想玩清单',
  team: '好友联机', mods: '模组推荐', stats: '游玩统计',
};
let clearRail, undoAction;
function appearance(value = prefs.theme || 'auto') {
  const dark = value === 'auto' ? systemDark.matches : value === 'dark';
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  document.querySelectorAll('[data-theme-choice]').forEach((el) =>
    el.setAttribute('aria-pressed', el.dataset.themeChoice === value),
  );
}
appearance('auto');
systemDark.addEventListener('change', () => appearance());
function sourceDetails() {
  const demo = data.demo;
  const profile = demo ? '体验模式' : games.length ? '本机 Steam' : '未连接游戏库';
  const status = demo ? '示例游戏库' : games.length ? games.length + ' 款已安装' : '试用示例库';
  $('#profileIcon').innerHTML = icon(demo ? 'game' : 'stack');
  $('#profileText').innerHTML = '<b>' + profile + '</b><small>' + status + '</small>';
  const label = demo ? '读取本机游戏' : '体验模式';
  $('#switchLibrary').setAttribute('aria-label', profile + '，' + label);
  $('#switchLibrary').title = label;
  $('#mobileLibrary').textContent = label;
  $('#mobileLibrary').dataset.library = demo ? 'steam' : 'demo';
  $('#demoBand').hidden = !demo;
  document.body.classList.toggle('demo', demo);
}
function chromeState() {
  $('#gameCount').textContent = games.length || '';
  $('#starCount').textContent = games.filter(starred).length || '';
  $('#pageTitle').textContent = games.length || page === 'mods' ? pageNames[page] : '游戏库';
  document.title = $('#pageTitle').textContent + ' · 游匣';
  document.body.dataset.page = page;
  for (const b of document.querySelectorAll('nav button')) {
    if (b.dataset.nav === page) b.setAttribute('aria-current', 'page');
    else b.removeAttribute('aria-current');
  }
  moveHighlight();
}
function toast(s, undo = null) {
  const t = $('#toast');
  undoAction = undo;
  t.textContent = s;
  if (undo) {
    const c = document.createElement('button');
    c.id = 'undo';
    c.textContent = '撤销';
    t.append(c);
  }
  t.classList.add('show');
  clearTimeout(toastId);
  toastId = setTimeout(clearToast, undo ? 6000 : 2750);
}
function clearToast() {
  $('#toast').classList.remove('show');
  undoAction = null;
  clearTimeout(toastId);
}
function positionTheme() {
  const anchor = $('#appearance').getBoundingClientRect();
  const menu = $('#themePicker');
  menu.style.top = (anchor.bottom + 10) + 'px';
  menu.style.right = Math.max(10, innerWidth - anchor.right) + 'px';
}
$('#themePicker').addEventListener('beforetoggle', (ev) => {
  if (ev.newState === 'open') positionTheme();
});
window.addEventListener('resize', () => {
  if ($('#themePicker').matches(':popover-open')) positionTheme();
});
$('#fold').addEventListener('click', (ev) => {
  const folded = document.body.classList.toggle('condensed');
  const el = ev.currentTarget;
  el.setAttribute('aria-expanded', !folded);
  el.setAttribute('aria-label', el.title = folded ? '展开侧栏' : '收起侧栏');
  moveHighlight(false);
});
function updateEdge() {
  document.body.classList.toggle('scrolled', scrollY > 4);
}
window.addEventListener('scroll', updateEdge, { passive: true });
async function api(path, obj) {
  const r = await fetch(
    path,
    obj === undefined
      ? { cache: 'no-store' }
      : { method: 'POST', body: JSON.stringify(obj), headers: { 'Content-Type': 'application/json' } },
  );
  const content = await r.json();
  if (!r.ok) throw Error(content.error || '操作失败，请重新打开游戏中心');
  return content;
}
async function load(refresh = false) {
  if (refresh) {
    $('#sync').disabled = true;
    $('#sync').classList.add('syncing');
  }
  try {
    if (refresh) await api('refresh', {});
    data = await api('data');
    games = data.games;
    prefs = data.prefs;
    party = 'multi';
    style = 'coop';
    appearance();
    sourceDetails();
    clearToast();
    if (prefs.picker) {
      party = prefs.picker.party;
      style = prefs.picker.style;
    } else if (!games.some((g) => has(g, 'coop'))) {
      party = 'all';
      style = 'all';
    }
    pick = null;
    seen.clear();
    $('#source').innerHTML =
      '<i class="dot"></i>游匣 ' +
      esc(data.version) +
      ' · ' +
      esc(data.profile) +
      ' · ' +
      new Date(data.scanned * 1000).toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      }) +
      ' 更新';
    render();
    if (refresh) toast('已刷新，共 ' + games.length + ' 款游戏');
  } catch (e) {
    if (!data) main.innerHTML = '<div class="empty">没有读到本机数据，请重新双击启动游戏中心。</div>';
    toast(e.message);
  } finally {
    $('#sync').disabled = false;
    $('#sync').classList.remove('syncing');
  }
}
// The atlas is one bundled image. Inset each viewBox to avoid a neighbour's pixels.
function placeholder(g, cls) {
  const name = esc([...g.name][0] || '游');
  const color = Number(g.id) % 6;
  return `<span aria-hidden="true" class="${cls} fallback tint${color}"><b>${name}</b></span>`;
}
const image = (g, kind, cls = 'art') => {
  const actual = [kind, 'banner', 'hero', 'cover'].find((key) => g.pictures.includes(key));
  if (!actual) return placeholder(g, cls);
  const local = 'art/' + g.id + '/' + actual + '?v=' + data.rev;
  const demo = data.demo && Number.isInteger(g.scene) && g.scene >= 0 && g.scene < 12;
  const loading = kind === 'hero' ? 'eager' : 'lazy';
  if (demo && !(g.scene === 0 && kind === 'hero')) {
    const x = (g.scene % 3) * 512 + 4;
    const y = Math.floor(g.scene / 3) * 256 + 4;
    return `<svg class="${cls} postcard" viewBox="${x} ${y} 504 248" preserveAspectRatio="xMidYMid slice"
      aria-hidden="true" data-art="${g.id}" data-backup="${local}"><image href="postcards.png" width="1536" height="1024"/></svg>`;
  }
  return `<img class="${cls}" data-art="${g.id}" src="${demo ? 'alpine.png' : local}" alt="" draggable="false"
    ${demo ? 'data-backup="' + local + '"' : ''} loading="${loading}" decoding="async">`;
};
document.addEventListener('error', (event) => {
  if (!(event.target instanceof Element)) return;
  const art = event.target.closest('[data-art]');
  if (!art) return;
  const base = art.getAttribute('class').replace(' postcard', '');
  if (!art.dataset.backup) {
    const g = byId(art.dataset.art);
    if (g) art.outerHTML = placeholder(g, base);
    return;
  }
  const backup = new Image();
  backup.alt = '';
  backup.dataset.art = art.dataset.art;
  backup.className = base;
  backup.src = art.dataset.backup;
  art.replaceWith(backup);
}, true);
function select(id, options, active, label) {
  let entries = Object.entries(options);
  if (id === 'party') entries.sort(([a], [b]) => Number(!Number.isNaN(+a)) - Number(!Number.isNaN(+b)));
  return (
    '<label class="select"><select aria-label="' +
    label +
    '" id="' +
    id +
    '">' +
    entries
      .map(
        ([k, v]) =>
          '<option value="' +
          esc(k) +
          '" ' +
          (active === k ? 'selected' : '') +
          '>' +
          esc(v) +
          '</option>',
      )
      .join('') +
    '</select></label>'
  );
}
function star(g, plain = false) {
  const y = starred(g),
    t = y ? '移出想玩清单' : '加入想玩清单';
  return (
    '<button class="star ' +
    (plain ? 'btn ghost ' : '') +
    (y ? 'on' : '') +
    '" data-star="' +
    g.id +
    '" aria-label="' +
    t +
    '" title="' +
    t +
    '" aria-pressed="' +
    y +
    '">' +
    icon('star', y) +
    '</button>'
  );
}
function nav(to) {
  clearToast();
  page = to;
  mode = 'all';
  genre = 'all';
  sort = 'last';
  search.value = '';
  render();
  window.scrollTo({ top: 0 });
}
function suitable(g) {
  if (ignored(g)) return false;
  if (party === '1' && !has(g, 'solo')) return false;
  if (party === 'multi' && !has(g, 'multi')) return false;
  if (['local', 'online'].includes(party) && !has(g, party)) return false;
  if (Number(party) >= 2 && (!g.groups || Number(party) < g.groups[0] || Number(party) > g.groups[1]))
    return false;
  if (style === 'coop' && Number(party) > g.plan?.coopMax) return false;
  if (
    style === 'versus' &&
    Number(party) >= 2 &&
    g.plan?.versusCount &&
    Number(party) !== g.plan.versusCount
  )
    return false;
  if (g.plan?.cost === 'event' && (party === 'multi' || party === 'online' || style === 'coop'))
    return false;
  if (style === 'stars') return starred(g);
  if (style === 'fresh') return g.minutes < 120;
  if (style === 'casual') return g.genres.includes('休闲');
  return style === 'all' || has(g, style);
}
function score(g) {
  return (
    Math.log1p(g.recent) * 1.4 +
    Math.log1p(g.minutes) * 0.23 +
    Math.max(0, 2 - since(g) * 0.12) +
    (starred(g) ? 5 : 0) +
    (g.update ? -2 : 0)
  );
}
function choose(rotate = false) {
  const pool = games.filter(suitable);
  if (!pool.length) {
    pick = null;
    return;
  }
  let rest = pool.filter((g) => !seen.has(g.id));
  if (!rest.length) {
    seen.clear();
    rest = pool.filter((g) => pool.length === 1 || pick?.id !== g.id);
  }
  if (rotate) {
    let rated = rest.map((g) => [g, score(g) * 0.35 + Math.random() * 7]).sort((a, b) => b[1] - a[1]);
    pick = rated[0][0];
  } else pick = rest.sort((a, b) => score(b) - score(a))[0];
  seen.add(pick.id);
}
function pickerDialog() {
  const count = games.filter(suitable).length;
  const g = pick;
  let reason = '放宽人数或玩法条件，也可以恢复之前排除的游戏。';
  if (g) {
    const hint = starred(g) ? '在你的想玩清单中' : g.recent
      ? '近两周玩了 ' + hm(g.recent) : g.minutes ? '累计玩了 ' + hm(g.minutes) : '还没有本地时长记录';
    let note = Number(party) >= 2 ? g.groupNote || '建议在线组队 ' + groupLabel(g) + '。'
      : party === 'local' || !has(g, 'online') && has(g, 'local') ? '适合本地同屏。'
      : has(g, 'online') ? '支持在线联机。' : g.genres.slice(0, 2).join(' · ');
    reason = hint + '。' + note + (g.update ? ' Steam 提示有更新。' : '');
  }
  dialog(`<section class="dialoginner picker">
    <h2 id="modalTitle">今晚玩什么？</h2>
    <p class="muted">根据你的想玩清单和游玩记录推荐。</p>
    <div class="fields">
      <div><small>一起玩的人数</small>${select('party', parties, party, '一起玩的人数')}</div>
      <div><small>想玩哪种</small>${select('style', styles, style, '想玩哪种')}</div>
    </div>
    <div class="whatFits" aria-live="polite">
      ${g ? '<div class="thumb">' + image(g, 'banner') + '</div>' : ''}
      <div><strong>${g ? esc(g.name) : '暂无匹配'}</strong>
      <small>${count} 款符合筛选</small></div>
    </div>
    <p>${esc(reason)}</p>
    <div class="skipTools">
      <button class="slim" id="ignored">已排除 ${games.filter(ignored).length} 款 ${icon('right')}</button>
      ${g ? '<button class="slim" data-skip="' + g.id + '">' + icon('minus') + '排除这款</button>' : ''}
    </div>
    <div class="actions"><button class="btn" id="resetPicker">不限条件</button>
    <button class="btn primary" data-close>完成</button></div></section>`);
}
function recommendation() {
  const n = games.filter(suitable).length, g = pick;
  const selectButton = `<button id="pickOptions" class="btn ghost" aria-haspopup="dialog" title="选择人数与玩法，管理已排除的游戏">
    ${icon('adjust')} <span>${esc(parties[party])} · ${esc(styles[style])}</span></button>`;
  if (!g) return `<section class="empty pickEmpty">${icon('adjust')}<h2>暂时没有匹配的游戏</h2>
     <p>具体人数仅匹配已核对过的在线组队范围。换个玩法，或恢复已排除的游戏。</p>
     <div class="actions">${selectButton}<button class="btn primary" id="resetPicker">放宽筛选</button></div></section>`;
  const group = party === '1' ? '单人' : groupLabel(g) ||
    (has(g, 'multi') ? '多人游戏' : has(g, 'solo') ? '单人游戏' : '本机游戏');
  const feature = g.plan?.route || (has(g, 'coop') ? '合作游戏' : has(g, 'versus') ? '对战' : g.genres[0]);
  const long = [...g.name].length;
  return `<section class="hero feature" aria-label="今晚推荐">
    ${image(g, 'hero')}
    <div class="heroTop"><span class="eyebrow">${icon('shine')}今晚推荐</span>${selectButton}</div>
    <div class="heroContent">
      <h2 class="${long > 24 ? 'extraLong' : long > 12 ? 'long' : ''}" title="${esc(g.name)}">${esc(g.name)}</h2>
      <div class="meta">
        ${feature ? '<span>' + icon('game') + esc(feature) + '</span>' : ''}
        <span>${icon('people')}${esc(group)}</span><span>${icon('clock')}${hm(g.minutes)}</span>
        ${g.update ? '<span>有更新</span>' : ''}
      </div>
      <div class="actions">
        <button class="btn primary" data-launch="${g.id}">${icon('play')}开始游戏</button>
        <button class="btn ghost" data-open="${g.id}">游戏详情</button>
        ${star(g, true)}
        <button class="btn ghost" id="roll" ${n < 2 ? 'disabled' : ''} title="共 ${n} 款符合，随机换一个" aria-label="换一个">
          ${icon('shuffle')}<span>换一个</span>
        </button>
      </div>
    </div>
  </section>`;
}
function tile(g, wide = false, tallCovers = false) {
  const tag = wide ? date(g) : sort === 'size' ? storage(g.size)
    : g.update ? '有更新' : g.genres[0] || date(g);
  const time = hm(sort === 'recent' && !wide ? g.recent : g.minutes);
  const list = !wide && prefs.view === 'list';
  const cover = !wide && !list && tallCovers && g.pictures.includes('cover');
  const format = list ? 'banner' : cover ? 'cover' : 'banner';
  const item = `<button class="tile" data-open="${g.id}" title="${esc(g.name)}" draggable="false">
    <span class="poster">${image(g, format)}</span>
    <span class="tileInfo"><span class="title">${esc(g.name)}</span>
      <span class="caption"><b>${time}</b><span>${esc(tag)}</span></span>
    </span>
    ${list ? '<span class="lastSeen">' + date(g) + '</span><span class="size">' + storage(g.size) + '</span>' : ''}
  </button>`;
  return wide ? item : '<article class="game">' + item + star(g) + '</article>';
}
function sectionLink(label, dest) {
  return `<h2><button data-nav="${dest}">${label}${icon('forward')}</button></h2>`;
}
function row() {
  const list = recent();
  return `<section id="history">
    <div class="sectionHead">${sectionLink('最近玩过', 'library')}
      ${list.length ? '<div class="more"><button class="icon" id="prev" aria-label="上一组">' + icon('left') +
        '</button><button class="icon" id="next" aria-label="下一组">' + icon('right') + '</button></div>' : ''}
    </div>
    ${list.length ? '<div class="rail" role="region" aria-label="最近玩过的游戏"><div class="recent">' +
       list.map((g) => tile(g, true)).join('') + '</div></div>'
       : '<p class="muted noRecent">没有本地启动记录，可以从全部游戏里挑一款。</p>'}
  </section>`;
}
function metrics() {
  const items = [
    ['library', '已安装游戏', games.length, '款'],
    ['clock', '累计游玩', unit(total('minutes') / 60), '小时'],
    ['calendar', '近两周游玩', unit(total('recent') / 60), '小时'],
    ['people', '支持多人', games.filter((g) => has(g, 'multi')).length, '款'],
  ];
  return `<section class="overview">${page === 'home'
    ? '<div class="sectionHead">' + sectionLink('游玩概览', 'stats') + '</div>' : ''}
    <div class="statline">${items.map(([sym, label, n, suffix]) =>
      `<div class="metric"><span>${icon(sym)}</span><div><small>${label}</small><strong>${n}<em>${suffix}</em></strong></div></div>`
    ).join('')}</div></section>`;
}
const norm = (s) => s.toLowerCase().replace(/[\s.·：:！!™®\-’']/g, '');
function gallery() {
  let q = norm(search.value);
  // Keep a stable aspect ratio when a search narrows the results. Some libraries only have headers.
  const tallCovers = !data.demo && games.filter((g) => g.pictures.includes('cover')).length * 2 >= games.length;
  const layout = prefs.view === 'list' ? ' isList' : tallCovers ? '' : ' landscape';
  let list = games.filter(
    (g) =>
      (page !== 'stars' || starred(g)) &&
      (mode === 'all' || has(g, mode)) &&
      (genre === 'all' || g.genres.includes(genre)) &&
      (!q ||
        norm([g.name, g.english, g.id, ...g.genres, ...g.modes.map((m) => modes[m])].join(' ')).includes(
          q,
        )),
  );
  list.sort((a, b) =>
    sort === 'name'
      ? a.name.localeCompare(b.name, 'zh-CN')
      : sort === 'hours'
        ? b.minutes - a.minutes
        : sort === 'recent'
          ? b.recent - a.recent
          : sort === 'size'
            ? b.size - a.size
            : b.last - a.last,
  );
  const chips = Object.entries({
    all: '全部',
    solo: '单人',
    multi: '多人',
    coop: '合作',
    versus: '对战',
    local: '同屏',
    workshop: '创意工坊',
  })
    .map(
      ([k, v]) =>
        '<button data-mode="' +
        k +
        '" class="' +
        (mode === k ? 'active' : '') +
        '" aria-pressed="' +
        (mode === k) +
        '">' +
        v +
        '</button>',
    )
    .join('');
  let genres = Object.fromEntries(
    [...new Set(games.flatMap((g) => g.genres))]
      .sort((a, b) => a.localeCompare(b, 'zh-CN'))
      .map((v) => [v, v]),
  );
  const blank = page === 'stars' && !games.some(starred);
  return (
    '<div class="titlebar"><span class="muted">' +
    list.length +
    ' 款' +
    (q ? '匹配' : '') +
    ' · ' +
    storage(list.reduce((n, g) => n + g.size, 0)) +
    '</span><div class="viewSwitch" role="group" aria-label="排列方式">' +
    ['grid','list'].map((key, i) => '<button data-view="' + key + '" aria-label="' + (i ? '列表' : '网格') +
      '" title="' + (i ? '列表' : '网格') + '" aria-pressed="' + ((prefs.view || 'grid') === key) +
      '">' + icon(i ? 'list' : 'library') + '</button>').join('') +
    '</div></div>' +
    '<div class="filters"><div class="chips">' +
    chips +
    '</div><div class="sort">' +
    select('genre', { all: '所有类型', ...genres }, genre, '游戏类型') +
    select('sort', sortNames, sort, '排序方式') +
    '</div></div>' +
    (list.length
      ? '<div class="grid' + layout + '">' + list.map((g) => tile(g, false, tallCovers)).join('') + '</div>'
      : '<div class="empty">' + icon(blank ? 'star' : 'search') + '<h2>' +
        (blank ? '还没有标记想玩的游戏' : '没有找到匹配的游戏') +
        '</h2><p>' +
        (blank ? '点击封面上的星标，留给下次开黑。' : '试试游戏英文名、中文名或 App ID。') +
        '</p><button class="btn" data-nav="' +
        (blank ? 'library' : page) +
        '">' +
        (blank ? '浏览全部游戏' : '清除筛选') +
        '</button></div>')
  );
}
function stats() {
  function bars(key, title, cls) {
    const list = [...games]
      .filter((g) => g[key])
      .sort((a, b) => b[key] - a[key])
      .slice(0, 9);
    return (
      '<section class="panel ' +
      cls +
      '"><h2>' +
      title +
      '</h2>' +
      (list
        .map(
          (g, i) =>
            '<button class="bar" data-open="' +
            g.id +
            '"><span class="chartArt">' + image(g, 'banner') + '</span><div class="barData"><div class="barLabel"><span>' +
            (i + 1) +
            '.　' +
            esc(g.name) +
            '</span><b>' +
            hm(g[key]) +
            '</b></div><div class="track"><div style="width:' +
            Math.max(1, (100 * g[key]) / list[0][key]) +
            '%"></div></div></div></button>',
        )
        .join('') || '<p class="muted">本地还没有这段时间的时长记录。</p>') +
      '</section>'
    );
  }
  let mp = games.filter((g) => has(g, 'multi')).reduce((n, g) => n + g.minutes, 0);
  return (
    '<div class="titlebar"><span class="muted">' +
    esc(data.profile) +
    ' · 仅统计当前已安装的游戏</span></div>' +
    metrics() +
    '<div class="chartgrid">' +
    bars('minutes', '累计时长排行', '') +
    bars('recent', '近两周时长排行', 'alt') +
    '</div>' +
    '<section class="panel"><h2>游戏库概览</h2><p class="muted">已安装的游戏占用约 ' +
    storage(total('size')) +
    '。其中 ' +
    games.filter((g) => g.minutes).length +
    ' 款有游玩时长，' +
    games.filter((g) => g.recent).length +
    ' 款在近两周有时长记录。' +
    (total('minutes')
      ? '支持多人玩法的游戏占累计时长的 ' +
        unit((100 * mp) / total('minutes')) +
        '%，含这些游戏中的单人时间。'
      : '') +
    ' 近两周数据取自 Steam 本地缓存，可能延迟。</p></section>'
  );
}
function render() {
  const samePage = document.body.dataset.page === page;
  const left = samePage ? $('.rail')?.scrollLeft || 0 : 0;
  clearRail?.();
  clearRail = null;
  chromeState();
  search.placeholder =
    page === 'team' ? '搜索联机游戏' : page === 'mods' ? '搜索模组或游戏' : '搜索游戏';
  search.setAttribute('aria-label', search.placeholder);
  if (page === 'mods') {
    Mods.render();
  } else if (!games.length) {
    main.innerHTML = Mods.welcome();
  } else if (page === 'team') {
    Squad.render();
  } else if (page === 'home') {
    if (!pick || !suitable(pick)) choose();
    main.innerHTML = recommendation() + row() + metrics();
    if ($('.rail')) clearRail = Motion.shelf($('.rail'), $('#prev'), $('#next'), left);
  } else {
    main.innerHTML = page === 'stats' ? stats() : gallery();
  }
}
function dialog(content) {
  const fresh = !modal.open;
  modal.innerHTML =
    '<div class="grab" aria-hidden="true"></div>' +
    '<button class="icon close" data-close aria-label="关闭">' + icon('close') + '</button>' + content;
  if (fresh) modal.showModal();
  else modal.querySelector('[data-close]').focus({ preventScroll: true });
  modal.scrollTop = 0;
  sheet.enter(fresh);
}
function groupLabel(g) {
  return g.groups ? g.groups[0] + (g.groups[0] === g.groups[1] ? '' : '–' + g.groups[1]) + ' 人' : '';
}
function details(g) {
  const tags = [...g.genres, ...g.modes.map((m) => modes[m])];
  dialog(
    image(g, 'hero', 'modalArt') +
      '<section class="dialoginner"><h2 id="modalTitle">' +
      esc(g.name) +
      '</h2><p class="muted">' +
      (g.english !== g.name ? esc(g.english) + ' · ' : '') +
      'App ID ' +
      g.id +
      '</p>' +
      '<div class="chips">' +
      tags.map((t) => '<span class="tag">' + esc(t) + '</span>').join('') +
      '</div>' +
      '<div class="meta"><span>' +
      icon('clock') +
      '累计 ' +
      (g.minutes ? hm(g.minutes) : '暂无记录') +
      '</span><span>' +
      icon('calendar') +
      '近两周 ' +
      (g.recent ? hm(g.recent) : '暂无记录') +
      '</span><span>' +
      icon('disk') +
      storage(g.size) +
      '</span></div>' +
      '<p>最近启动　' +
      date(g, true) +
      (g.update ? ' · Steam 提示有更新' : '') +
      '</p>' +
      (has(g, 'multi') ? Squad.summary(g) : '') +
      Mods.entry(g) +
      '<div class="actions"><button class="btn primary" data-launch="' +
      g.id +
      '">' +
      icon('play') +
      '开始游戏</button><button class="btn" data-toggle="' +
      g.id +
      '">' +
      icon('star', starred(g)) +
      (starred(g) ? '移出想玩' : '加入想玩') +
      '</button><button class="btn" data-exclude="' +
      g.id +
      '">' +
      (ignored(g) ? '恢复推荐' : '排除推荐') +
      '</button></div></section>',
  );
}
function launch(g) {
  if (data.demo) {
    dialog(
      '<section class="dialoginner"><h2 id="modalTitle">当前为体验模式</h2><p>示例游戏不会启动 Steam。连接自己的游戏库后即可启动已安装的游戏。</p><button class="btn primary" data-library="steam">读取本机游戏</button></section>',
    );
    return;
  }
  dialog(
    '<section class="dialoginner"><h2 id="modalTitle">在 Steam 中启动？</h2><p>' +
      esc(g.name) +
      (g.update ? ' 有待更新的内容，Steam 可能会先下载更新。' : ' 将交给 Steam 客户端打开。') +
      '</p><div class="actions"><button class="btn" data-close>取消</button><a class="btn primary" id="confirmLaunch" href="steam://rungameid/' +
      g.id +
      '">' +
      icon('play') +
      '确认启动</a></div></section>',
  );
}
function exclusions() {
  let list = games.filter(ignored);
  dialog(
    '<section class="dialoginner"><h2 id="modalTitle">已排除的游戏</h2><p>排除只影响今晚推荐，游戏仍会显示在你的库里。</p>' +
      (list
        .map(
          (g) =>
            '<div class="thumbrow">' +
            image(g, 'banner', 'thumb') +
            '<span>' +
            esc(g.name) +
            '</span><button class="btn" data-restore="' +
            g.id +
            '">恢复</button></div>',
        )
        .join('') || '<p>没有排除的游戏。</p>') +
      '</section>',
  );
}
function info() {
  if (data.demo) {
    dialog(
      '<section class="dialoginner"><h2 id="modalTitle">体验模式</h2><p>这里展示 ' +
        games.length +
        ' 款游戏的示例记录。插图、时长、安装信息都是虚构的。偏好和好友清单保存在独立的体验档案中，切换后不会混入你的 Steam 档案。</p><p>模组目录与正式模式相同。「一键下载」会联网并保存真实 ZIP，分享文件也会保存在本机。体验模式不会启动游戏，也不能把虚构的游戏库导出为个人清单。</p><button class="btn primary" data-library="steam">读取本机游戏</button></section>',
    );
    return;
  }
  dialog(
    '<section class="dialoginner"><h2 id="modalTitle">数据说明</h2><p>从本机 Steam 安装清单读取 ' +
      games.length +
      ' 款游戏，已略过 ' +
      data.excluded +
      ' 项工具和运行库。时长取自' +
      esc(data.profile) +
      '，涵盖该档案在其他电脑上同步的时长。不会累加其他账号的数据。</p><p>未识别活动账号时不读取其他人的时长。切换账号后在 Steam 登录，点右上角刷新。若没有本地记录，时长合计按零计。近两周为 Steam 缓存的滚动统计，不能还原逐日轨迹。</p>' +
      '<p>玩法参考 Steam 本地标签与游戏资料。首页具体人数选项覆盖 ' +
      games.filter((g) => g.groups).length +
      ' 款已核对的游戏，取原版在线组队的建议范围，来源见对应游戏详情，社区推荐按常用配置估算。想看全部多人游戏，请选「多人组队」。</p>' +
      '<p>今晚推荐优先考虑想玩清单、近两周活跃度及累计时长。点「换一个」会在符合条件的游戏中轮换，「少玩过的」指记录不足两小时。组队可用性还取决于模式、版本和好友是否拥有对应游戏。</p>' +
      '<p>偏好和好友清单按档案存在本机 %LOCALAPPDATA%\\Youxia 下。封面和时长留在本机。好友联机按你导入的清单比对，安装状态不代表账号一定有许可。导出到 shares 文件夹的文件由你决定是否发送。模组推荐使用内置目录，只在你点击下载时从 GitHub 或 Thunderstore 请求文件。游匣不会执行模组。外部链接与游戏启动分别交给浏览器或 Steam。</p></section>',
  );
}
async function change(action, g, value) {
  prefs = await api('prefs', { action, id: g?.id, value, rev: data.rev });
  render();
}
async function filterPicker() {
  seen.clear();
  pick = null;
  render();
  if (modal.open && modal.querySelector('.picker')) pickerDialog();
  const n = ++seq,
    result = await api('prefs', { action: 'picker', value: { party, style }, rev: data.rev });
  if (n === seq) prefs = result;
}
document.addEventListener('click', async (ev) => {
  const b = ev.target.closest('button,a');
  if (!b || !data || b.disabled) return;
  const a = b.dataset;
  try {
    if (a.themeChoice) {
      $('#themePicker').hidePopover();
      const old = prefs.theme;
      appearance(a.themeChoice);
      try {
        prefs = await api('prefs', { action: 'theme', value: a.themeChoice, rev: data.rev });
      } catch (e) {
        appearance(old);
        throw e;
      }
      return;
    }
    if (a.view) {
      if (a.view !== (prefs.view || 'grid')) await change('view', null, a.view);
      $('[data-view="' + a.view + '"]')?.focus({ preventScroll: true });
      return;
    }
    if (b.id === 'undo' && undoAction) {
      const fn = undoAction;
      clearToast();
      await fn();
      return;
    }
    if ('info' in a) return info();
    if (a.nav) {
      if (a.nav === 'mods') Mods.reset();
      return nav(a.nav);
    }
    if (a.library || b.id === 'switchLibrary') {
      const value = a.library || (data.demo ? 'steam' : 'demo');
      b.disabled = true;
      try {
        await api('mode', { value });
        if (modal.open) modal.close();
        page = 'home';
        search.value = '';
        await load();
        window.scrollTo(0, 0);
      } finally {
        b.disabled = false;
      }
      return;
    }
    if (a.mode) {
      mode = a.mode;
      render();
      main.querySelector('[data-mode="' + mode + '"]')?.focus({ preventScroll: true });
      return;
    }
    if (a.open) return details(byId(a.open));
    if (a.launch) return launch(byId(a.launch));
    if ('close' in a) return sheet.close();
    if (a.star || a.toggle) {
      const g = byId(a.star || a.toggle);
      const add = !starred(g);
      const wasKeyboard = b.matches(':focus-visible');
      b.disabled = true;
      try {
        await change('stars', g, add);
      } finally {
        b.disabled = false;
      }
      if (a.toggle) {
        details(g);
        if (wasKeyboard) modal.querySelector('[data-toggle]')?.focus({ preventScroll: true });
      } else {
        const target = main.querySelector('[data-star="' + g.id + '"]');
        if (wasKeyboard) (target || main.querySelector('.game button') || main).focus({ preventScroll: true });
        toast(add ? '已加入想玩清单' : '已移出想玩清单',
          add ? null : () => change('stars', g, true));
      }
      return;
    }
    if (a.skip || a.restore || a.exclude) {
      const g = byId(a.skip || a.restore || a.exclude);
      await change('ignore', g, !ignored(g));
      if (a.restore) exclusions();
      else if (a.exclude) details(g);
      else {
        modal.close();
        toast('已从推荐中排除', async () => {
          pick = g;
          await change('ignore', g, false);
        });
      }
      return;
    }
    switch (b.id) {
      case 'confirmLaunch':
        setTimeout(() => {
          modal.close();
          toast('如浏览器提示，请选择打开 Steam');
        }, 250);
        break;
      case 'info':
        info();
        break;
      case 'sync':
        await load(true);
        break;
      case 'pickOptions':
        pickerDialog();
        break;
      case 'resetPicker':
        party = 'all';
        style = 'all';
        await filterPicker();
        break;
      case 'ignored':
        exclusions();
        break;
      case 'roll': {
        const keyboard = b.matches(':focus-visible');
        choose(true);
        const current = $('.feature');
        if (current) {
          current.outerHTML = recommendation();
          $('.feature')?.classList.add('replaced');
          if (keyboard) $('#roll')?.focus({ preventScroll: true });
          if (pick) $('#announcement').textContent = '推荐 ' + pick.name;
        } else render();
        break;
      }
    }
  } catch (err) {
    toast(err.message);
    if (modal.open) modal.close();
  }
});
document.addEventListener('change', async (ev) => {
  let el = ev.target;
  if (el.tagName !== 'SELECT' || el.closest('[data-squad],[data-mods]')) return;
  try {
    if (el.id === 'sort') sort = el.value;
    if (el.id === 'genre') genre = el.value;
    if (el.id === 'party' || el.id === 'style') {
      party = $('#party').value;
      style = $('#style').value;
      await filterPicker();
    } else render();
    document.getElementById(el.id)?.focus({ preventScroll: true });
  } catch (e) {
    toast(e.message);
  }
});
search.addEventListener('input', () => {
  if (!data) return;
  if (!['library', 'stars', 'team', 'mods'].includes(page)) {
    page = 'library';
    mode = 'all';
    genre = 'all';
    sort = 'last';
  }
  render();
  window.scrollTo({ top: 0 });
});
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && e.target === search && !search.value) search.blur();
  if (!e.ctrlKey && !e.metaKey && !e.altKey &&
    e.key === '/' &&
    e.target !== search &&
    !['TEXTAREA', 'INPUT', 'SELECT'].includes(e.target.tagName) &&
    !modal.open
  ) {
    e.preventDefault();
    search.focus();
  }
});
// A captured pointer can end outside the sheet even though the press began on its handle.
let pressedBackdrop = false;
function onBackdrop(e) {
  if (e.target !== modal) return false;
  const box = modal.getBoundingClientRect();
  return e.clientX < box.left || e.clientX > box.right || e.clientY < box.top || e.clientY > box.bottom;
}
modal.addEventListener('pointerdown', (e) => {
  pressedBackdrop = e.isPrimary && e.button === 0 && onBackdrop(e);
});
modal.addEventListener('pointercancel', () => { pressedBackdrop = false; });
modal.addEventListener('click', (e) => {
  if (pressedBackdrop && onBackdrop(e)) sheet.close();
  pressedBackdrop = false;
});
window.addEventListener('pagehide', () => navigator.sendBeacon('close', ''));
setInterval(
  () =>
    fetch('ping').catch(() => {
      if (!document.hidden) toast('本机服务已结束，请重新打开游戏中心');
    }),
  30000,
);
window.addEventListener('DOMContentLoaded', () => load());
