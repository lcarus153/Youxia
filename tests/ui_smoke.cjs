'use strict';
// Optional Windows UI integration test. Use a disposable profile and the built-in demo only.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const { spawn } = require('node:child_process');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const source = process.argv.includes('--source');
const exe = path.resolve(process.env.YOUXIA_EXE || path.join(root, 'dist', 'Youxia.exe'));
const shots = process.env.YOUXIA_SCREENSHOTS;
const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'Youxia 试玩 '));
const empty = path.join(folder, '空游戏库');
fs.mkdirSync(empty);
const env = { ...process.env, LOCALAPPDATA: folder, APPDATA: folder, TEMP: folder, TMP: folder };
if (shots) fs.mkdirSync(shots, { recursive: true });
const args = ['--demo', '--steam', empty, '--serve-only'];
if (source) args.unshift('-B', path.join(root, 'src', 'main.py'));
const child = spawn(source ? (process.env.PYTHON || 'python') : exe, args, {
  windowsHide: true, env, cwd: folder, stdio: ['ignore', 'pipe', 'ignore'],
});
const ended = new Promise(resolve => child.once('close', resolve));
const timer = ms => new Promise(resolve => setTimeout(resolve, ms).unref());
const errors = [];
let url, browser, page;

async function connect() {
  const line = await new Promise((resolve, reject) => {
    child.once('error', reject);
    child.once('exit', () => reject(Error('App exited before announcing its local URL')));
    let buffer = '';
    child.stdout.on('data', chunk => {
      buffer += chunk.toString();
      if (buffer.includes('\n')) resolve(buffer.split('\n')[0].trim());
    });
    setTimeout(() => reject(Error('Application startup timed out')), 40000).unref();
  });
  if (!/^http:\/\/127\.0\.0\.1:\d+\/[a-f0-9]+\/$/.test(line)) throw Error('Unexpected startup response');
  url = line;
  browser = await chromium.launch({ channel: 'msedge', headless: true, chromiumSandbox: true });
  const ctx = await browser.newContext({
    viewport: { width: 1380, height: 960 }, locale: 'zh-CN', reducedMotion: 'reduce',
    acceptDownloads: true, serviceWorkers: 'block',
  });
  await ctx.route('**/*', route => {
    const u = route.request().url();
    if (u.startsWith(url) || u.startsWith('file:///') || u.startsWith('blob:')) return route.continue();
    const { hostname } = new URL(u);
    const kind = route.request().resourceType();
    // Some endpoint products inject a script at browser level. Still block every
    // external request, and only report a known, explicitly named script separately.
    if (kind === 'script' && hostname && hostname === process.env.YOUXIA_EXPECT_BLOCKED_SCRIPT) {
      console.warn('Blocked browser-injected script from ' + hostname);
    } else {
      errors.push('Blocked external request to ' + hostname + ' (' + kind + ')');
    }
    return route.abort();
  });
  ctx.on('page', p => {
    p.setDefaultTimeout(9000);
    p.on('pageerror', e => errors.push(e.message));
    p.on('response', r => { if (r.status() >= 400) errors.push('HTTP ' + r.status()); });
  });
  page = await ctx.newPage();
  const raw = await (await fetch(url)).text();
  assert.deepEqual(Array.from(raw.matchAll(/<script\b[^>]*src="([^"]+)"/g), m => m[1]),
    ['motion.js', 'shelf.js', 'team.js', 'mods.js']);
  await page.goto(url);
  await wait('.hero');
}

const click = selector => page.locator(selector).first().click();
const wait = selector => page.locator(selector).first().waitFor();
const nav = key => click('nav [data-nav="' + key + '"]');
const team = key => click('[data-team="' + key + '"]');
const close = async () => {
  await click('dialog [data-close]');
  await page.locator('dialog').waitFor({ state: 'hidden' });
};
async function layout(name) {
  for (const width of [320, 390, 768, 1024, 1380]) {
    await page.setViewportSize({ width, height: 960 });
    await page.waitForTimeout(90);
    const overflow = await page.evaluate(() => {
      const unknown = [...document.querySelectorAll('svg')].some(el => el.textContent.includes('undefined'));
      if (unknown) return ['missing icon'];
      const nodes = [document.documentElement, ...document.querySelectorAll(
        'dialog[open],.sTitle,.sCrew,.sRow,.sActions,.sCheckLine,.sMod,.mPlan,.mPlan li,.mDetailFoot,.mDialog,.mRow,nav,footer,.top,.mWelcome,.hero,.actions,.statline,.metric,.grid,.bar,.tileInfo,.dialoginner,.sSort',
      )];
      return nodes.filter(n => n.clientWidth && n.scrollWidth > n.clientWidth + 3 &&
        !['scroll', 'auto'].includes(getComputedStyle(n).overflowX)).map(n => n.className || n.tagName);
    });
    if (overflow.length) errors.push([name, width, ...new Set(overflow)].join(' '));
  }
  if (shots) {
    await page.mouse.move(5, 5);
    await page.waitForTimeout(260);
    await page.screenshot({ path: path.join(shots, name + '.png'), animations: 'disabled' });
  }
  console.log('Layout passed through ' + name);
}

async function shot(name, target = page) {
  if (!shots) return;
  await target.mouse.move(1, 1);
  await target.waitForTimeout(180);
  await target.screenshot({ path: path.join(shots, name + '.png'), animations: 'disabled' });
}

async function setTheme(value) {
  await click('#appearance');
  await wait('#themePicker:popover-open');
  const saved = page.waitForResponse(r => r.url() === url + 'prefs' && r.request().method() === 'POST');
  await click('[data-theme-choice="' + value + '"]');
  assert.equal((await (await saved).json()).theme, value);
}
async function drag(selector, dx, dy) {
  const box = await page.locator(selector).first().boundingBox();
  const x = box.x + box.width / 2, y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 8 });
  await page.mouse.up();
}
async function appearanceAndNavigation() {
  // Test system appearance, an explicit override, reload, and the original profile.
  const mode = () => page.getAttribute('html', 'data-theme');
  await page.emulateMedia({ colorScheme: 'dark' });
  await wait('html[data-theme="dark"]');
  await setTheme('light');
  assert.equal(await mode(), 'light');
  await setTheme('dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.reload();
  await wait('.feature');
  assert.equal(await mode(), 'dark');
  await shot('dark');
  await setTheme('auto');
  assert.equal(await mode(), 'light');
  await click('#fold');
  await wait('body.condensed');
  assert.equal(await page.getAttribute('#fold', 'aria-expanded'), 'false');
  await click('#fold');
  await page.waitForSelector('body:not(.condensed)');
  await page.keyboard.press('/');
  assert.ok(await page.evaluate(() => document.activeElement === document.querySelector('#search')));
  await page.keyboard.type('3527290');
  await wait('.game');
  assert.equal(await page.locator('.game').count(), 1);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !document.querySelector('#search').value);
  await page.keyboard.press('Escape');
  await click('[data-mode="coop"]');
  await click('[data-mode="all"]');
  await layout('library');
  await click('[data-view="list"]');
  await wait('.isList');
  await page.reload();
  await wait('.feature');
  await nav('library');
  await wait('.isList');
  await page.selectOption('#sort', 'hours');
  assert.equal(await page.locator('.isList .title').first().textContent(), '星露谷物语');
  await layout('list');
  await click('[data-view="grid"]');
  await wait('.grid:not(.isList)');
  await nav('stats');
  await layout('stats');
  await click('.bar');
  await wait('.modalArt');
  await close();
  await nav('home');
  await click('#pickOptions');
  await page.selectOption('#party', '3');
  await wait('.picker .whatFits .thumb');
  await shot('picker');
  await page.selectOption('#party', 'multi');
  await wait('.picker [data-skip]');
  const pick = await page.getAttribute('.picker [data-skip]', 'data-skip');
  await click('.picker [data-skip]');
  await wait('#undo');
  assert.notEqual(await page.getAttribute('.feature [data-open]', 'data-open'), pick);
  await click('#undo');
  await wait('.feature [data-open="' + pick + '"]');
  await click('.feature [data-launch]');
  await wait('dialog [data-library="steam"]');
  assert.equal(await page.locator('a[href^="steam:"]').count(), 0);
  await close();
  await click('#roll');
  assert.notEqual(await page.getAttribute('.feature [data-open]', 'data-open'), pick);
  await page.reload();
  await wait('.feature');
  await click('#next');
  const at = () => page.locator('.rail').evaluate(el => el.scrollLeft);
  assert.ok(await at() > 0);
  await click('#prev');
  assert.ok(await at() < 2);
  await page.locator('.recent .tile').first().focus();
  await page.keyboard.press('End');
  assert.ok(await at() > 0);
  await page.keyboard.press('Home');
  assert.ok(await at() < 2);

  // With motion enabled, a real drag must scroll, not activate the game under it.
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await drag('.rail', -340, 0);
  await page.waitForFunction(() => document.querySelector('.rail').scrollLeft > 50);
  assert.equal(await page.locator('dialog[open]').count(), 0);
  await click('#prev');
  await page.waitForFunction(() => document.querySelector('.rail').scrollLeft < 2);
  await page.setViewportSize({ width: 390, height: 844 });
  await shot('narrow');
  await click('.feature [data-open]');
  await wait('dialog[open] .grab');
  await page.waitForFunction(() =>
    Math.abs(new DOMMatrixReadOnly(getComputedStyle(document.querySelector('dialog')).transform).m42) < 1);
  // Release beyond the sheet edge. Pointer capture must not turn this into a backdrop click.
  await drag('.grab', 0, -68);
  assert.ok(await page.locator('dialog').isVisible());
  await page.waitForFunction(() =>
    Math.abs(new DOMMatrixReadOnly(getComputedStyle(document.querySelector('dialog')).transform).m42) < 1);
  await wait('dialog[open] .grab');
  await drag('.grab', 0, 185);
  await page.locator('dialog').waitFor({ state: 'hidden' });
  await click('.feature [data-open]');
  await wait('dialog[open]');
  await page.mouse.click(6, 14);
  await page.locator('dialog').waitFor({ state: 'hidden' });
  await click('.feature [data-open]');
  await wait('dialog[open]');
  await page.keyboard.press('Escape');
  await page.locator('dialog').waitFor({ state: 'hidden' });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize({ width: 1380, height: 960 });
  await page.mouse.move(1, 1);
  await page.evaluate(() => window.scrollTo(0, 0));
  console.log('Theme, list, filters, undo, drag, keyboard and bottom sheet passed.');
}

async function localArtwork() {
  // This is the isolated --steam directory, never an installed Steam location.
  const apps = path.join(empty, 'steamapps');
  for (const id of ['98900321', '98900322']) {
    fs.mkdirSync(path.join(apps, 'common', id), { recursive: true });
    fs.writeFileSync(path.join(apps, 'appmanifest_' + id + '.acf'),
      '"AppState" {"appid" "' + id + '" "name" "本地示例 ' + id + '" "installdir" "' + id + '" "StateFlags" "4"}');
  }
  const art = path.join(empty, 'appcache', 'librarycache', '98900321');
  fs.mkdirSync(art, { recursive: true });
  fs.writeFileSync(path.join(art, 'library_hero.png'), 'invalid image');
  await click('#sync');
  await wait('#sync:enabled');
  await wait('.feature .fallback');
  await nav('library');
  await wait('.landscape');
  await page.waitForFunction(() => document.querySelectorAll('.game .fallback').length === 2);
  await click('[data-view="list"]');
  await wait('.isList');
  await setTheme('dark');
  await click('#switchLibrary');
  await wait('body.demo .feature');
  assert.equal(await page.getAttribute('html', 'data-theme'), 'light');
  await nav('library');
  await wait('.grid:not(.isList)');
  console.log('Missing and damaged art, library layout and profile isolation passed.');
}

async function run() {
  await connect();
  await layout('home');
  await appearanceAndNavigation();
  await click('.hero [data-star]');
  await wait('.hero [data-star][aria-pressed=true]');
  await nav('mods');
  await wait('.mRow');
  await click('.mGames [data-mgame="3527290"]');
  await wait('[data-modinfo="RayShadow-PeakSuite"]');
  await page.locator('#toast.show').waitFor({ state: 'hidden' });
  await layout('mods');
  // The shared package must use the game in the search result, not the previous sidebar.
  await click('.mGames [data-mgame="3241660"]');
  await page.fill('#search', '1966720');
  const shared = '.mRow[data-package="BepInEx-BepInExPack"]';
  await click(shared + ' .mItemTitle');
  assert.equal(await page.getAttribute('.mDialog', 'data-mapp'), '1966720');
  await close();
  await page.fill('#search', 'BepInEx-BepInExPack');
  assert.equal(await page.locator(shared).count(), 2);
  await layout('shared-package');
  await page.fill('#search', 'LookingGlass');
  await click('[data-modinfo="DropPod-LookingGlass"]');
  await click('.mPlan summary');
  assert.ok((await page.locator('.mPlan li').count()) > 1);
  await click('[data-mchild="bbepis-BepInExPack"]');
  await click('[data-mback]');
  await wait('.mPlan[open]');
  await page.locator('.mPlan summary').evaluate(el => el.scrollIntoView({ block: 'start' }));
  await layout('dependencies');
  await close();
  await nav('team');
  await wait('.sRow');
  await layout('team');
  await team('example');
  await wait('#sExample');
  assert.match(await page.innerText('.sMods'), /版本不同/);
  await layout('compare');
  await page.check('#sDiff');
  assert.equal(await page.locator('.sMod').count(), 1);
  await page.selectOption('#sAgainst', 'b');
  assert.match(await page.innerText('.sMods'), /好友未读全/);
  await team('examplePlan');
  const preview = () => page.inputValue('#sPlan');
  assert.match(await preview(), /队友 1/);
  assert.doesNotMatch(await preview(), /松针|山顶指南针|山茶/);
  await page.check('#sNames');
  await page.check('#sLabels');
  assert.match(await preview(), /松针.*\n.*山顶指南针/);
  await layout('checklist');
  await team('backExample');
  assert.equal(await page.inputValue('#sAgainst'), 'b');
  await close();
  assert.equal(await page.locator('.sPerson').count(), 0);

  await team('blank');
  await wait('#sFind');
  await team('selectAll');
  await team('share');
  const file = path.join(folder, 'Youxia', 'shares', await page.innerText('.sSaved b'));
  assert.doesNotMatch(fs.readFileSync(file, 'utf8'), /<script\b[^>]*\bsrc\s*=/i);
  await close();
  const friend = await page.context().newPage();
  await friend.goto(pathToFileURL(file).href);
  assert.equal(await friend.locator('#next-round').isVisible(), false);
  assert.equal(await friend.locator('#start-round').getAttribute('href'), null);
  await friend.fill('#nickname', '旅伴');
  // Test a second scan of the same library using a virtual folder, without asking
  // the operator for access to any real files or installing a game.
  await friend.evaluate(() => {
    let present = true;
    const missing = () => { throw new DOMException('fixture', 'NotFoundError'); };
    const folder = {
      name: 'steamapps',
      async isSameEntry(other) { return other.name === 'steamapps'; },
      async getDirectoryHandle(name) {
        if (name !== 'common') missing();
        return { getDirectoryHandle: async () => ({}) };
      },
      async getFileHandle(name) {
        if (!present || name !== 'appmanifest_3527290.acf') missing();
        present = false;
        const txt = '"AppState" { "appid" "3527290" "installdir" "Demo" "StateFlags" "4" "buildid" "101" }';
        return { getFile: async () => new File([txt], name) };
      },
    };
    window.showDirectoryPicker = async () => ({ ...folder });
  });
  const sample = '[data-id="3527290"]';
  await friend.click('#scan');
  await friend.waitForSelector('#scan:not([disabled])');
  assert.equal(await friend.inputValue(sample), 'installed');
  await friend.click('#scan');
  await friend.waitForSelector('#scan:not([disabled])');
  assert.equal(await friend.inputValue(sample), '');
  assert.match(await friend.innerText('#message'), /已撤下/);
  await friend.selectOption('[data-id="3527290"]', 'installed');
  await friend.selectOption('[data-id="413150"]', 'owned');
  await shot('reply', friend);
  for (const width of [320, 390, 768]) {
    await friend.setViewportSize({width, height: 760});
    assert.ok(await friend.evaluate(() =>
      document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1));
  }
  await friend.setViewportSize({ width: 1380, height: 960 });
  const downloading = friend.waitForEvent('download');
  await friend.click('#save');
  const receipt = path.join(folder, 'reply.json');
  await (await downloading).saveAs(receipt);
  const next = friend.locator('#start-round');
  assert.equal(await next.isVisible(), true);
  assert.equal(await next.getAttribute('href'), 'https://lcarus153.github.io/Youxia/zh/play/#new');
  assert.equal(await next.getAttribute('referrerpolicy'), 'no-referrer');
  assert.match(await next.getAttribute('rel'), /noopener noreferrer/);
  await friend.setViewportSize({width: 360, height: 780});
  await friend.waitForFunction(() =>
    parseFloat(getComputedStyle(document.querySelector('main')).paddingBottom) >
    document.querySelector('footer').getBoundingClientRect().height);
  assert.equal(await friend.evaluate(() => document.body.scrollWidth <= innerWidth), true);
  await friend.click('#hide-next');
  assert.equal(await next.isVisible(), false);
  await friend.close();
  const records = JSON.parse(fs.readFileSync(receipt, 'utf8')).games;
  assert.equal(records.length, 2);
  assert.ok(records.every(r => r.mods == null));
  await team('import');
  await page.setInputFiles('#sFile', receipt);
  await wait('#sNick');
  assert.equal(await page.inputValue('#sNick'), '旅伴');
  await team('commit');
  await wait('.sPerson');
  await page.reload();
  await wait('.hero');
  await nav('team');
  assert.match(await page.innerText('.sPerson'), /旅伴/);
  await page.selectOption('#sFlag', 'ready');
  assert.equal(await page.locator('.sRow').count(), 1);
  await click('.sRow[data-game="3527290"] [data-team=inspect]');
  await team('plan');
  assert.match(await preview(), /未附模组清单/);
  assert.doesNotMatch(await preview(), /旅伴/);
  await team('backPlan');
  await close();
  // Import a single new title under the same name and check both save modes.
  await page.selectOption('#sFlag', 'all');
  const patch = { format: 'youxia-party-1', name: '旅伴', games: [{ id: '3241660', state: 'installed' }] };
  const patchFile = path.join(folder, 'update.json');
  fs.writeFileSync(patchFile, JSON.stringify(patch));
  await team('import');
  await page.setInputFiles('#sFile', patchFile);
  await team('replace');
  assert.ok(await page.isChecked('#sMerge'));
  assert.match(await page.innerText('#sImpact'), /保留 2 款.*新增 1 款.*移除 0 款/);
  await layout('partial-update');
  await page.check('#sReplaceAll');
  assert.match(await page.innerText('#sImpact'), /移除 2 款/);
  await page.check('#sMerge');
  await team('commit');
  await page.locator('dialog').waitFor({ state: 'hidden' });
  await page.reload();
  await wait('.hero');
  await nav('team');
  await wait('.sPerson');
  await click('.sPerson [data-team=edit]');
  assert.match(await page.innerText('#sSelected'), /共 3 款/);
  await click('dialog [data-team=import]');
  await page.setInputFiles('#sFile', patchFile);
  await page.check('#sReplaceAll');
  await team('commit');
  await page.locator('dialog').waitFor({ state: 'hidden' });
  await page.reload();
  await wait('.hero');
  await nav('team');
  await wait('.sPerson');
  await click('.sPerson [data-team=edit]');
  assert.match(await page.innerText('#sSelected'), /共 1 款/);
  assert.equal(await page.inputValue('#sel3241660'), 'installed');
  await close();
  console.log('Shared mod context, library rescan, partial update and full replacement passed.');
  await nav('stars');
  await wait('.tile');
  await click('#switchLibrary');
  await wait('.mWelcome');
  await layout('welcome');
  await click('.mWelcome [data-library=demo]');
  await wait('.hero');
  await click('#switchLibrary');
  await wait('.mWelcome');
  await localArtwork();
  assert.deepEqual(errors, []);
  console.log('Offline HTML, receipt import, saved roster, demo switch and preferences passed.');
}

run().catch(error => {
  console.error(String(error.stack || error).replace(/http:\/\/127\.0\.0\.1:\d+\/\w+\//g, 'local/'));
  process.exitCode = 1;
}).finally(async () => {
  if (page && shots && process.exitCode) {
    await page.screenshot({ path: path.join(shots, 'failure.png') }).catch(() => {});
  }
  if (browser) await browser.close();
  if (url) await fetch(url + 'close', { method: 'POST', headers: { origin: new URL(url).origin }, body: '{}' }).catch(() => {});
  const code = await Promise.race([ended, timer(18000)]);
  if (code !== 0) {
    if (code === undefined) child.kill();
    process.exitCode = 1;
  }
  const parent = fs.realpathSync(os.tmpdir());
  const actual = fs.realpathSync(folder);
  if (code === 0 && path.dirname(actual) === parent && path.basename(actual).startsWith('Youxia 试玩 ')) {
    fs.rmSync(actual, { recursive: true, force: true, maxRetries: 3 });
  }
});
