'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const test = require('node:test');
const vm = require('node:vm');
const { plan, evidence } = require('../src/mods.js');
const rows = require('../src/mods.json');

const row = (id, ...requires) => ({ id, name: id, requires, games: ['1'], version: '2.0' });

test('all transitive dependencies precede their consumers, once per project', () => {
  const catalog = new Map(rows.map((r) => [r.id, r]));
  for (const root of rows) {
    const seen = new Set();
    const steps = plan(root, (id) => catalog.get(id));
    for (const { mod } of [...steps, { mod: root }]) {
      for (const dep of mod.requires) {
        assert.ok(seen.has(dep.replace(/-\d+(?:\.\d+)+$/, '')), dep);
      }
      assert.ok(!seen.has(mod.id), mod.id);
      seen.add(mod.id);
    }
  }
});

test('deduplication retains conflicting declarations and distinguishes omitted versions', () => {
  const catalog = { Helper: row('Helper', 'Shared-2.0'), Shared: row('Shared'), Base: row('Base') };
  const steps = plan(row('A', 'Helper-2.0', 'Shared-1.0', 'Base'), (id) => catalog[id]);
  assert.deepEqual(steps.map((s) => s.mod.id), ['Shared', 'Helper', 'Base']);
  assert.deepEqual(steps.map((s) => s.differs), [true, false, false]);
  assert.deepEqual(steps[0].parents, [{ name: 'Helper', version: '2.0' }, { name: 'A', version: '1.0' }]);
  assert.equal(steps[2].parents[0].version, '');
});

test('missing, unrelated and cyclic dependencies never produce a misleading order', () => {
  const root = row('A', 'B');
  assert.throws(() => plan(root, () => null), /不完整/);
  assert.throws(() => plan(root, () => ({ ...row('B'), games: ['2'] })), /不完整/);
  assert.throws(() => plan(root, () => root), /循环/);
});

test('only equal plugin fingerprints get a positive badge', () => {
  const m = { match: 'test', pluginHash: 'x', version: '2.0' };
  const items = [{ key: 'test', hash: 'x', v: '2.0' }];
  assert.equal(evidence(m, items).kind, 'mOk');
  assert.equal(evidence(m, items, true).kind, 'mSoft');
  assert.equal(evidence(m, []).kind, 'mSoft');
  assert.equal(evidence(m).kind, 'mSoft');
  assert.equal(evidence(m, [{ key: 'test', v: '2.0' }]).kind, 'mSoft');
  assert.equal(evidence({ ...m, pluginHash: 'y' }, items).kind, 'mWarn');
});

const shared = 'BepInEx-BepInExPack';
const repo = '3241660';
const lethal = '1966720';

// Exercise the production renderer and click handler. The first game has a
// loader and the second has none, even though both use the same download.
async function modPage() {
  const games = [
    { id: repo, name: 'R.E.P.O.', pictures: [] },
    { id: lethal, name: '致命公司', english: 'Lethal Company', pictures: [] },
  ];
  const main = {}, search = { value: '' }, events = {};
  let details = '';
  const modal = { scrollTop: 0, querySelector: () => ({ focus() {} }) };
  const ctx = {
    main, search, games, modal, page: 'mods', innerWidth: 1280, glyph: {},
    document: { addEventListener(name, fn) { events[name] = fn; } },
    data: { rev: 'one', demo: false, modGames: [repo, lethal] },
    api: async (_, { action }) => action === 'list'
      ? { catalog: rows, names: {}, jobs: {} }
      : { [repo]: [{ key: 'loader:bepinex' }], [lethal]: [] },
    has: () => false, esc: String, icon: () => '', image: () => '',
    norm: value => value.toLowerCase().replace(/[\s.]/g, ''),
    byId: id => games.find(g => g.id === id),
    dialog: html => { details = html; },
    toast: message => assert.fail(message),
  };
  const script = fs.readFileSync(require.resolve('../src/mods.js'), 'utf8');
  const mods = vm.runInNewContext(script + '\nMods', ctx);
  mods.render();
  await new Promise(resolve => setImmediate(resolve));
  function find(id) {
    return main.innerHTML.split('<article ').slice(1)
      .map(s => s.split('</article>')[0])
      .filter(s => s.includes('data-package="' + id + '"'));
  }
  async function click(dataset) {
    const button = { dataset, closest: () => ({ dataset: {
      mroot: /data-mroot="([^"]+)"/.exec(details)?.[1],
      mapp: /data-mapp="([^"]+)"/.exec(details)?.[1],
    } }) };
    await events.click({ target: { closest: () => button } });
    return details;
  }
  return {
    find, click,
    search(value) { search.value = value; mods.render(); },
    open(card, index = 0) {
      const button = card.match(/<button [^>]*data-modinfo=[^>]*>/g)[index];
      const attrs = [...button.matchAll(/data-(\w+)="([^"]+)"/g)];
      return click(Object.fromEntries(attrs.map(([, name, value]) => [name, value])));
    },
  };
}

test('searching by app ID or game name cannot show a different game’s loader', async () => {
  const ui = await modPage();
  assert.match(ui.find(shared)[0], /检测到同名组件/);
  for (const q of [lethal, '致命公司', 'Lethal Company']) {
    ui.search(q);
    const hits = ui.find(shared);
    assert.equal(hits.length, 1);
    assert.match(hits[0], /致命公司/);
    assert.match(hits[0], /未检出，需核对/);
    assert.doesNotMatch(hits[0], /检测到同名组件/);
    for (const i of [0, 1]) {
      const html = await ui.open(hits[0], i);
      assert.match(html, /data-mapp="1966720"/);
      assert.match(html, /未检出，需核对/);
    }
  }
  ui.search('');
  assert.match(ui.find(shared)[0], /检测到同名组件/);
});

test('shared loader search separates evidence but keeps one package identity', async () => {
  const ui = await modPage();
  ui.search(shared);
  const hits = ui.find(shared);
  assert.equal(hits.length, 2);
  for (const id of [repo, lethal]) {
    const card = hits.find(h => h.includes('data-mapp="' + id + '"'));
    const state = id === repo ? /检测到同名组件/ : /未检出，需核对/;
    assert.match(card, state);
    assert.match(card, /data-mtask="BepInEx-BepInExPack"/);
    const html = await ui.open(card);
    assert.ok(html.includes('data-mapp="' + id + '"'));
    assert.match(html, state);
  }
});

test('opening a shared dependency and going back preserves the parent game', async () => {
  const ui = await modPage();
  ui.search('MoreCompany');
  const parent = await ui.open(ui.find('notnotnotswipez-MoreCompany')[0]);
  assert.match(parent, /data-mchild="BepInEx-BepInExPack"/);
  assert.match(parent, /未检出，需核对/);
  const child = await ui.click({ mchild: shared });
  assert.match(child, /data-mroot="BepInEx-BepInExPack" data-mapp="1966720"/);
  assert.match(child, /未检出，需核对/);
  const restored = await ui.click({ mback: '' });
  assert.equal(restored, parent);
});
