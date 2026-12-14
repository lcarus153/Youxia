'use strict';
const Mods = (() => {
  function reference(value) {
    const id = value.replace(/-\d+(?:\.\d+)+$/, '');
    return { id, version: value.slice(id.length + 1) };
  }
  // Visit children before their parents. Keep each declaration, even for a shared dependency.
  function plan(root, lookup) {
    const ordered = new Map();
    const visiting = new Set();
    function visit(m) {
      if (visiting.has(m.id)) throw new Error('目录出现循环依赖，请核对作者说明。');
      if (ordered.has(m.id)) return ordered.get(m.id);
      visiting.add(m.id);
      for (const raw of m.requires) {
        const { id, version } = reference(raw);
        const dep = lookup(id);
        if (!dep || !m.games.every((g) => dep.games.includes(g)))
          throw new Error('前置目录资料不完整，请核对作者说明。');
        const node = visit(dep);
        node.parents.push({ name: m.name, version });
        if (version && dep.version && version !== dep.version) node.differs = true;
      }
      visiting.delete(m.id);
      const result = { mod: m, parents: [], differs: false };
      ordered.set(m.id, result);
      return result;
    }
    visit(root);
    ordered.delete(root.id);
    return [...ordered.values()];
  }
  function evidence(m, items, demo) {
    if (demo) return { text: '示例库未扫描', kind: 'mSoft' };
    if (!items || !m.match) return { text: '暂无扫描记录', kind: 'mSoft' };
    const f = items.find((i) => i.key === m.match);
    if (!f) return { text: '未检出，需核对', kind: 'mSoft' };
    if (m.pluginHash && f.hash) {
      return m.pluginHash === f.hash
        ? { text: '插件指纹一致', kind: 'mOk', found: true }
        : { text: '插件指纹不同', kind: 'mWarn', found: true };
    }
    if (f.v) return { text: '本机标记 ' + f.v, kind: 'mSoft', found: true };
    return { text: '检测到同名组件', kind: 'mSoft', found: true };
  }
  if (typeof module === 'object' && module.exports) {
    module.exports = { plan, evidence };
    return;
  }
  Object.assign(glyph, {
    download: '<path d="M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4"/>',
    puzzle: '<path d="M4 4h6a3 3 0 1 1 6 0h4v6a3 3 0 1 0 0 6v4h-6a3 3 0 1 0-6 0H4v-5a3 3 0 1 1 0-6Z"/>',
    outside: '<path d="M13 4h7v7m0-7L9 15m1-10H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5"/>',
    chevron: '<path d="m9 6 6 6-6 6"/>',
    sparkle: '<path d="m10 4 2.8 6L19 13l-6.2 2.8L10 22l-3-6.2L1 13l6-3ZM19 1v6m-3-3h6"/>',
    shield: '<path d="M12 2 3 6v5q0 7 9 11 9-4 9-11V6l-9-4Zm-4 9 3 3 5-5"/>',
  });
  let cache = [],
    names = {},
    jobs = {},
    installed = {},
    rev = '',
    busy = '',
    game = '',
    filter = 'all',
    timer = 0,
    lastErr = '';
  const cat = (g) => cache.filter((k) => k.games.includes(g));
  const post = (action, values = {}) => api('mods', { action, ...values });
  const one = (id) => cache.find((a) => a.id === id);
  const gameName = (id) => byId(id)?.name || names[id] || id;
  const isBase = (m) => ['依赖库', '加载器'].includes(m.kind);
  const cardState = (m) => jobs[m.id]?.state;
  const pending = (s) => s === 'fetching' || s === 'queued';
  const active = () => Object.values(jobs).some((j) => pending(j.state));
  const humanSize = (n) =>
    n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB';
  const platform = (m) =>
    m.source.includes('thunderstore.io')
      ? 'Thunderstore'
      : m.source.includes('github.com')
        ? 'GitHub'
        : 'Nexus Mods';
  const localIds = () => games.map((i) => i.id).filter((id) => data.modGames.includes(id));
  const allIds = () => [...new Set([...localIds(), ...data.modGames])];
  // A package may serve several games. Keep one download job per package, but
  // match and display installation evidence separately for each game.
  function searchRows(query) {
    const matches = [];
    for (const mod of cache) {
      const project = norm([mod.name, mod.author, mod.kind, mod.description, mod.id].join(' '));
      for (const app of mod.games) {
        const title = norm([gameName(app), names[app] || '', app, byId(app)?.english || ''].join(' '));
        if (project.includes(query) || title.includes(query)) matches.push({ mod, app });
      }
    }
    return matches;
  }
  const workshop = (id) => `https://steamcommunity.com/app/${id}/workshop/`;
  const sourceLink = (url, title, cls = 'mSource') =>
    `<a target="_blank" class="${cls}" rel="noreferrer noopener" href="${esc(url)}">${esc(title)} ${icon('outside')}</a>`;
  let trail = [];
  const linkButton = (id, title = '模组推荐') =>
    `<button class="mJump" data-mgame="${id}">${icon('puzzle')} ${esc(title)} ${icon('chevron')}</button>`;
  function entry(g) {
    if (!data.modGames.includes(g.id) && !has(g, 'workshop')) return '';
    return `<div class="mEntry">${data.modGames.includes(g.id) ? linkButton(g.id, '查看模组推荐') : ''}${has(g, 'workshop') ? sourceLink(workshop(g.id), '打开创意工坊') : ''}</div>`;
  }
  function welcome() {
    return `<section class="empty mWelcome"><div class="mLogo">${icon('game')}</div><h1>还没找到本机游戏</h1><p>先打开 Steam，确认至少安装了一款游戏，再点重新读取。<br>没有安装 Steam 也可以用示例游戏库试试游匣。</p>
  <div class="actions"><button data-library="steam" class="btn primary">${icon('refresh')}重新读取</button><button class="btn" data-library="demo">体验示例库</button></div>
  <details><summary>Steam 装在其他目录？</summary><p>游匣会读取 Steam 登记的安装目录和其他库。也可启动时加上 <code>--steam "E:\\SteamLibrary"</code> 指定自己的库根目录，手动选择时不读取账号时长。</p></details></section>`;
  }
  function reset() {
    game = '';
    filter = 'all';
  }
  async function initialize() {
    const requested = data.rev;
    if (busy === requested) return;
    busy = requested;
    lastErr = '';
    try {
      const [info, local] = await Promise.all([post('list'), post('installed')]);
      if (data.rev !== requested) return;
      cache = info.catalog;
      names = info.names;
      jobs = info.jobs;
      installed = local;
      rev = requested;
      if (!game || !data.modGames.includes(game)) game = allIds()[0] || '';
      if (active()) startPolling();
    } catch (e) {
      lastErr = e.message;
    } finally {
      if (busy === requested) busy = '';
    }
    if (page === 'mods' && data.rev === requested) renderMods();
  }
  function badge(m, gameId, showUnknown = false) {
    const item = evidence(m, installed[gameId], data.demo);
    if (!item.found && !showUnknown) return '';
    return `<span class="${item.kind}">${esc(item.text)}</span>`;
  }
  function checklist(m, gameId) {
    const steps = plan(m, one);
    if (!steps.length) return '';
    const count = steps.filter((s) => s.differs).length;
    const list = steps.map(({ mod, parents, differs }) => {
      const refs = parents.map(({ name, version }) =>
        esc(name) + (version ? ' · ' + esc(version) : ' · 未指定版本'),
      );
      return `<li>
        <div class="mPlanTitle"><button class="mDep" data-mchild="${esc(mod.id)}">${esc(mod.name)} ${icon('chevron')}</button>
          ${sourceLink(mod.source, platform(mod))}</div>
        <div class="mPlanTags"><span>目录 ${esc(mod.version || '见作者页')}</span>
          ${differs ? '<span class="mWarn">版本有差异</span>' : ''}${badge(mod, gameId, true)}</div>
        <div class="mPlanRefs">依赖声明　${refs.join('、')}</div>
      </li>`;
    });
    return `<details class="mPlan"><summary>前置核对　${steps.length} 项${count ? ' · ' + count + ' 项版本有差异' : ''}</summary>
      <p class="mFine">从基础组件开始核对。点名称可看详情和获取方式。版本差异仅供核对，兼容性以作者说明为准。未检出也可能是扫描范围有限。</p>
      <ol>${list.join('')}</ol></details>`;
  }
  function deps(m) {
    const labels = m.requires.map((v) => {
      const { id } = reference(v);
      return one(id)?.name || id;
    });
    if (m.prerequisite === 'BepInEx') labels.unshift('BepInEx');
    return labels.length
      ? '前置　' +
          esc(labels.slice(0, 2).join('、')) +
          (labels.length > 2 ? ' 等 ' + labels.length + ' 项' : '')
      : isBase(m)
        ? '按作者说明配置'
        : '请查看作者安装说明';
  }
  function task(m) {
    const j = jobs[m.id],
      s = j?.state,
      id = esc(m.id);
    if (!m.sha256) return sourceLink(m.source, '前往作者页', 'btn mDownload');
    if (s === 'ready')
      return `<button class="btn mDownload mSaved" title="已通过校验 · 打开下载文件夹" data-modfolder>${icon('check')}已下载</button>`;
    if (pending(s)) {
      const percent = Math.min(99, Math.floor((j.have / m.size) * 100));
      return `<button data-mcancel="${id}" title="取消下载" class="btn mDownload mProgress" style="--ratio:${percent}%"><span>${s === 'queued' ? '排队中' : percent + '%'}</span>${icon('close')}</button>`;
    }
    return `<button data-mdl="${id}" class="btn mDownload primary" title="从 ${platform(m)} 下载 · ${humanSize(m.size)}">${icon('download')}${s === 'error' ? '重新下载' : '一键下载'}</button>`;
  }
  function status(m) {
    const j = jobs[m.id];
    const msg =
      j?.state === 'error'
        ? j.error
        : j?.state === 'ready'
          ? '已校验 · 打开目录'
          : !m.size
            ? '需在网站获取'
            : humanSize(m.size) + ' · ZIP';
    return `<div data-mtask="${esc(m.id)}" class="mTask">${task(m)}<small class="${j?.state === 'error' ? 'mError' : ''}" aria-live="polite">${esc(msg)}</small></div>`;
  }
  function show(m, gameId) {
    const previous = trail.at(-1);
    dialog(`<section class="dialoginner mDialog" data-mods data-mroot="${esc(m.id)}" data-mapp="${esc(gameId)}">
   ${previous ? '<button class="mBack" data-mback>← 返回 ' + esc(previous.mod.name) + '</button>' : ''}
   <span class="mType">${esc(m.kind)} · ${esc(gameName(gameId))}</span>
   <h2 id="modalTitle">${esc(m.name)}</h2><p>${esc(m.description)}</p>
   <div class="mMeta">${badge(m, gameId, true)} ${sourceLink(m.source, platform(m) + ' · 作者页')}</div>
   <div class="mDetails"><div><span>${m.version ? '发布者' : '发布平台'}</span>${esc(m.author)}</div><div><span>目录版本</span>${m.version ? 'v' + esc(m.version) : '查看作者页'}</div>
   ${m.sha256 ? '<div><span>SHA-256</span><code>' + esc(m.sha256) + '</code></div>' : ''}</div>
   ${checklist(m, gameId)}
   ${m.prerequisite ? '<p>' + esc(m.prerequisite) + '</p>' : ''}
   ${m.warning ? '<div class="mCaution">' + esc(m.warning) + '</div>' : ''}
   <p class="mFine">${m.sha256 ? '下载仅保存上方版本的原始 ZIP。前置依赖需另行获取。请核对作者说明、兼容版本和来源后再自行解压。' : '这个项目需在作者网站获取，可能要求登录。'} 版本建议以作者最新说明为准。</p>
   <div class="mDetailFoot">${status(m)}<button class="btn" data-modfolder>${icon('folder')}下载目录</button><button class="slim" data-close>返回列表</button></div></section>`);
  }
  function listRow(m, gameId, searching) {
    const id = esc(m.id),
      label = esc(m.name),
      context = searching ? ' · ' + esc(gameName(gameId)) : '',
      target = `data-modinfo="${id}" data-mapp="${esc(gameId)}"`;
    return `<article class="mRow" data-package="${id}" data-mapp="${esc(gameId)}">
   <div class="mRowBody"><div class="mMeta"><span class="mType">${esc(m.kind)}${context}</span>${badge(m, gameId, searching)}<span class="mDim">${esc(m.version ? 'v' + m.version : platform(m))}</span></div>
    <button class="mItemTitle" ${target} aria-label="${label}${context}">${label} ${icon('chevron')}</button>
    <p>${esc(m.description)}</p>
    <div class="mBy"><button ${target} title="查看说明和校验值">${deps(m)}</button>${sourceLink(m.source, platform(m))}</div>
    ${m.warning ? '<div class="mNotice">' + esc(m.warning) + '</div>' : ''}
   </div>${status(m)}</article>`;
  }

  function renderMods() {
    if (rev !== data.rev) {
      if (lastErr) {
        main.innerHTML =
          '<div class="empty">' +
          esc(lastErr) +
          '<br><button class="btn" data-modretry>重新读取</button></div>';
        return;
      }
      main.innerHTML = '<div class="empty">正在读取本机模组和下载目录…</div>';
      initialize();
      return;
    }
    const q = norm(search.value),
      ids = allIds(),
      inLibrary = localIds();
    if (!ids.includes(game)) game = ids[0] || '';
    const gamesList = ids
      .map((id) => {
        const g = byId(id);
        return `<button data-mgame="${id}" aria-pressed="${!q && game === id}"><span class="mThumb">${g && g.pictures.length ? image(g, 'banner') : '<span>' + esc([...gameName(id)][0]) + '</span>'}</span><span class="mTitle">${esc(gameName(id))}<small>${g ? (data.demo ? '体验库' : '已安装') : '目录游戏'}</small></span><span class="mQty">${cat(id).length}</span></button>`;
      })
      .join('');
    const shown = q ? searchRows(q) : cat(game).map((mod) => ({ mod, app: game }));
    const projects = new Set(shown.map(({ mod }) => mod.id)).size;
    const filtered = shown.filter(
      ({ mod: m }) =>
        filter === 'all' ||
        (filter === 'tools'
          ? isBase(m)
          : filter === 'play'
            ? !isBase(m)
            : filter === 'direct'
              ? m.sha256
              : cardState(m) === 'ready'),
    );
    if (!q) filtered.sort((a, b) => Number(isBase(a.mod)) - Number(isBase(b.mod)));
    const g = byId(game);
    const title = q ? '搜索结果' : gameName(game);
    const alt = games.filter((g) => has(g, 'workshop'));
    const ready = Object.values(jobs).filter((j) => j.state === 'ready').length;
    main.innerHTML = `<section class="mHub" data-mods>
   <div class="mHeading"><div><h1>模组推荐</h1><p>${ids.length} 款游戏　·　${cache.length} 个项目　·　${cache.filter((m) => m.sha256).length} 个支持直下</p></div>
   <div class="actions"><button data-modhelp class="slim">${icon('help')}下载说明</button>
   <button data-modfolder class="btn">${icon('folder')}下载目录<span id="mDone">${ready || ''}</span></button></div></div>
   <div class="mLayout"><aside><div class="mSide"><div class="mSideHead">选择游戏 <span>${inLibrary.length} 款在库</span></div><div class="mGames">${gamesList}</div></div>
   ${alt.length ? '<div class="mWork"><h3>创意工坊</h3>' + alt.map((g) => sourceLink(workshop(g.id), g.name)).join('') + '</div>' : ''}</aside>
   <div class="mResults"><div class="mBanner ${g && !q ? '' : 'mPlain'}">${!q && g ? image(g, 'hero') : ''}<div><span>${icon('sparkle')} ${q ? '跨游戏检索' : g ? (data.demo ? '示例游戏' : '当前游戏') : '更多游戏'}</span><h2>${esc(title)}</h2>
   <p>${q ? '匹配 ' + projects + ' 个项目' + (projects < shown.length ? '　·　共用组件按游戏分别显示' : '') : (g && !data.demo ? '识别到 ' + (installed[game]?.filter((i) => !i.key.startsWith('loader:')).length || 0) + ' 个本机模组　·　' : '') + shown.filter(({ mod }) => !isBase(mod)).length + ' 个推荐模组　·　' + shown.filter(({ mod }) => isBase(mod)).length + ' 个基础组件'}</p></div>
   ${!q && g ? '<button class="btn ghost" data-open="' + g.id + '">游戏详情 ' + icon('arrow') + '</button>' : ''}</div>
   <div class="mFilters"><div class="mTabs">${Object.entries({
     all: '全部',
     play: '功能模组',
     tools: '基础组件',
     direct: '可直下',
     saved: '已下载',
   })
     .map(([k, v]) => `<button data-mf="${k}" aria-pressed="${filter === k}">${v}</button>`)
     .join('')}</div><span>${filtered.length} 项</span></div>
   <div class="mPolicy">${icon('shield')}<span>只下载原始 ZIP，校验后保存。不会自动安装或改动游戏，依赖需另下。</span></div>
   <div class="mList">${filtered.map(({ mod, app }) => listRow(mod, app, !!q)).join('') || '<div class="empty"><p>当前条件下没有项目</p><button class="btn" data-mf="clear">清除筛选</button></div>'}</div>
   </div></div></section>`;
    if (innerWidth <= 850 && $('.mGames [aria-pressed="true"]'))
      $('.mGames').scrollLeft = Math.max(0, $('.mGames [aria-pressed="true"]').offsetLeft - 20);
  }
  function help() {
    dialog(`<section class="dialoginner mDialog" data-mods><h2 id="modalTitle">模组下载说明</h2>
   <p>推荐是按游戏整理的固定版本。点击名称可查看作者、依赖、来源与校验值。目录按发版更新，未承诺与游戏最新版本兼容。</p>
   <p>点击「一键下载」才会访问 GitHub 或 Thunderstore 及其文件服务器。下载请求不附加 Steam 账号、好友清单或本机路径。需站内登录的项目请从作者页获取。</p>
   <p>文件保存在 <code>%LOCALAPPDATA%\\Youxia\\downloads</code>。下载会比对大小与 SHA-256。校验一致只能说明文件符合目录记录，请自行核实来源和兼容性。游匣不解压、不运行下载内容。</p>
   <p>点项目名，展开「前置核对」，按顺序查看直接和间接依赖。「已下载」表示有匹配的压缩包。「插件指纹一致」仅表示扫描到的单个文件和目录记录相符。手动更换文件后，请点右上角刷新。</p>
   <div class="actions"><button class="btn primary" data-close>明白了</button><button class="btn" data-modfolder>打开下载目录</button></div></section>`);
  }
  function redraw(next) {
    const previous = jobs;
    jobs = next;
    const el = $('#mDone');
    if (el) el.textContent = Object.values(jobs).filter((j) => j.state === 'ready').length || '';
    for (const key of new Set([...Object.keys(next), ...Object.keys(previous)])) {
      const m = one(key);
      if (!m) continue;
      const j = next[key],
        prev = previous[key];
      if (j?.state === prev?.state && j?.have === prev?.have && j?.error === prev?.error) continue;
      for (const region of document.querySelectorAll('[data-mtask="' + key + '"]'))
        region.outerHTML = status(m);
      if (pending(prev?.state) && j?.state === 'ready') {
        if (!modal.open) toast('下载完成 · ' + m.name);
        if (page === 'mods' && filter === 'saved') renderMods();
      }
    }
  }
  function startPolling() {
    if (timer) return;
    timer = setTimeout(async () => {
      try {
        redraw(await post('status'));
      } catch {
        toast('无法获取下载状态，请刷新后重试');
        timer = 0;
        return;
      }
      timer = 0;
      if (active()) startPolling();
    }, 580);
  }
  document.addEventListener('click', async (ev) => {
    const b = ev.target.closest('button');
    if (!data || !b || b.disabled) return;
    const a = b.dataset;
    try {
      if (a.mgame) {
        if (modal.open) modal.close();
        game = a.mgame;
        filter = 'all';
        nav('mods');
      } else if (a.mf) {
        filter = a.mf === 'clear' ? 'all' : a.mf;
        if (a.mf === 'clear') search.value = '';
        renderMods();
      } else if (a.modinfo) {
        trail = [];
        const m = one(a.modinfo);
        if (m?.games.includes(a.mapp)) show(m, a.mapp);
      } else if (a.mchild) {
        const { mroot, mapp } = b.closest('[data-mroot]').dataset;
        trail.push({ mod: one(mroot), game: mapp, top: modal.scrollTop, child: a.mchild });
        show(one(a.mchild), mapp);
        modal.querySelector('[data-mback]').focus();
      } else if ('mback' in a) {
        const { mod, game: app, top, child } = trail.pop();
        show(mod, app);
        modal.querySelector('.mPlan').open = true;
        modal.querySelector('[data-mchild="' + child + '"]').focus({ preventScroll: true });
        modal.scrollTop = top;
      } else if ('modhelp' in a) help();
      else if ('modfolder' in a) await post('folder');
      else if ('modretry' in a) {
        lastErr = '';
        renderMods();
      } else if (a.mdl || a.mcancel) {
        b.disabled = true;
        try {
          const id = a.mdl || a.mcancel;
          redraw(await post(a.mdl ? 'download' : 'cancel', { id }));
          startPolling();
        } finally {
          b.disabled = false;
        }
      }
    } catch (e) {
      if (modal.open) modal.close();
      toast(e.message);
    }
  });
  return { render: renderMods, entry, reset, welcome };
})();
