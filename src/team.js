'use strict';
// Shared by the game list, the comparison table and the optional plain-text checklist.
const SquadCheck = (() => {
  const pending = (record) =>
    !!(record?.update || record?.workshopUpdate || record?.mods?.some((m) => m.update));

  function classify(a, b, host, friend) {
    if (!friend?.mods || !host?.mods) return ['unknown', '未核对'];
    if (!a) return host.partial ? ['unknown', '本机未读全'] : ['diff', '本机未检出'];
    if (!b) return friend.partial ? ['unknown', '好友未读全'] : ['diff', '好友未检出'];
    const hashes = a.hash && b.hash;
    const versions = a.v && b.v;
    if (hashes && a.hash !== b.hash) return ['diff', '文件不同'];
    if (versions && a.v !== b.v)
      return hashes ? ['unknown', '版本标注不同'] : ['diff', '版本不同'];
    if (a.update || b.update) return ['unknown', '待更新'];
    if (hashes) return ['same', '文件相同'];
    if (versions) return ['same', '版本相同'];
    return ['unknown', '未知版本'];
  }

  function compare(host, friend, details = false) {
    const result = {
      build: false, diff: 0, same: 0, unknown: 0, uncertain: true,
      updated: pending(host) || pending(friend),
    };
    const installed = friend?.state === 'installed';
    if (host && installed) {
      result.build = !!(host.build && friend.build && host.build !== friend.build);
      result.uncertain = !!(
        !host.build || !friend.build || host.partial || friend.partial || !host.mods || !friend.mods
      );
    }
    if (!details && (!installed || !host?.mods || !friend.mods)) return result;
    // Empty lists are scans with no matches. An omitted list reveals nothing about missing files.
    const index = (record) => new Map((record?.mods || []).map((m) => [m.key, m]));
    const ours = index(host), theirs = index(installed ? friend : null);
    if (details) result.items = [];
    for (const key of new Set([...ours.keys(), ...theirs.keys()])) {
      const a = ours.get(key), b = theirs.get(key);
      const [kind, status] = classify(a, b, host, installed ? friend : null);
      result[kind]++;
      if (kind === 'unknown') result.uncertain = true;
      if (details) result.items.push({ key, a, b, kind, status });
    }
    return result;
  }

  // Only explicitly selected labels can enter the preview. Never serialize a player record.
  const clean = (label) => String(label).replace(/[\s\u202a-\u202e\u2066-\u2069]+/gu, ' ').trim();
  function tasks(record) {
    const todo = [];
    if (pending(record)) todo.push('在 Steam 检查游戏和工坊更新');
    if (!record.build) todo.push('确认游戏构建号');
    if (!record.mods) todo.push('未附模组清单，手动核对或重新分享');
    else if (record.partial) todo.push('清单未读全，补查遗漏的模组');
    return todo;
  }
  function checklist(e, { names = false, mods = false, demo = false } = {}) {
    const { h, g, rows, n, guest } = e;
    const lines = [`${demo ? '【示例】' : ''}《${clean(g.name)}》 · ${n} 人在线组队`];
    if (!e.fit) lines.push('先确认玩法和房间人数上限。');
    const host = h ? tasks(h) : ['请刷新游戏库，确认安装状态'];
    lines.push('房主 · ' + (host.join('，') || '确认游戏分支和房间设置'));
    rows.forEach(({ m, item }, i) => {
      const who = names ? clean(m.card.name) : `队友 ${i + 1}`;
      if (!item || item.state !== 'installed') {
        lines.push(who + ' · ' + (item ? '已拥有，请先安装' : '清单未列出，请确认是否已安装'));
        return;
      }
      const todo = tasks(item);
      const c = compare(h, item, true);
      if (c.build) todo.push(`核对游戏构建号（房主 ${h.build}，你 ${item.build}）`);
      if (c.diff) todo.push(`核对 ${c.diff} 项模组或工坊差异`);
      if (c.unknown && h?.mods && item.mods) todo.push(`另有 ${c.unknown} 项待确认`);
      if (!todo.length) {
        if (c.uncertain || c.updated) todo.push('等房主刷新清单后再核对');
        else todo.push('已查项目未见差异');
      }
      lines.push(who + ' · ' + todo.join('，'));
      if (mods && h?.mods && item.mods) {
        const review = c.items.filter((x) => x.kind !== 'same');
        for (const { a, b, status } of review.slice(0, 12))
          lines.push(`  - ${clean((a || b).name)}（${status.replace('本机', '房主').replace('好友', '队友')}）`);
        if (review.length > 12) lines.push(`  …另有 ${review.length - 12} 项，请在游匣中查看。`);
      }
    });
    if (guest) lines.push(`另有 ${guest} 位队友未选清单，请确认是否已安装。`);
    lines.push('各自确认哪些模组需要同步。更新后房主刷新，队友重新提供回执。');
    return lines.join('\n');
  }
  // Preview the real comparison logic without adding fictional players to a saved roster.
  function example(g) {
    const compass = { key: 'bep:demo-compass.dll', name: '山顶指南针', v: '1.2' };
    const rope = { key: 'bep:demo-rope.dll', name: '绳索标记', v: '2.0' };
    const h = { state: 'installed', build: '1024', mods: [compass, rope] };
    const friend = (uid, name, item) => ({
      m: { uid, card: { name } }, item, check: compare(h, item),
    });
    const rows = [
      friend('a', '松针', { ...h, build: '1023', update: true, mods: [{ ...compass, v: '1.1' }, rope] }),
      friend('b', '山茶', { ...h, mods: [compass], partial: true }),
    ];
    return { g, h, rows, guest: 0, n: 3, fit: true };
  }
  return { compare, pending, checklist, example };
})();

// The checked receipt is a snapshot per game. Never blend old versions or hashes into it.
const SquadDraft = (() => {
  const index = (card) => new Map((card?.games || []).map((game) => [game.id, game]));
  function create(previous, receipt, changes = new Map()) {
    const before = index(previous);
    // Dropping a row while previewing a *new* contact means "skip", not permission to
    // delete the corresponding record when the user later chooses a same-name contact.
    const edits = new Map(changes);
    for (const [id, state] of edits) {
      if (!state && before.has(id)) edits.set(id, 'keep');
    }
    return {
      before, incoming: index(receipt), changes: edits,
      source: receipt, updating: !!(previous && receipt), replace: false,
    };
  }
  function resolve(d, id) {
    const before = d.before.get(id);
    const incoming = d.incoming.get(id);
    if (!d.changes.has(id)) return incoming || (d.updating && d.replace ? undefined : before);
    const choice = d.changes.get(id);
    if (!choice) return undefined; // An explicit removal must survive a change of import mode.
    if (choice === 'keep') return before;
    const original = incoming || before;
    return original?.state === choice ? original : { id, state: choice };
  }
  function preview(d) {
    const items = new Map();
    let kept = 0, updated = 0, added = 0, removed = 0, mods = 0;
    for (const id of new Set([...d.before.keys(), ...d.incoming.keys(), ...d.changes.keys()])) {
      const old = d.before.get(id), item = resolve(d, id);
      if (!item) {
        if (old) removed++;
        continue;
      }
      items.set(id, item);
      if (!old) added++;
      else if (old === item) kept++;
      else updated++;
      mods += item.mods?.length || 0;
    }
    let error = '';
    if (!items.size) error = d.before.size
      ? '至少保留一款游戏。若要清空整份清单，请返回编辑页选择「移除好友」。'
      : '先为这位好友选一款游戏。';
    else if (items.size > 2000 || mods > 5000)
      error = `共 ${items.size} 款游戏、${mods} 项模组。每位好友最多 2000 款游戏、5000 项模组，请精简后再保存。`;
    return { items, kept, updated, added, removed, error };
  }
  return { create, resolve, preview };
})();

const Squad = (() => {
  Object.assign(glyph, {
    add: '<path d="M12 5v14M5 12h14"/>',
    check: '<path d="m5 12 5 5L20 7"/>',
    share: '<path d="M12 15V3m-5 5 5-5 5 5M5 13H4v8h16v-8h-1"/>',
    import: '<path d="M12 3v13m-5-5 5 5 5-5M4 15v6h16v-6"/>',
    copy: '<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M15 5V3H3v12h2"/>',
    folder: '<path d="M3 19V5h7l2 2h9v12zM3 10h18"/>',
    edit: '<path d="m14 5 5 5M4 20l5-1L21 7l-4-4L5 15z"/>',
    box: '<path d="M3 7l9-5 9 5v10l-9 5-9-5zM3 7l9 5 9-5m-9 5v10M7.5 4.5l9 5"/>',
    sliders:
      '<path d="M3 7h6m5 0h7M3 17h11m5 0h2"/><circle cx="11.5" cy="7" r="2.5"/><circle cx="16.5" cy="17" r="2.5"/>',
    monitor: '<rect x="2.5" y="4" width="19" height="13" rx="2"/><path d="M12 17v4m-5 0h10"/>',
    online:
      '<circle cx="12" cy="12" r="9.5"/><ellipse cx="12" cy="12" rx="4.3" ry="9.5"/><path d="M3 12h18"/>',
    remote: '<path d="M3 9V4h18v15h-6M3 13a8 8 0 0 1 8 8M3 17a4 4 0 0 1 4 4M3 21h.1"/>',
    signal: '<path d="M12 4v9m0 4v.4"/><circle cx="12" cy="12" r="10"/>',
    book: '<path d="M12 5c-3-2-6-2-10-1v15a12 12 0 0 1 10 1 12 12 0 0 1 10-1V4c-4-1-7-1-10 1v15"/>',
  });
  const modesT = { online: '在线组队', remote: '远程同乐', local: '本地同屏', all: '全部玩法' };
  const types = {
    all: '不限玩法',
    coop: '一起合作',
    versus: '对战竞技',
    stars: '想玩清单',
    mods: '有模组或工坊',
    guides: '有模组推荐',
  };
  const flags = {
    all: '全部状态',
    ready: '全员装好',
    own: '共同拥有',
    diff: '版本有差异',
    todo: '需要确认',
    easy: '免费或通行证',
  };
  const costs = { free: '免费游玩', demo: '试玩版', pass: '好友通行证', event: '限时活动' };
  const modKinds = {
    bep: 'BepInEx',
    loader: '加载器',
    melon: 'MelonLoader',
    smapi: 'SMAPI',
    pak: '自定义 PAK',
    ws: '工坊',
  };
  let rev = '',
    loading = '',
    session = null,
    problem = '',
    mode = 'online',
    size = 2,
    category = 'all',
    flag = 'all',
    sortKey = 'best',
    picked = '',
    rolled = new Set();
  let draft = null,
    exportType = 'blank',
    returnId = '',
    lock = false;
  const mp = () => games.filter((g) => has(g, 'multi'));
  const roster = () => session.roster;
  const partyMembers = () => roster().members.filter((m) => roster().active.includes(m.uid));
  const getMember = (uid) => roster().members.find((m) => m.uid === uid);
  const totalPeople = () => Math.max(size, 1 + roster().active.length);
  const records = (member, id) => member.card.games.find((row) => row.id === id);
  const nick = (m) => m.card.name;
  const my = (g) => session.mine[g.id];
  const resources = (g) => session.resources[g.id] || 0;
  const nr = (r) => (!r ? '人数待确认' : r[0] === r[1] ? r[0] + ' 人' : r.join('–') + ' 人');
  const matches = (r, n) => r && n >= r[0] && n <= r[1];
  const extra = (g, place = 'online') => place === 'online' && roster().overrides[g.id];
  const range = (g, place) => extra(g, place) || g.plan?.[place === 'online' ? 'online' : 'local'];
  const source = (g) => g.plan?.url || 'https://store.steampowered.com/app/' + g.id + '/';
  const url = (href, text) =>
    `<a href="${esc(href)}" target="_blank" rel="noreferrer noopener" class="sLink">${esc(text)} ↗</a>`;
  const ref = (g) => url(source(g), g.plan?.credit || 'Steam 商店');
  const workshop = (k) => 'https://steamcommunity.com/sharedfiles/filedetails/?id=' + k.slice(3);
  const workshopList = (g) => (my(g)?.mods || []).filter((m) => m.key.startsWith('ws:'));
  const cmd = (action, text, symbol = '', cls = 'btn', value = '', attr = '') =>
    `<button type="button" class="${cls}" data-team="${action}" data-key="${esc(value)}" ${attr}>${symbol ? icon(symbol) : ''}${text}</button>`;
  const launchBtn = (g, txt = '开始游戏', cls = 'btn primary') =>
    `<button class="${cls}" data-launch="${g.id}">${icon('play')}${txt}</button>`;
  const mark = (text, kind = '') => `<span class="sMark ${kind}">${esc(text)}</span>`;
  const errorBox = '<div role="alert" id="sError" hidden></div>';
  const status = (msg, ok = false) => {
    const el = $('#sError');
    if (el && modal.open) {
      el.hidden = false;
      el.className = ok ? 'ok' : '';
      el.textContent = msg;
      el.scrollIntoView({ block: 'nearest' });
    } else toast(msg);
  };
  function pop(title, body, actions = '', wide = false) {
    dialog(
      `<section data-squad class="dialoginner sModal ${wide ? 'sWide' : ''}"><h2 id="modalTitle">${esc(title)}</h2>${body}${errorBox}${actions ? '<div class="actions sActions">' + actions + '</div>' : ''}</section>`,
    );
  }
  function summary(g) {
    const p = g.plan || {};
    const texts = [
      p.online ? '在线 ' + nr(p.online) : '',
      p.local ? '同屏 ' + nr(p.local) : '',
      costs[p.cost] || '',
    ].filter(Boolean);
    return `<div class="sSummary"><p>${esc(texts.join('　·　') || '联机人数待核对')}　${ref(g)}</p>${p.note ? '<p>' + esc(p.note) + '</p>' : ''}${cmd('inspect', '好友联机与模组检查', 'people', 'sLink', g.id)}</div>`;
  }
  const request = (action, params = {}) =>
    api('team', { action, rev: data.rev, stamp: session?.roster?.stamp, ...params });
  async function init() {
    const r = data.rev;
    if (rev === r && session) return true;
    if (loading === r) return false;
    loading = r;
    problem = '';
    try {
      const result = await request('view');
      if (data.rev !== r) return false;
      session = result;
      rev = r;
      picked = '';
      rolled.clear();
      size = Math.max(2, 1 + roster().active.length);
      return true;
    } catch (e) {
      if (data.rev === r) problem = e.message;
      return false;
    } finally {
      if (loading === r) loading = '';
    }
  }
  async function save(action, params) {
    const r = data.rev,
      updated = await request(action, params);
    if (r !== data.rev) return false;
    session.roster = updated;
    rolled.clear();
    picked = '';
    return true;
  }
  function where(g) {
    const options = [];
    if (g.plan.online || has(g, 'online') || extra(g) || !has(g, 'local')) options.push('online');
    if (has(g, 'remote') && has(g, 'local')) options.push('remote');
    if (has(g, 'local')) options.push('local');
    return options;
  }
  function route(g, wanted = mode) {
    const options = where(g);
    if (options.includes(wanted)) return wanted;
    return options.find((p) => matches(range(g, p), totalPeople())) || options[0];
  }
  const { compare, pending } = SquadCheck;
  function evaluate(g, place = route(g)) {
    const list = partyMembers(),
      r = range(g, place),
      n = totalPeople(),
      fit = matches(r, n);
    const guest = n - list.length - 1,
      h = my(g),
      same = place !== 'online';
    const rows = list.map((m) => {
      const item = records(m, g.id);
      return { m, item, check: compare(h, item) };
    });
    const need = rows.filter((t) => t.item?.state === 'owned'),
      unknown = guest + rows.filter((t) => !t.item).length;
    const common = !!h && !unknown,
      installed = common && !need.length;
    const diffs = same ? [] : rows.filter((t) => t.check.diff || t.check.build);
    const incomplete = h?.partial || rows.some((t) => t.check.uncertain),
      upd = pending(h) || (!same && rows.some((t) => t.check.updated));
    const diff = !!diffs.length;
    const ready = installed && !diff && !upd && !incomplete;
    const cost = g.plan.cost,
      quick = ['free', 'pass', 'demo'].includes(cost);
    let state = '',
      tone = '',
      priority = 0;
    if (!h) {
      state = '本机待刷新';
      tone = 'amber';
      priority = -5;
    } else if (!r) {
      state = cost === 'event' ? '限时活动' : '人数待确认';
      priority = -4;
    } else if (!fit) {
      state = '人数不符';
      priority = -6;
    } else if (same) {
      state = upd ? '房主待更新' : '只需房主安装';
      tone = upd ? 'amber' : 'lime';
      priority = 7;
    } else if (ready) {
      state = '已核对';
      tone = 'lime';
      priority = 10;
    } else if (diff) {
      state = '版本有差异';
      tone = 'amber';
      priority = 4;
    } else if (upd) {
      state = h.workshopUpdate && !h.update ? '工坊待更新' : '有待更新';
      tone = 'amber';
      priority = 4;
    } else if (installed) {
      state = '已装好 · 待核对';
      tone = 'blue';
      priority = 8;
    } else if (common) {
      state = need.length + ' 人未装';
      tone = 'blue';
      priority = 6;
    } else if (quick) {
      state = costs[cost];
      tone = 'blue';
      priority = 3;
    } else if (!list.length) {
      state = '人数符合';
      tone = 'lime';
      priority = 2;
    } else {
      state = unknown + ' 人待确认';
      priority = 1;
    }
    const scoreT = score(g) + (starred(g) ? 2 : 0) - (ignored(g) ? 50 : 0);
    return {
      g,
      h,
      r,
      n,
      fit,
      same,
      place,
      guest,
      rows,
      unknown,
      need,
      common,
      installed,
      diff,
      diffs,
      upd,
      ready,
      quick,
      state,
      tone,
      rank: (list.length || mode === 'all' ? priority * 30 : fit ? 0 : -100) + scoreT,
    };
  }
  function visible() {
    const q = norm(search.value),
      n = totalPeople();
    return mp()
      .filter((g) => {
        if (q && !norm(g.name + g.english + g.id + g.plan.route + g.genres.join('')).includes(q))
          return false;
        if (mode !== 'all' && !where(g).includes(mode)) return false;
        if (
          (category === 'stars' && !starred(g)) ||
          (category === 'mods' && !my(g)?.mods?.length) ||
          (category === 'guides' && !resources(g))
        )
          return false;
        if (['coop', 'versus'].includes(category) && !has(g, category)) return false;
        if (category === 'coop' && g.plan.coopMax && n > g.plan.coopMax) return false;
        if (category === 'versus' && g.plan.versusCount && n !== g.plan.versusCount) return false;
        return true;
      })
      .map((g) => evaluate(g))
      .filter((e) => {
        if (mode !== 'all' && !q && (!e.fit || (e.g.plan.cost === 'event' && !extra(e.g)))) return false;
        return (
          flag === 'all' ||
          (flag === 'ready' && e.installed) ||
          (flag === 'own' && e.common) ||
          (flag === 'diff' && e.diff) ||
          (flag === 'todo' && !e.ready && !e.same) ||
          (flag === 'easy' && e.quick)
        );
      })
      .sort((a, b) =>
        sortKey === 'name'
          ? a.g.name.localeCompare(b.g.name, 'zh-CN')
          : sortKey === 'last'
            ? b.g.last - a.g.last
            : b.rank - a.rank,
      );
  }
  function badge(m, i) {
    const active = roster().active.includes(m.uid);
    return `<div class="sPerson ${active ? 'selected' : ''}"><button data-team="toggle" data-key="${m.uid}" aria-pressed="${active}" title="${esc(nick(m))}"><b class="sAvatar c${i % 5}">${esc([...nick(m)][0])}</b><span>${esc(nick(m))}</span>${active ? icon('check') : ''}</button>${cmd('edit', '', 'edit', 'sEdit', m.uid, 'aria-label="编辑好友" title="编辑好友"')}</div>`;
  }
  function panel(rows) {
    const n = totalPeople(),
      num = roster().active.length,
      all = roster().members,
      len = all.length;
    const anon = n - 1 - num;
    return `<aside class="panel sCrew"><div class="sBetween"><h2>一起玩的人 <span>${n}</span></h2>${cmd('add', '添加好友', 'add', 'sLink')}</div>
   <div class="sPeople"><div class="sHost"><b class="sAvatar">我</b>房主</div>${all.map(badge).join('')}${!len ? cmd('add', '添加好友清单', 'add', 'sEmptyPerson') : ''}</div>
   <div class="sBetween sCount"><span>总人数 <small>含自己</small></span><div class="sStepper">${cmd('minus', '', 'minus', '', '', 'aria-label="减少人数" ' + (n <= Math.max(2, 1 + num) ? 'disabled' : ''))}<input id="sSize" aria-label="组队总人数" type="number" min="${Math.max(2, 1 + num)}" max="100" value="${n}">${cmd('plus', '', 'add', '', '', 'aria-label="增加人数" ' + (n >= 100 ? 'disabled' : ''))}</div></div>
   <p class="sHint">${!len ? '先按人数挑游戏，添加好友后可核对共同游戏和模组。' : anon ? '还有 ' + anon + ' 位没选清单，暂时只算人数。' : '点昵称切换参加状态，点铅笔更新清单。'}</p>
   <div class="sCrewFoot">${cmd('blank', '生成好友填表', 'share', 'btn') + cmd('import', '导入清单', 'import', 'btn')}</div>
  </aside>`;
  }
  function hero(e) {
    if (!e)
      return `<div class="panel sNothing">${icon('game')}<h2>还没有合适的推荐</h2><p>可切换到全部玩法，或调整人数与筛选。</p>${cmd('reset', '看全部游戏', 'stack', 'btn')}</div>`;
    const { g, r, place } = e;
    return `<article class="hero sHero"> <div class="sBetween"><span class="eyebrow">${icon('people')}${e.n} 人推荐</span>${cmd('shuffle', '换一款', 'shuffle', 'btn ghost')}</div>
   ${image(g, 'hero')}<div class="heroContent"><h1 class="${g.name.length > 15 ? 'long' : ''}">${esc(g.name)}</h1>
   <div class="meta"><span>${icon(place)}${modesT[place]}</span><span>${icon('people')}${nr(r)}</span><span>${esc(g.plan.route || e.state)}</span>${e.rows.length ? '<span>' + esc(e.state) + '</span>' : ''}</div>
   <div class="actions">${cmd('inspect', '联机准备', 'sliders', 'btn primary', g.id)}${cmd('invite', '复制邀请', 'copy', 'btn ghost', g.id)}${launchBtn(g, '启动', 'btn ghost')}</div></div>
  </article>`;
  }
  function reasons(e) {
    if (!e.fit)
      return e.r
        ? '此玩法可容纳 ' + nr(e.r)
        : e.g.plan.cost === 'event'
          ? '先查活动开放情况'
          : '可手动设置人数';
    if (e.same) return e.place === 'local' ? '共用一台电脑' : '由房主发起串流';
    if (e.diffs.length) return e.diffs.map((t) => nick(t.m)).join('、') + ' 需核对';
    if (!e.rows.length)
      return e.h?.update
        ? '本机游戏待更新'
        : e.h?.workshopUpdate
          ? '请检查 Steam 下载'
          : e.g.plan.cost === 'pass'
            ? '一人有完整版即可'
            : e.quick
              ? '好友需下载'
              : '尚未选择好友清单';
    if (e.need.length) return e.need.map((t) => nick(t.m)).join('、') + ' 未安装';
    if (e.ready) return '所查版本无差异';
    if (e.installed) return '还需确认具体版本';
    return '已知拥有 ' + (e.n - e.unknown) + ' / ' + e.n + ' 人';
  }
  function row(e) {
    const { g, r, place, h } = e;
    const n = h?.mods?.length || 0,
      ws = workshopList(g).length;
    const list = n
      ? [n - ws ? n - ws + ' 项模组与组件' : '', ws ? ws + ' 项工坊' : ''].filter(Boolean).join(' · ')
      : '查看联机说明';
    return `<article class="sRow" data-game="${g.id}">
    <button class="sName" data-team="inspect" data-key="${g.id}"><div class="sThumb">${image(g, 'banner')}</div><div><b>${esc(g.name)}</b><small>${esc(g.plan.route || modesT[place])}</small></div></button>
    <div class="sCapacity"><b>${nr(r)}</b><small>${extra(g, place) ? '自定义' : modesT[place]}</small></div>
    <div class="sState">${mark(e.state, e.tone)}<small title="${esc(reasons(e))}">${esc(reasons(e))}</small></div>
    <button class="sFiles" data-team="inspect" data-key="${g.id}">${icon(n ? 'stack' : 'book')}<span>${esc(list)}${resources(g) ? '<small>可附作者链接</small>' : ''}</span></button>
    <div class="sRowActs">${cmd('pack', '', 'box', 'icon', g.id, 'title="生成联机包" aria-label="生成联机包"')}${cmd('inspect', '联机准备', '', 'btn', g.id)}</div>
  </article>`;
  }
  function renderTeam() {
    if (rev !== data.rev || !session) {
      if (loading === data.rev) return;
      main.innerHTML = '<div class="empty">正在核对游戏版本和已安装的模组…</div>';
      init().then((ok) => {
        if (page !== 'team') return;
        if (ok) renderTeam();
        else if (problem)
          main.innerHTML =
            '<div class="empty">' + esc(problem) + '<br>' + cmd('retry', '重试', 'refresh') + '</div>';
      });
      return;
    }
    const list = visible(),
      pool = list.filter((e) => e.fit && e.h && !ignored(e.g));
    if (!pool.some((e) => e.g.id === picked)) picked = pool[0]?.g.id || '';
    const current = pool.find((e) => e.g.id === picked);
    const common = list.filter((e) => e.common).length,
      installed = list.filter((e) => e.installed).length;
    main.innerHTML = `<section data-squad class="sMain"><div class="sTitle sBetween"><div><h1>好友联机</h1><p>本机 ${mp().length} 款多人游戏<span>·</span>${roster().active.length ? '已选 ' + roster().active.length + ' 位好友' : '共 ' + roster().members.length + ' 位好友'}</p></div>
  <div class="sQuick">${cmd('catalog', '适配清单', 'book', 'slim') + cmd('folder', '分享文件夹', 'folder', 'slim') + (data.demo ? cmd('example', '试试三人核对', 'people', 'btn primary', '3527290') : cmd('self', '导出我的清单', 'share', 'btn'))}</div></div>
  <div class="sBoard">${panel(list)}${hero(current)}</div>
  <div class="sFilters"><div class="sTabs">${Object.entries(modesT)
    .map(([k, v]) =>
      cmd('mode', v, k === 'all' ? 'stack' : k, '', k, 'aria-pressed="' + (mode === k) + '"'),
    )
    .join(
      '',
    )}</div><div class="sSort">${select('sType', types, category, '联机玩法') + select('sFlag', flags, flag, '好友状态') + select('sOrder', { best: '推荐优先', last: '最近玩过', name: '游戏名称' }, sortKey, '联机排序')}</div></div>
  <div class="sBetween sTotals"><span>共 <b>${list.length}</b> 款${roster().active.length && totalPeople() === roster().active.length + 1 ? '　·　共同拥有 ' + common + ' 款　·　全员装好 ' + installed + ' 款' : mode !== 'all' && !search.value ? '　·　按 ' + totalPeople() + ' 人筛选' : '　·　含人数待核对的游戏'}</span>${cmd('help', '匹配说明', 'help', 'slim')}</div>
  <div class="sList">${list.map(row).join('') || '<div class="empty">没有符合条件的游戏。<br>' + cmd('reset', '重置筛选', 'refresh', 'btn') + '</div>'}</div></section>`;
  }

  const field = (label, id, text = '', placeholder = '好友昵称') =>
    `<label class="sField"><span>${esc(label)}</span><input id="${id}" class="sText" autocomplete="off" maxlength="24" value="${esc(text)}" placeholder="${esc(placeholder)}"></label>`;
  const instructions = `<ol class="sSteps"><li>生成一张离线填表，自己发给朋友。</li><li>朋友打开后选择 Steam 库，或直接勾选游戏。</li><li>拿到好友的 JSON 文件或联机码，在这里导入。</li></ol>`;
  function add() {
    pop(
      '添加好友',
      instructions +
        `<div class="sOptions">
  ${cmd('blank', '<span>生成好友填表<small>朋友无需安装游匣，也无需登录</small></span>', 'share', 'sOption')}
  ${cmd('import', '<span>导入清单或联机码<small>预览后再保存到本机</small></span>', 'import', 'sOption')}
  ${cmd('manual', '<span>手动添加好友<small>只需昵称和已知的游戏</small></span>', 'edit', 'sOption')}</div>`,
    );
  }
  function importForm(uid = '') {
    const target = getMember(uid);
    pop(
      target ? '更新 ' + nick(target) + ' 的清单' : '导入好友清单',
      `<p>选择好友发来的 JSON，或在下方粘贴联机码。${target ? '默认仅更新本次游戏，预览时可改为整份替换。' : '导入前可以改昵称和游戏状态。'}</p>
   <label class="sFile">${icon('import')}<b>选择 JSON 文件</b><input type="file" id="sFile" accept=".json,application/json" data-uid="${uid}"></label>
   <textarea id="sPaste" class="sText" rows="4" maxlength="2900000" aria-label="粘贴联机码" placeholder="粘贴以 YX1. 开头的联机码，或完整的 JSON 内容"></textarea>`,
      cmd('read', '预览清单', 'check', 'btn primary', uid) +
        cmd('manual', '手动填写', 'edit', 'btn', uid),
    );
  }
  async function parseCard(value, uid) {
    const origin = $('#sPaste');
    if (!origin || !modal.open) return;
    try {
      let text = value.trim();
      if (text.startsWith('YX1.')) {
        const binary = atob(text.slice(4).replace(/\s/g, ''));
        text = new TextDecoder('utf-8', { fatal: true }).decode(
          Uint8Array.from(binary, (c) => c.charCodeAt(0)),
        );
      }
      if (new Blob([text]).size > 1950000) throw Error('清单过大，请让朋友精简后再试。');
      const checksum = await request('check', { card: JSON.parse(text) });
      if (!modal.open || $('#sPaste') !== origin) return;
      editor(uid, checksum);
    } catch (e) {
      if (!modal.open || $('#sPaste') !== origin) return;
      status(
        e instanceof SyntaxError || e instanceof DOMException || e instanceof TypeError
          ? '这段内容无法识别。请使用好友导出的 JSON 或完整联机码。'
          : e.message,
      );
    }
  }
  function footprint(item) {
    const build = item.build ? '构建 ' + item.build : '构建号未知';
    const mods = item.mods ? item.mods.length + ' 项模组与工坊' : '未附模组清单';
    return build + ' · ' + mods + (item.partial ? '（未读全）' : '');
  }
  function rowHint(id, item) {
    const before = draft.before.get(id);
    const change = draft.updating
      ? !item ? (before ? '将移除旧记录' : '未列入清单')
        : !before ? '新增' : item === before ? '保留旧记录' : '更新'
      : '';
    const detail = item?.state === 'installed' ? footprint(item) : item ? '拥有但未安装' : '';
    return [change, detail].filter(Boolean).join(' · ') || '未列入清单';
  }
  const fieldRow = (g) => {
    const id = g.id, item = SquadDraft.resolve(draft, id);
    const prior = draft.before.has(id);
    const choices = { '': prior && draft.updating ? '未列出（移除）' : '未列出', installed: '已安装', owned: '有，未装' };
    if (prior && (draft.incoming.has(id) || draft.changes.get(id) === 'keep')) choices.keep = '保留旧记录';
    const v = draft.changes.get(id) === 'keep' ? 'keep' : item?.state || '';
    const hint = item || prior || draft.incoming.has(id)
      ? rowHint(id, item)
      : g.english === g.name ? 'App ' + id : g.english;
    return `<div class="sPickRow" data-pick="${id}"><span><b>${esc(g.name)}</b><small>${esc(hint)}</small></span>${select('sel' + id, choices, v, esc(g.name))}</div>`;
  };
  function updateScope(old, incoming) {
    return `<fieldset class="sScope">
      <legend>更新「${esc(nick(old))}」 · 本次收到 ${incoming.games.length} 款</legend>
      ${nick(old) === incoming.name ? '' : '<p class="sFine">这份回执署名「' + esc(incoming.name) + '」，请确认是同一位好友。</p>'}
      <div class="sScopeChoices">
        <label class="sCheck"><input type="radio" id="sMerge" name="sScope" autocomplete="off" checked>仅更新本次游戏</label>
        <label class="sCheck"><input type="radio" id="sReplaceAll" name="sScope" autocomplete="off">整份替换</label>
      </div>
      <p class="sFine" id="sScopeHelp"></p>
      <p class="sFine">同款游戏按新回执更新，未附的旧版本和模组信息会清除。可改选「保留旧记录」。手动选择「未列出」会移除该游戏。</p>
      <div id="sImpact" aria-live="polite"></div>
    </fieldset>`;
  }
  function editor(uid = '', incoming = null, changes = undefined) {
    const old = getMember(uid);
    if (uid && !old) throw Error('找不到这位好友，请刷新后重试。');
    draft = {
      uid, rev: data.rev, stamp: roster().stamp,
      ...SquadDraft.create(old?.card, incoming, changes),
    };
    const indexed = new Map(mp().map((g) => [g.id, g]));
    // Include uninstalled games so every retained or removed entry can be inspected.
    const ids = new Set([...draft.incoming.keys(), ...draft.before.keys(), ...indexed.keys()]);
    const waiting = [...ids].map((id) => indexed.get(id) || ({
      id, name: session.catalog[id]?.title || 'App ' + id, english: '本机未安装',
    }));
    const label = draft.updating ? '核对更新范围' : old ? '编辑好友' : incoming ? '核对好友清单' : '手动添加好友';
    const name = old ? nick(old) : incoming?.name || '';
    const duplicate =
      !old && incoming && roster().members.find((m) => nick(m).toLowerCase() === name.toLowerCase());
    pop(
      label,
      `${draft.updating ? updateScope(old, incoming) : '<p>没勾的游戏记作未知。手动添加的游戏没有版本信息。</p>'}
   ${duplicate ? '<div class="sWarn">已有同名好友。' + cmd('replace', '更新这位好友的清单', 'refresh', 'sLink', duplicate.uid) + '，或换个昵称另存。</div>' : ''}
   ${field('好友昵称', 'sNick', name)}
   <div class="sBetween sPickHead"><input class="sText" id="sFind" type="search" aria-label="搜索清单" placeholder="搜游戏名或编号"><span id="sSelected"></span></div>
   <div class="sPickList sEditList">${waiting.map(fieldRow).join('')}<div class="sZero" hidden>无匹配游戏</div></div>`,
      cmd('commit', old ? '保存修改' : '保存并加入队伍', 'check', 'btn primary') +
        (draft.updating ? cmd('edit', '放弃更新', '', 'btn', uid) : old
          ? cmd('import', '导入更新', 'import', 'btn', uid) +
            cmd('remove', '移除好友', '', 'sDanger', uid)
          : cmd('add', '返回', '', 'btn')),
      true,
    );
    pickStats();
    if (!name) $('#sNick')?.focus({ preventScroll: true });
  }
  function pickStats() {
    if (!$('#sSelected')) return;
    if (!$('#sNick')) {
      $('#sSelected').textContent = '已选 ' + modal.querySelectorAll('[data-choose]:checked').length + ' 款';
      return;
    }
    const result = SquadDraft.preview(draft);
    const items = [...result.items.values()];
    $('#sSelected').textContent =
      `共 ${items.length} 款 · 装好 ${items.filter((e) => e.state === 'installed').length} 款`;
    if (draft.updating) {
      $('#sScopeHelp').textContent = draft.replace
        ? '未出现在本次回执中的旧游戏将移除。手动选择的游戏状态优先。'
        : '未出现在本次回执中的游戏会保留，旧记录可能已过时。';
      const impact = $('#sImpact');
      impact.textContent = `保留 ${result.kept} 款 · 更新 ${result.updated} 款 · 新增 ${result.added} 款 · 移除 ${result.removed} 款`;
      impact.classList.toggle('removing', result.removed > 0);
    }
    const error = $('#sError');
    error.hidden = !(result.error && (draft.updating || items.length));
    error.textContent = result.error;
  }
  function switchScope(replace) {
    draft.replace = replace;
    // Only untouched games omitted by the sender change when switching scopes.
    for (const row of modal.querySelectorAll('.sEditList [data-pick]')) {
      const id = row.dataset.pick;
      if (!draft.before.has(id) || draft.incoming.has(id) || draft.changes.has(id)) continue;
      const item = SquadDraft.resolve(draft, id);
      row.querySelector('select').value = item?.state || '';
      row.querySelector('small').textContent = rowHint(id, item);
    }
    pickStats();
    filterPick();
  }
  function filterPick() {
    const q = norm($('#sFind').value);
    let count = 0;
    for (const el of modal.querySelectorAll('[data-pick]')) {
      el.hidden = !norm(
        el.dataset.pick + el.querySelector('span').textContent + (byId(el.dataset.pick)?.english || ''),
      ).includes(q);
      if (!el.hidden) count++;
    }
    if ($('.sZero')) $('.sZero').hidden = !!count;
  }
  function shareDialog(type) {
    exportType = type;
    const blank = type === 'blank';
    const choices = mp()
      .map(
        (g) =>
          `<label class="sPickRow" data-pick="${g.id}"><input type="checkbox" data-choose="${g.id}" checked><span>${esc(g.name)}<small>${blank ? esc(g.english) : '构建 ' + esc(my(g)?.build || '未知') + ' · ' + (my(g)?.mods?.length || 0) + ' 项'}</small></span></label>`,
      )
      .join('');
    pop(
      blank ? '生成好友填表' : '导出我的联机清单',
      `<p>${blank ? '生成一个独立 HTML 文件，发给朋友用 Edge 或 Chrome 打开。只列出勾选的游戏名称和编号，朋友也可以手动填写。' : '只导出你勾选的已安装游戏、构建号和更新标记，不含账号、时长和路径。'}</p>
   ${blank ? '' : field('分享用昵称', 'sMyName', '', '对方能认出你的称呼') + '<label class="sCheck"><input type="checkbox" id="sInclude">附上已识别的模组版本、文件指纹和工坊编号</label>'}
   <div class="sBetween sPickHead"><input id="sFind" type="search" class="sText" aria-label="搜索要分享的游戏" placeholder="搜索游戏"><span id="sSelected"></span></div>
   <div class="sPickList">${choices}<div class="sZero" hidden>无匹配游戏</div></div>
   <div class="sBetween sMini">${cmd('selectAll', '全选当前结果', 'check', 'sLink') + cmd('clearAll', '取消当前选择', '', 'slim')}</div>`,
      cmd('share', blank ? '生成离线填表' : '导出 JSON', 'share', 'btn primary') +
        cmd('folder', '打开分享文件夹', 'folder', 'btn'),
      true,
    );
    pickStats();
  }
  function success(info, kind) {
    const help = {
      blank:
        '把这个 HTML 发给朋友。让他用电脑浏览器打开，选择 Steam 库或手动填写后，把 JSON 或联机码发回给你。',
      pack: '把这个 ZIP 发给朋友。请对方全部解压后打开「先看这里.html」。包内不会携带任何模组程序。',
      self: '把这个 JSON 发给使用游匣的朋友，他可以在「好友联机」里导入。',
    };
    pop(
      '已保存到联机分享',
      `<div class="sSaved">${icon('check')}<b>${esc(info.file)}</b><small>${unit(info.size / 1024)} KB</small></div><p>${help[kind]}文件只保存在本机，没有发送给任何人。</p>`,
      cmd('folder', '打开分享文件夹', 'folder', 'btn primary') +
        (kind === 'blank' ? cmd('import', '导入好友回执', 'import', 'btn') : '') +
        '<button class="btn" data-close>完成</button>',
    );
  }

  let detailMode = '',
    another = '',
    difOnly = false;
  function choosePlace(g) {
    return where(g).includes(detailMode) ? detailMode : route(g);
  }
  function guidance(e) {
    if (e.place === 'remote')
      return '房主启动游戏，在 Steam 好友列表邀请「远程同乐」，再从浮层给来宾分配输入设备。来宾无需安装本体。';
    if (e.place === 'local') return '大家使用同一台电脑。准备好输入设备，再从游戏内加入。';
    return e.g.plan.note || '先确认具体玩法和人数，房主创建多人房间，再通过游戏大厅或 Steam 邀请好友。';
  }
  function overview(e) {
    const { g, r, n, place } = e;
    return `<div class="sGameInfo"><div class="sThumb">${image(g, 'banner')}</div>
   <div><b>${esc(g.plan.route || '联机玩法')}</b><small>${nr(r)}${extra(g, place) ? ' · 自定义' : ''}　·　当前 ${n} 人</small></div>
   ${select('sDetailMode', Object.fromEntries(where(g).map((p) => [p, modesT[p]])), place, '联机方式')}</div>
   ${!e.fit ? '<div class="sWarn">' + (r ? '当前队伍超出这个玩法的建议范围，请换玩法或调整人数。' : '人数需要在游戏内确认，暂未加入按人数推荐。') + '</div>' : ''}
   <p>${esc(guidance(e))}</p>`;
  }
  function versionLabel(i) {
    return !i
      ? '未列出'
      : i.state === 'owned'
        ? '有，未安装'
        : (i.build ? '构建 ' + i.build : '已装 · 版本未知') +
          (i.update ? ' · 待更新' : '') +
          (i.workshopUpdate ? ' · 工坊待更新' : '');
  }
  function verdict(e, t) {
    const c = t.check;
    if (!t.item) return mark('未知');
    if (t.item.state === 'owned') return mark('未安装');
    if (c.diff || c.build)
      return mark(
        [c.build ? '构建不同' : '', c.diff ? c.diff + ' 项差异' : ''].filter(Boolean).join(' · '),
        'amber',
      );
    if (c.updated)
      return mark(pending(t.item) ? '待更新' : '房主待更新', 'amber');
    if (c.uncertain) return mark('信息不全', 'blue');
    return mark('未见差异', 'lime');
  }
  function describe(m) {
    return m
      ? (m.v || '') +
          (m.hash ? (m.v ? ' · ' : '') + m.hash.slice(0, 10) : '') +
          (m.update ? ' · 待更新' : '') || '版本未知'
      : '未检出';
  }
  function comparison(e) {
    const h = e.h;
    if (!h) return '<div class="sWarn">未读到本机安装记录，请先刷新。</div>';
    const list = e.rows.filter((t) => t.item?.state === 'installed');
    const p = list.find((t) => t.m.uid === another) || list[0];
    const f = p?.item;
    const { items, diff, same, unknown } = compare(h, f, true);
    const order = { diff: 0, unknown: 1, same: 2 };
    const rows = [];
    for (const { key, a, b, kind, status } of items.sort((x, y) => order[x.kind] - order[y.kind])) {
      if (f?.mods && difOnly && kind === 'same') continue;
      const item = a || b, group = key.split(':')[0];
      const name = group === 'ws' ? url(workshop(key), item.name) : esc(item.name);
      const tone = kind === 'same' ? 'lime' : kind === 'diff' || status === '待更新' ? 'amber' : 'blue';
      rows.push(`<div class="sMod"><div><b>${name}</b><small>${modKinds[group] || '模组'}${group === 'ws' && !item.name.includes('#') ? ' #' + key.slice(3) : ''}</small></div>
   <div class="sVersions"><span title="${esc(a?.hash)}">我　${esc(!a && h.partial ? '未读全' : describe(a))}</span>${f?.mods ? '<span title="' + esc(b?.hash) + '">对方　' + esc(!b && f.partial ? '未读全' : describe(b)) + '</span>' : ''}</div>
   ${f?.mods ? mark(status, tone) : a?.update ? mark('待更新', 'amber') : ''}</div>`);
    }
    const note = !items.length
      ? '已读取的常见目录中未检出模组或工坊项目。'
      : '没有待核对的模组条目。';
    const opts = Object.fromEntries(list.map((t) => [t.m.uid, nick(t.m)]));
    return `<div class="sBetween sSub"><h3>模组与工坊 <span>${items.length}</span></h3>${list.length ? select('sAgainst', opts, p.m.uid, '对比好友') : ''}</div>
    ${h.workshopUpdate || f?.workshopUpdate ? '<div class="sWarn">' + (h.workshopUpdate && f?.workshopUpdate ? '双方' : h.workshopUpdate ? '本机' : '好友') + '的工坊有待更新项目。请在 Steam 下载页确认进度，更新后再核对。</div>' : ''}
    ${h.partial || f?.partial ? '<div class="sWarn">部分项目没有读全。未检出的内容请手动确认。</div>' : ''}
    ${f?.mods ? '<div class="sBetween sCheckLine"><span>' + diff + ' 项差异 · ' + unknown + ' 项待确认 · ' + same + ' 项相同</span><label class="sCheck"><input id="sDiff" type="checkbox" ' + (difOnly ? 'checked' : '') + '>只看待核对</label></div>' : '<p class="sFine">' + (f ? '该好友没有提供模组清单，当前只展示本机。' : '选中有安装记录的好友后，可以逐项对比。') + '</p>'}
    <div class="sMods" tabindex="0" role="region" aria-label="模组核对明细">${rows.join('') || '<p class="sFine">' + note + '</p>'}</div>
    <p class="sFine">仅核对文件指纹或版本号。版本相同的文件内容仍可能不同，检测到文件也不代表已启用。${workshopList(e.g).length ? '工坊清单可能包含旧地图，是否可用要在游戏里确认。' : ''}</p>`;
  }
  function exampleDialog(g, keep = false) {
    if (!data.demo || g?.id !== '3527290') return;
    if (!keep) {
      another = '';
      difOnly = false;
    }
    const top = keep ? modal.scrollTop : 0;
    const e = SquadCheck.example(g);
    const rows = e.rows.map(t =>
      `<div class="sPartyLine"><span>${esc(nick(t.m))}</span><span>${esc(versionLabel(t.item))}</span>${verdict(e, t)}</div>`,
    ).join('');
    pop(
      'PEAK · 三人核对示例',
      `<p id="sExample">松针的游戏和模组需要核对，山茶的清单没读全。切换下方队友，看看两种情况有什么区别。这里使用虚构数据，不会更改你的队伍。</p>
      <div class="sCheckPanel"><div class="sPartyLine"><span>我 · 房主</span><span>构建 ${e.h.build}</span>${mark('对照基准')}</div>${rows}</div>
      ${comparison(e)}`,
      cmd('examplePlan', '查看分工清单', 'book', 'btn primary', g.id),
      true,
    );
    modal.scrollTop = top;
  }
  function previewChecklist() {
    const e = $('#sPlan').hasAttribute('data-example')
      ? SquadCheck.example(byId('3527290'))
      : evaluate(byId(returnId), 'online');
    $('#sPlan').value = SquadCheck.checklist(e, {
      names: !!$('#sNames')?.checked,
      mods: !!$('#sLabels')?.checked,
      demo: data.demo,
    });
    $('#sError').hidden = true;
  }
  function plan(g, example = false) {
    pop(
      '分工清单',
      `<p>按当前队伍列出开局前要确认的事。默认用队友编号，不附模组名和文件指纹。复制前请核对下方内容。</p>
      <div class="sPlanOptions">
        <label class="sCheck"><input type="checkbox" id="sNames" autocomplete="off">附好友昵称</label>
        <label class="sCheck"><input type="checkbox" id="sLabels" autocomplete="off">附待核对的模组名</label>
      </div>
      <textarea class="sText" id="sPlan" aria-label="分工清单预览" rows="10" readonly ${example ? 'data-example' : ''}></textarea>
      <p class="sFine">只复制到剪贴板，不自动发送。模组名可能来自文件名。每位队友最多列出 12 项。</p>`,
      cmd('copyPlan', '复制清单', 'copy', 'btn primary') +
      (example ? cmd('backExample', '返回示例', '', 'btn', g.id) : cmd('backPlan', '返回联机准备', '', 'btn', g.id)),
      true,
    );
    previewChecklist();
  }
  async function copyPlan() {
    const el = $('#sPlan');
    try {
      await navigator.clipboard.writeText(el.value);
      if (el.isConnected) status('清单已复制，可以发给队友了。', true);
    } catch {
      if (!el.isConnected) return;
      el.select();
      status('无法直接写入剪贴板。请按 Ctrl+C 复制已选中的文字。');
    }
  }
  function inspect(g, keep = false) {
    const top = keep ? modal.scrollTop : 0;
    returnId = g.id;
    if (!keep) {
      detailMode = route(g);
      another = '';
      difOnly = false;
    }
    const e = evaluate(g, choosePlace(g));
    const people = e.rows
      .map(
        (t) =>
          `<div class="sPartyLine"><span>${esc(nick(t.m))}</span><span>${esc(versionLabel(t.item))}</span>${verdict(e, t)}</div>`,
      )
      .join('');
    const n = e.guest;
    pop(
      g.name,
      overview(e) +
        Mods.entry(g) +
        `<div class="sBetween sSources"><span>${ref(g)}　${e.place === 'remote' ? url('https://store.steampowered.com/remoteplay/', '远程同乐') : g.plan.modUrl ? url(g.plan.modUrl, '工坊说明') : ''}</span>${e.place === 'online' ? cmd('range', '调整人数范围', 'sliders', 'sLink', g.id) : ''}</div>
   <div class="sBetween sSub sPlanHead"><h3>联机准备 ${mark(e.state, e.tone)}</h3>${e.same ? '' : cmd('plan', '分工清单', 'book', 'sLink', g.id)}</div>
   <div class="sCheckPanel"><div class="sPartyLine"><span>我 · 房主</span><span>${esc(versionLabel(e.h))}</span>${mark(pending(e.h) ? '待更新' : e.h ? '本机已装' : '请刷新', pending(e.h) ? 'amber' : '')}</div>
   ${e.same ? '<div class="sPartyLine sNote">只需房主安装游戏和模组，来宾不需要逐项对照。</div>' : people + (n ? '<div class="sPartyLine sNote">' + n + ' 位同行好友还没有选清单。' + cmd('add', '添加好友', 'add', 'sLink') + '</div>' : '')}</div>
   ${e.same ? '' : comparison(e)}`,
      launchBtn(g) +
        cmd('invite', '复制邀请', 'copy', 'btn', g.id) +
        cmd('pack', '生成联机包', 'box', 'btn', g.id) +
        cmd('openGame', '游戏详情', '', 'slim', g.id),
      true,
    );
    modal.scrollTop = top;
  }
  function customize(g) {
    const r = range(g, 'online') || [2, 4];
    pop(
      '调整在线人数',
      `<p>只影响游匣「好友联机」里的 ${esc(g.name)}。比如已装扩员模组，可以在这里填实际可用人数。不会调整游戏设置。</p>
   <div class="sRange"><label>最少人数<input id="sMin" class="sText" type="number" min="2" max="100" value="${r[0]}"></label><label>最多人数<input id="sMax" class="sText" type="number" min="2" max="100" value="${r[1]}"></label></div>
   <p>原始建议　${nr(g.plan.online)}　${ref(g)}</p>`,
      cmd('applyRange', '保存', 'check', 'btn primary', g.id) +
        cmd('resetRange', '恢复默认', 'refresh', 'btn', g.id) +
        cmd('inspect', '返回', '', 'slim', g.id),
    );
  }
  function pack(g, keep = false) {
    if (!keep) detailMode = route(g);
    returnId = g.id;
    const e = evaluate(g, choosePlace(g)),
      ws = workshopList(g),
      guides = resources(g);
    pop(
      '生成联机包 · ' + g.name,
      overview(e) +
        `<div class="sSub"><h3>包含内容</h3></div>
   <div class="sBundle"><div>${icon('check')}<span>开房指南、Steam 链接和单款游戏回执${e.same ? '' : '，含房主游戏构建号和更新状态'}</span></div>
   ${e.same ? '<p class="sFine">仅房主需要安装，来宾包里只放参与说明和回执。</p>' : `<label class="sCheck"><input id="sListMods" type="checkbox">附房主模组版本和文件指纹摘要</label>`}</div>
   ${
     !e.same && ws.length
       ? `<div class="sBetween sSub"><h3>附带工坊链接 <span>${ws.length}</span></h3>${cmd('wsAll', '全选 / 取消', '', 'sLink')}</div>
    <div class="sPickList sWorkshop">${ws.map((w) => `<label class="sCheck"><input type="checkbox" data-ws="${w.key}">${esc(w.name)}${w.update ? ' · 待更新' : ''}</label>`).join('')}</div>`
       : ''
   }
   ${!e.same && guides ? '<label class="sCheck sKit"><input type="checkbox" id="sResources"><span><b>附上 ' + guides + ' 条模组推荐链接</b><small>只放原作者页面，不包含安装器。</small></span></label>' : ''}
   <p class="sFine">只生成 ZIP，不会从游戏目录复制程序、个人设置或存档，也不会自动发给好友。</p>`,
      cmd('makePack', '生成 ZIP', 'box', 'btn primary', g.id) +
        cmd('inspect', '返回联机准备', '', 'btn', g.id),
      true,
    );
  }
  async function invite(g, fromDetail) {
    const e = evaluate(g, fromDetail ? choosePlace(g) : route(g));
    const lines = [`来玩《${g.name}》吗？我们 ${e.n} 人，${modesT[e.place]}。`, guidance(e)];
    if (!e.fit) lines.push('人数和模式还得先确认一下。');
    if (!e.same) {
      if (e.diff || e.upd) lines.push('先核对一下游戏和模组版本。');
      lines.push('https://store.steampowered.com/app/' + g.id + '/');
    }
    if (e.place === 'remote') lines.push('https://store.steampowered.com/remoteplay/');
    const text = lines.join('\n');
    try {
      await navigator.clipboard.writeText(text);
      status('邀请已复制，发给好友即可。', true);
    } catch {
      pop(
        '复制邀请',
        '<p>请复制下面的文字发给朋友。</p><textarea id="sInvitation" class="sText" rows="6" readonly>' +
          esc(text) +
          '</textarea>',
        '<button class="btn primary" data-close>完成</button>',
      );
      $('#sInvitation').select();
    }
  }

  function catalog() {
    const entries = Object.entries(session.catalog).sort(
      ([a, x], [b, y]) =>
        Number(!!byId(b)) - Number(!!byId(a)) || x.title.localeCompare(y.title, 'zh-CN'),
    );
    const local = entries.filter(([id]) => byId(id)).length;
    pop(
      '游戏适配清单',
      `<p>内置 ${entries.length} 款玩法资料，本机命中 ${local} 款。新安装的游戏刷新即识别。未收录的多人游戏可在「全部玩法」里查看并设置在线人数。</p>
   <div class="sBetween sPickHead"><input class="sText" type="search" id="sFind" placeholder="搜索名称或 App ID" aria-label="搜索适配清单"><span>本机优先</span></div>
   <div class="sPickList sCatalog">${entries.map(([id, p]) => `<div data-pick="${id}" class="sPickRow"><span><b>${esc(p.title)}${byId(id) ? ' · 本机' : ''}</b><small>${esc([p.online ? '在线 ' + nr(p.online) : '', p.local ? '同屏 ' + nr(p.local) : '', p.route].filter(Boolean).join('　'))}</small></span>${byId(id) ? cmd('inspect', '查看', 'right', 'sLink', id) : url(p.url || 'https://store.steampowered.com/app/' + id + '/', p.credit || 'Steam 商店')}</div>`).join('')}<div class="sZero" hidden>没有匹配的游戏</div></div>
   <p class="sFine">人数按常用玩法整理，社区参考和自定义范围只作建议。联机包可附上模组原作者链接和工坊订阅页，不复制安装器。</p>`,
      cmd('help', '匹配说明', 'help', 'btn'),
      true,
    );
  }
  function help() {
    pop(
      '如何一起玩',
      instructions +
        `<h3>匹配依据</h3><p>共同拥有指每位参加者都已安装或手动标记拥有，房主按本机安装记录计。未列出的游戏算未知。清单只反映导出时的情况，不能证明当前许可或在线状态。</p>
  <p>总人数含你自己。只按人数选也可以，未选清单的同行者不计入共同拥有。选「全部玩法」可查看所有本机多人游戏，含人数不符或只在活动期间开放的游戏。搜索时也会显示人数不符的结果。</p>
  <p>在线模式通常需要各自安装。远程同乐和本地同屏只核对房主。${url('https://store.steampowered.com/remoteplay/', 'Steam 远程同乐')}</p>
  <h3>版本核对</h3><p>支持 Steam 构建号、工坊本地清单、BepInEx、SMAPI、MelonLoader 与常见的 UE 自定义 PAK 目录。按已装文件比对，无法核实实际加载、配置、旧地图兼容性或服务器状态。更新后房主点右上角刷新，朋友重新提交回执。</p>
  <p>「已核对」只表示所查项目未见差异。被排除的游戏仍在列表里，顶部推荐会略过它们。</p>
  <h3>分工清单</h3><p>在在线组队的「联机准备」点「分工清单」，按队员查看安装、更新和版本核对建议。队友编号按本页队伍顺序排列，可选附昵称和模组名。请先预览，再复制并自行发送。</p>`,
      cmd('blank', '生成好友填表', 'share', 'btn primary') + cmd('catalog', '适配清单', 'book', 'btn'),
      true,
    );
  }
  function refresh() {
    picked = '';
    rolled.clear();
    renderTeam();
  }
  function reset() {
    mode = 'all';
    flag = category = 'all';
    sortKey = 'best';
    search.value = '';
    refresh();
  }
  document.addEventListener('change', async (ev) => {
    const el = ev.target;
    if (!el.closest('[data-squad]')) return;
    try {
      if (el.id === 'sSize') {
        size = Math.min(100, Math.max(2, 1 + roster().active.length, Math.round(Number(el.value) || 2)));
        refresh();
        return;
      }
      if (el.id === 'sFile' && el.files[0]) {
        const file = el.files[0];
        if (file.size > 1950000) throw Error('文件太大，请选择 1.9 MB 以下的好友清单。');
        const contents = await file.text();
        if (el !== $('#sFile') || !modal.open || file !== el.files[0]) return;
        await parseCard(contents, el.dataset.uid);
        el.value = '';
        return;
      }
      if (el.id === 'sDetailMode') {
        detailMode = el.value;
        const g = byId(returnId);
        if ($('[data-team="makePack"]')) pack(g, true);
        else inspect(g, true);
        return;
      }
      if (el.id === 'sAgainst') {
        another = el.value;
        difOnly = false;
        if ($('#sExample')) exampleDialog(byId('3527290'), true);
        else inspect(byId(returnId), true);
        $('#sAgainst')?.focus({ preventScroll: true });
        return;
      }
      if (el.id === 'sDiff') {
        difOnly = el.checked;
        if ($('#sExample')) exampleDialog(byId('3527290'), true);
        else inspect(byId(returnId), true);
        $('#sDiff')?.focus({ preventScroll: true });
        return;
      }
      if (el.id === 'sNames' || el.id === 'sLabels') {
        previewChecklist();
        return;
      }
      if (el.hasAttribute('data-choose')) {
        pickStats();
        return;
      }
      if (el.name === 'sScope' && el.checked) {
        switchScope(el.id === 'sReplaceAll');
        return;
      }
      if (el.id.startsWith('sel') && el.closest('[data-pick]')) {
        const row = el.closest('[data-pick]'), id = row.dataset.pick;
        draft.changes.set(id, el.value);
        row.querySelector('small').textContent = rowHint(id, SquadDraft.resolve(draft, id));
        pickStats();
        return;
      }
      if (el.id === 'sType') category = el.value;
      else if (el.id === 'sFlag') flag = el.value;
      else if (el.id === 'sOrder') sortKey = el.value;
      else return;
      refresh();
      document.getElementById(el.id)?.focus({ preventScroll: true });
    } catch (e) {
      status(e.message);
    }
  });
  document.addEventListener('input', (ev) => {
    if (ev.target.id === 'sFind') filterPick();
  });
  document.addEventListener('click', async (ev) => {
    const b = ev.target.closest('[data-team]');
    if (!b || b.disabled || lock || !data) return;
    const { team: a, key: k } = b.dataset;
    const g = byId(k);
    lock = true;
    try {
      if (a === 'retry') {
        renderTeam();
        return;
      }
      if (rev !== data.rev || !session) {
        if (!(await init())) throw Error(problem || '正在读取本机版本，请稍候再试。');
        if (b.closest('dialog') && !modal.open) return;
      }
      switch (a) {
        case 'plus':
        case 'minus':
          size = Math.max(
            2,
            1 + roster().active.length,
            Math.min(100, totalPeople() + (a === 'plus' ? 1 : -1)),
          );
          refresh();
          break;
        case 'toggle': {
          const now = roster().active;
          const next = now.includes(k) ? now.filter((id) => id !== k) : now.concat(k);
          const prior = totalPeople(),
            guests = prior - now.length - 1;
          if (await save('select', { ids: next })) {
            size = Math.max(2, next.length + 1, prior - (next.length < now.length && !guests ? 1 : 0));
            refresh();
          }
          break;
        }
        case 'mode':
          mode = k;
          refresh();
          break;
        case 'reset':
          reset();
          break;
        case 'shuffle': {
          const pool = visible().filter((e) => e.h && e.fit && !ignored(e.g));
          if (pool.length <= 1) {
            toast('现在只有这一款符合推荐条件');
            break;
          }
          rolled.add(picked);
          let rest = pool.filter((e) => !rolled.has(e.g.id));
          if (!rest.length) {
            rolled.clear();
            rest = pool.filter((e) => e.g.id !== picked);
          }
          if (roster().active.length && rest.some((e) => e.ready || e.same))
            rest = rest.filter((e) => e.ready || e.same);
          picked = rest[Math.floor(Math.random() * rest.length)].g.id;
          renderTeam();
          break;
        }
        case 'add':
          add();
          break;
        case 'manual':
        case 'edit':
          editor(k);
          break;
        case 'import':
          importForm(k);
          break;
        case 'read':
          await parseCard($('#sPaste').value, k);
          break;
        case 'replace':
          editor(k, draft.source, draft.changes);
          break;
        case 'commit': {
          if (draft.rev !== data.rev || draft.stamp !== roster().stamp)
            throw Error('好友资料已变动，请重新打开编辑页后再保存。');
          const result = SquadDraft.preview(draft);
          if (result.error) throw Error(result.error);
          const card = {
            format: 'youxia-party-1',
            name: $('#sNick').value.trim(),
            games: [...result.items.values()],
          };
          const payload = { action: 'member', rev: draft.rev, stamp: draft.stamp, uid: draft.uid, card };
          if (new Blob([JSON.stringify(payload)]).size > 2097152)
            throw Error('合并后的资料超过 2 MB。请精简游戏或模组清单后再试，原记录未改动。');
          const update = !!draft.uid;
          if (await save('member', { uid: draft.uid, card })) {
            size = Math.max(size, 1 + roster().active.length);
            modal.close();
            if (page !== 'team') nav('team');
            else renderTeam();
            toast(update ? '已更新好友清单' : '已保存并选中这位好友');
          }
          break;
        }
        case 'remove':
          pop(
            '移除好友？',
            '<p>将从当前游匣档案中移除「' +
              esc(nick(getMember(k))) +
              '」的清单。不会影响 Steam 好友关系。</p>',
            cmd('edit', '取消', '', 'btn', k) + cmd('delete', '确认移除', '', 'btn sDanger', k),
          );
          break;
        case 'delete': {
          const active = roster().active;
          if (await save('remove', { uid: k })) {
            if (active.includes(k)) size = Math.max(2, size - 1);
            modal.close();
            render();
            toast('本机的好友清单已移除');
          }
          break;
        }
        case 'blank':
        case 'self':
          if (a === 'self' && data.demo) {
            toast('体验模式不能导出虚构的个人清单');
            break;
          }
          shareDialog(a);
          break;
        case 'selectAll':
        case 'clearAll':
          modal
            .querySelectorAll('[data-pick]:not([hidden]) [data-choose]')
            .forEach((el) => (el.checked = a === 'selectAll'));
          pickStats();
          break;
        case 'share': {
          const ids = [...modal.querySelectorAll('[data-choose]:checked')].map(
            (el) => el.dataset.choose,
          );
          const res = await request(exportType, {
            ids,
            name: $('#sMyName')?.value,
            includeMods: !!$('#sInclude')?.checked,
          });
          success(res, exportType);
          break;
        }
        case 'folder':
          await request('folder');
          break;
        case 'inspect':
          inspect(g);
          break;
        case 'openGame':
          details(g);
          break;
        case 'range':
          customize(g);
          break;
        case 'applyRange':
        case 'resetRange': {
          const value = a === 'resetRange' ? null : [Number($('#sMin').value), Number($('#sMax').value)];
          if (await save('range', { id: k, value })) {
            if (page === 'team') refresh();
            detailMode = 'online';
            inspect(g, true);
          }
          break;
        }
        case 'invite':
          await invite(g, !!b.closest('dialog'));
          break;
        case 'example':
        case 'backExample':
          exampleDialog(g, a === 'backExample');
          break;
        case 'examplePlan':
          if (data.demo && g?.id === '3527290') plan(g, true);
          break;
        case 'plan':
          plan(g);
          break;
        case 'copyPlan':
          await copyPlan();
          break;
        case 'backPlan':
          inspect(g, true);
          modal.querySelector('[data-team="plan"]')?.focus();
          break;
        case 'pack':
          pack(g, !!b.closest('dialog'));
          break;
        case 'wsAll': {
          const boxes = [...modal.querySelectorAll('[data-ws]')],
            v = !boxes.every((el) => el.checked);
          boxes.forEach((el) => (el.checked = v));
          break;
        }
        case 'makePack': {
          const options = {
            id: k,
            mode: choosePlace(g),
            size: totalPeople(),
            custom: !!extra(g, choosePlace(g)),
            resources: !!$('#sResources')?.checked,
            ws: [...modal.querySelectorAll('[data-ws]:checked')].map((el) => el.dataset.ws),
            includeMods: !!$('#sListMods')?.checked,
          };
          b.disabled = true;
          const res = await request('pack', options);
          success(res, 'pack');
          break;
        }
        case 'help':
          help();
          break;
        case 'catalog':
          catalog();
          break;
      }
    } catch (e) {
      status(e.message);
    } finally {
      lock = false;
      b.disabled = false;
    }
  });
  return { render: renderTeam, summary };
})();
