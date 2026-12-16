import {series, events, comparison, readTotal} from './counters.js';
const zh = document.documentElement.lang.startsWith('zh');
const t = (a,b) => zh ? a : b;
const byId = id => document.getElementById(id);
const pref = series + '.snapshot';
const labels = {
  empty:t('暂无','None'), unknown:t('未知','Unknown'), lost:t('回退','Drop'),
  initial:'—'
};
const stamp = time => new Date(time + 8*3600000).toISOString().slice(0,19).replace('T',' ') + ' UTC+8';
let saved = load(), current;
let canSave = false;
function load() {
  try {
    const obj = JSON.parse(localStorage.getItem(pref));
    if (obj?.series !== series || !Number.isSafeInteger(obj.time) ||
        obj.time <= 0 || obj.time > Date.now()) return null;
    for (const name of events) {
      const row = obj.counts[name];
      if (row?.state === 'empty' && row.value === null) continue;
      if (row?.state !== 'ok' || !Number.isSafeInteger(row.value) || row.value < 0) return null;
    }
    return obj;
  } catch { return null; }
}
function display() {
  let lost = false, failed = 0;
  for (const name of events) {
    const r = current.counts[name], diff = comparison(r, saved?.counts[name]);
    const [value, delta] = document.querySelectorAll('[data-event="'+name+'"] td');
    value.dataset.state = r.state;
    value.textContent = r.state === 'ok' ? r.value.toLocaleString('en-US') : labels[r.state];
    delta.dataset.state = diff.state;
    delta.classList.toggle('gain', diff.delta > 0);
    delta.textContent = diff.delta == null ? labels[diff.state] : (diff.delta > 0 ? '+' : '') + diff.delta.toLocaleString('en-US');
    if (diff.state === 'lost') lost = true;
    if (r.state === 'unknown') failed++;
  }
  const message = [];
  if (failed) message.push(t(failed+' 项未能读取', failed+' unavailable'));
  if (lost) message.push(t('计数回退，请先核实','Totals dropped. Check before comparing.'));
  if (!lost && !failed) message.push(t('已读取','Updated'));
  byId('status').textContent = message.join(' · ') + ' · ' + stamp(current.time);
  byId('status').classList.toggle('warn',!!failed || lost);
  byId('baseline').textContent = saved
    ? t('本机对照 · ','Local baseline · ') + stamp(saved.time)
    : t('保存一份本机对照，下次查看新增次数。','Save a local baseline to compare on your next visit.');
  canSave = !failed && !lost;
  byId('pin').disabled = !canSave || saved?.time === current.time;
  byId('clear').hidden = !saved;
  byId('clear').disabled = false;
  byId('copy').disabled = false;
  byId('manual').hidden = true;
  byId('manual').value = '';
}
async function refresh() {
  for (const id of ['refresh','copy','pin','clear']) byId(id).disabled = true;
  byId('status').textContent = t('正在读取公开计数…','Reading public counters…');
  byId('notice').textContent = '';
  byId('manual').hidden = true;
  for (const td of document.querySelectorAll('td')) td.textContent = '—';
  const pairs = await Promise.all(events.map(async name => [name, await readTotal(name)]));
  current = {series, time:Date.now(), counts:Object.fromEntries(pairs)};
  saved = load();
  display();
  // Leave room for other readers behind the same network address.
  setTimeout(() => { byId('refresh').disabled = false; }, 11000);
}
byId('pin').addEventListener('click', () => {
  if (!canSave) return;
  try {
    localStorage.setItem(pref,JSON.stringify(current));
    saved = load();
    if (saved?.time !== current.time) throw new Error();
    display();
    byId('notice').textContent = t('对照已保存在本机。','Baseline saved on this device.');
  } catch {
    byId('notice').textContent = t('无法保存。请复制统计摘要。','Storage unavailable. Copy the summary instead.');
  }
});
byId('clear').addEventListener('click', () => {
  try {
    localStorage.removeItem(pref);
    saved = null;
    display();
    byId('notice').textContent = t('本机对照已清除，公开计数保持不变。','Local baseline removed. Public totals are unchanged.');
  } catch { byId('notice').textContent = t('无法清除本机对照。','Could not remove the baseline.'); }
});
byId('copy').addEventListener('click', async () => {
  const report = [t('游匣 · 自愿参与的操作次数','Youxia · Opt-in action counts'), byId('status').textContent];
  if (saved) report.push(byId('baseline').textContent);
  for (const row of document.querySelectorAll('[data-event]')) {
    const [value,delta] = row.querySelectorAll('td');
    report.push([row.querySelector('a').textContent, value.textContent, ...(saved ? [delta.textContent] : [])].join('  '));
  }
  report.push(t('次数可能重复，不代表玩家人数。','Repeat actions are possible. Unique players are unknown.'));
  const summary = report.join('\n');
  try {
    await navigator.clipboard.writeText(summary);
    byId('notice').textContent = t('统计摘要已复制。','Summary copied.');
  } catch {
    const field = byId('manual');
    field.value = summary;
    field.hidden = false;
    field.focus();
    field.select();
    byId('notice').textContent = t('请手动复制下方摘要。','Copy the summary below.');
  }
});
byId('refresh').addEventListener('click',refresh);
refresh();
