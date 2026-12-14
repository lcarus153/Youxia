'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

// Evaluate the shipped browser script, stubbing only registration of UI events.
const script = fs.readFileSync(path.join(__dirname, '../src/team.js'), 'utf8');
const { compare, checklist, example, draft } = vm.runInNewContext(script + '\n({ ...SquadCheck, draft: SquadDraft })', {
  document: { addEventListener() {} },
  glyph: {},
});

const tool = (extra = {}) => ({
  key: 'bep:tool.dll', name: 'SampleMod', v: '2.0', hash: 'a'.repeat(64), ...extra,
});
const game = (extra = {}) => ({ state: 'installed', build: '101', mods: [tool()], ...extra });
const player = (name, item) => ({ m: { uid: 'abc123', card: { name } }, item });
const party = (extra = {}) => ({
  h: game(), g: { name: 'Example' }, n: 2, guest: 0, fit: true,
  rows: [player('SampleNick', game({ mods: [] }))], ...extra,
});

test('a partial receipt updates only matching games and never combines stale hashes', () => {
  const first = game({ id: '1' }), second = game({ id: '2' });
  const fresh = game({ id: '1', build: '202', mods: null });
  const extra = { id: '3', state: 'owned' };
  const d = draft.create({ games: [first, second] }, { games: [fresh, extra] });
  const r = draft.preview(d);
  assert.equal(r.error, '');
  assert.deepEqual([r.kept, r.updated, r.added, r.removed], [1, 1, 1, 0]);
  assert.equal(r.items.get('1'), fresh);
  assert.equal(r.items.get('1').mods, null);
  assert.equal(r.items.get('2'), second);
  assert.equal(r.items.get('3'), extra);
  assert.equal(first.mods.length, 1);
});

test('switching scope affects only untouched omitted games and never changes the old card', () => {
  const old = { games: ['1', '2', '3'].map((id) => game({ id })) };
  const fresh = game({ id: '1', build: '303' });
  const d = draft.create(old, { games: [fresh] });
  d.changes.set('1', 'keep');
  d.changes.set('2', 'owned');
  d.replace = true;
  let r = draft.preview(d);
  assert.deepEqual([r.kept, r.updated, r.added, r.removed], [1, 1, 0, 1]);
  assert.equal(r.items.get('1'), old.games[0]);
  assert.equal(r.items.get('2').mods, undefined);
  assert.equal(r.items.has('3'), false);
  d.replace = false;
  d.changes.set('1', 'installed');
  r = draft.preview(d);
  assert.equal(r.items.get('1'), fresh);
  assert.equal(r.items.get('2').state, 'owned');
  assert.equal(r.items.get('3'), old.games[2]);
  assert.equal(old.games[1].state, 'installed');
});

test('explicit removal of an imported game persists but cannot erase the entire card', () => {
  const old = { games: [game({ id: '1' }), game({ id: '2' })] };
  const d = draft.create(old, { games: [game({ id: '1' })] });
  d.changes.set('1', '');
  const r = draft.preview(d);
  assert.equal(r.removed, 1);
  assert.equal(r.error, '');
  assert.deepEqual([...r.items.keys()], ['2']);
  d.replace = true;
  assert.match(draft.preview(d).error, /至少保留一款/);
  d.replace = false;
  assert.deepEqual([...draft.preview(d).items.keys()], ['2']);
});

test('same-name transfer carries manual changes but skipping a new game never deletes old data', () => {
  const receipt = { games: [game({ id: '1' }), game({ id: '2' })] };
  const prior = { games: [game({ id: '1', build: '777' }), game({ id: '3' })] };
  const initial = draft.create(null, receipt);
  initial.changes.set('1', '');
  initial.changes.set('2', 'owned');
  const associated = draft.create(prior, receipt, initial.changes);
  const r = draft.preview(associated);
  assert.equal(r.kept, 2);
  assert.equal(r.items.get('1').build, '777');
  assert.equal(r.items.get('2').state, 'owned');
  assert.equal(r.items.get('3'), prior.games[1]);
  assert.equal(initial.changes.get('1'), '');
});

test('ordinary manual edits preserve snapshots when the user restores the original state', () => {
  const card = { games: [game({ id: '1' })] };
  const d = draft.create(card);
  d.changes.set('1', 'owned');
  d.changes.set('2', 'installed');
  assert.equal(draft.preview(d).items.get('1').mods, undefined);
  d.changes.set('1', 'installed');
  assert.equal(draft.preview(d).items.get('1'), card.games[0]);
  d.changes.set('1', '');
  assert.deepEqual([...draft.preview(d).items.keys()], ['2']);
  const empty = draft.create();
  assert.match(draft.preview(empty).error, /选一款/);
  empty.changes.set('4', 'owned');
  assert.equal(draft.preview(empty).added, 1);
});

test('combined game and mod limits are checked on the final selection without truncation', () => {
  const range = (count, mods) => Array.from({ length: count }, (_, i) =>
    game({ id: String(i + 1), mods: Array.from({ length: mods }, (_, k) => tool({ key: 'ws:' + (k + 1) })) }));
  const d = draft.create({ games: range(2000, 0) }, { games: [game({ id: '2001' })] });
  assert.equal(draft.preview(d).items.size, 2001);
  assert.match(draft.preview(d).error, /2000/);
  d.changes.set('1', '');
  assert.equal(draft.preview(d).error, '');
  const old = { games: [...range(12, 400), game({ id: '13', mods: range(1, 200)[0].mods })] };
  const large = draft.create(old, { games: [game({ id: '14' })] });
  assert.match(draft.preview(large).error, /5000/);
  large.changes.set('14', 'owned');
  assert.equal(draft.preview(large).error, '');
});

test('the three-player preview uses the same decisions and never mutates the library', () => {
  const g = Object.freeze({ name: 'PEAK' });
  const first = example(g);
  assert.equal(first.rows[0].check.diff, 1);
  assert.equal(first.rows[0].check.build, true);
  assert.equal(first.rows[1].check.diff, 0);
  assert.equal(first.rows[1].check.unknown, 1);
  assert.match(checklist(first, { demo: true }), /^【示例】/);
  assert.doesNotMatch(checklist(first), /松针|山茶|山顶指南针/);
  first.rows.length = 0;
  assert.equal(example(g).rows.length, 2);
});

test('empty, withheld and partial inventories are distinct', () => {
  const empty = game({ mods: [] });
  assert.equal(compare(empty, empty).uncertain, false);
  assert.equal(compare(game(), empty).diff, 1);
  for (const changes of [{ mods: null }, { mods: [], partial: true }]) {
    for (const [a, b] of [[game(), game(changes)], [game(changes), game()]]) {
      const brief = compare(a, b);
      const full = compare(a, b, true);
      assert.ok(brief.uncertain && full.uncertain);
      assert.equal(brief.diff, 0);
      assert.equal(full.diff, 0);
      assert.equal(full.items[0].kind, 'unknown');
    }
  }
});

test('partial scans preserve definite file differences but do not invent missing files', () => {
  const peer = game({ mods: [tool({ hash: 'b'.repeat(64) })], partial: true });
  const host = game({ mods: [tool(), tool({ key: 'smapi:extra' })] });
  const c = compare(host, peer, true);
  assert.equal(c.diff, 1);
  assert.equal(c.unknown, 1);
  assert.equal(c.items[0].status, '文件不同');
  assert.equal(c.items[1].status, '好友未读全');
});

test('same file and conflicting labels prompt review instead of claiming different files', () => {
  const c = compare(game(), game({ mods: [tool({ v: '3' })] }), true);
  assert.equal(c.diff, 0);
  assert.ok(c.uncertain);
  assert.equal(c.items[0].status, '版本标注不同');
});

test('compare the strongest evidence available on both sides', () => {
  const cmp = (x) => compare(game(), game({ mods: [tool(x)] }), true).items[0].status;
  assert.equal(cmp({}), '文件相同');
  assert.equal(cmp({ hash: '' }), '版本相同');
  assert.equal(cmp({ hash: '', v: '2.3' }), '版本不同');
  assert.equal(cmp({ hash: '', v: '' }), '未知版本');
  assert.equal(cmp({ hash: 'b'.repeat(64) }), '文件不同');
});

test('a pending per-item update prevents a clean result even without a game update flag', () => {
  const c = compare(game(), game({ mods: [tool({ update: true })] }), true);
  assert.ok(c.updated);
  assert.ok(c.uncertain);
  assert.equal(c.same, 0);
  assert.equal(c.items[0].status, '待更新');
});

test('build and mod evidence remain independent', () => {
  const c = compare(game(), game({ build: '202', mods: null }));
  assert.ok(c.build && c.uncertain);
  assert.equal(c.diff, 0);
  assert.ok(compare(game(), game({ build: '' })).uncertain);
  assert.ok(compare(game(), { state: 'owned' }).uncertain);
  assert.ok(compare(undefined, game()).uncertain);
  assert.ok(compare(game(), undefined).uncertain);
});

test('anonymized checklist exposes only selected fields', () => {
  const e = party();
  const basic = checklist(e);
  assert.match(basic, /队友 1 · 核对 1 项/);
  assert.doesNotMatch(basic, /SampleNick|SampleMod/);
  const withName = checklist(e, { names: true });
  assert.match(withName, /SampleNick/);
  assert.doesNotMatch(withName, /SampleMod/);
  const withMods = checklist(e, { mods: true });
  assert.match(withMods, /SampleMod（队友未检出）/);
  assert.doesNotMatch(withMods, /SampleNick/);
  for (const t of [basic, withName, withMods, checklist(e, { names: true, mods: true })]) {
    assert.doesNotMatch(t, /abc123|aaaaaa|tool\.dll/);
  }
});

test('multiplayer checklist separates installation, game builds and missing replies', () => {
  const e = party({
    fit: false, guest: 2, n: 7, rows: [
      player('One', game({ build: '202', mods: null })),
      player('Two', { state: 'owned' }),
      player('Three', undefined),
      player('Four', game()),
    ],
  });
  const plan = checklist(e, { demo: true, mods: true });
  assert.match(plan, /^【示例】/);
  assert.match(plan, /人数上限/);
  assert.match(plan, /队友 1 · 未附模组清单.*101.*202/);
  assert.match(plan, /队友 2 · 已拥有，请先安装/);
  assert.match(plan, /队友 3 · 清单未列出/);
  assert.match(plan, /队友 4 · 已查项目未见差异/);
  assert.match(plan, /另有 2 位队友/);
  assert.doesNotMatch(plan, /SampleMod/);
});

test('long lists are bounded per player, and imported labels cannot add lines', () => {
  const mods = Array.from({ length: 400 }, (_, i) =>
    tool({ key: 'bep:' + i, name: 'Entry\u2028' + i }));
  const e = party({ h: game({ mods }), rows: [player('X\nY', game({ mods: [] }))] });
  const plan = checklist(e, { names: true, mods: true });
  assert.match(plan, /X Y · 核对 400 项/);
  assert.equal(plan.match(/Entry /g).length, 12);
  assert.match(plan, /另有 388 项/);
});
