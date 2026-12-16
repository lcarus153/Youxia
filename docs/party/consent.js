// This module is optional. The planner does not import it or wait for a response.
import {allowed, createCounter} from './counters.js';

const key = 'youxia.play.counting.v1';
const ask = document.querySelector('#count-choice');
const controls = document.querySelector('#count-settings');
const change = document.querySelector('#count-change');
const status = document.querySelector('#count-status');
const yes = document.querySelector('#count-yes');
const no = document.querySelector('#count-no');
const zh = document.documentElement.lang.startsWith('zh');
const txt = (cn,en) => zh ? cn : en;
const eligible = allowed(window); // Remember an explicit stats=off even after in-page navigation.
let editing = false, disabled = false;
function preference() {
  if (!eligible || !allowed(window)) return 'blocked';
  try {
    const value = localStorage.getItem(key);
    return value === 'yes' || value === 'no' ? value : 'unset';
  } catch { return 'blocked'; }
}
const count = createCounter(() => !disabled && preference() === 'yes');
function visiblePage() {
  if (document.visibilityState !== 'visible' || document.prerendering || !document.querySelector('#app .scene')) return;
  count('view');
  if (document.querySelector('#nickname')) count('join');
}
function display() {
  const pref = preference();
  const blocked = pref === 'blocked';
  const on = pref === 'yes';
  ask.hidden = blocked || (!editing && pref !== 'unset');
  controls.hidden = false;
  status.textContent = blocked
    ? txt('当前浏览器设置或访问方式已停用计数。','Counting is disabled for this browser or visit.')
    : on ? txt('匿名计数已开启','Anonymous counts on') : txt('匿名计数已关闭','Anonymous counts off');
  change.hidden = blocked || !ask.hidden;
  change.textContent = on ? txt('关闭计数','Turn off') : txt('更改选择','Change choice');
  visiblePage();
}
function choose(on) {
  editing = false;
  try {
    localStorage.setItem(key, on ? 'yes' : 'no');
    if (preference() !== (on ? 'yes' : 'no')) throw new Error();
  } catch {
    // Fail closed even when a previously saved choice can no longer be overwritten.
    disabled = true;
    ask.hidden = true;
    change.hidden = true;
    status.textContent = txt('本页已停用计数。未能保存选择，请检查浏览器存储设置。',
      'Counting is off on this page. Could not save your choice. Check browser storage.');
    return;
  }
  display();
}
yes.addEventListener('click', () => choose(true));
no.addEventListener('click', () => choose(false));
change.addEventListener('click', () => {
  if (preference() === 'yes') return choose(false);
  editing = true;
  display();
  ask.scrollIntoView({block:'center'});
  no.focus({preventScroll:true});
});
document.addEventListener('youxia:step', event => {
  if (!disabled) count(event.detail);
});
window.addEventListener('storage', e => {
  if (!disabled && (e.key === key || e.key === null)) {
    editing = false;
    display();
  }
});
window.addEventListener('pageshow', () => { if (!disabled) display(); });
window.addEventListener('hashchange', visiblePage);
document.addEventListener('visibilitychange', visiblePage);
display();
