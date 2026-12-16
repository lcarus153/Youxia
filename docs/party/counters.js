// The only wire format is a fixed counter name. No client, room or page identifier.
export const events = Object.freeze(['view','created','invite','join','reply','accepted','full','rehost']);
const base = 'https://abacus.jasoncameron.dev/';
const namespace = 'lcarus153.github.io';
export const series = 'youxia-play-v1';

export function endpoint(action, event) {
  if (!['hit','info'].includes(action) || !events.includes(event)) throw new Error('counter');
  return base + action + '/' + namespace + '/' + series + '-' + event;
}
function options() {
  return {method:'GET', credentials:'omit', redirect:'error', referrerPolicy:'no-referrer',
    cache:'no-store', mode:'cors', signal:globalThis.AbortSignal?.timeout?.(10000)};
}
export function allowed(env) {
  const loc = env.location;
  return env.top === env.self && loc.origin === 'https://lcarus153.github.io'
    && /^\/Youxia\/(?:zh\/)?play\/(?:index\.html)?$/.test(loc.pathname)
    && !new URLSearchParams(loc.search).getAll('stats').includes('off')
    && env.navigator.globalPrivacyControl !== true
    && !['1','yes'].includes(env.navigator.doNotTrack)
    && env.doNotTrack !== '1';
}

// Deliberately independent of the group data layer. No queue or retries when offline.
export function createCounter(consented, send = fetch) {
  let viewed = false, joined = false;
  function count(event) {
    try {
      if (!events.includes(event) || !consented()) return;
      if (event === 'view') {
        if (viewed) return;
        viewed = true;
      }
      if (event === 'join') {
        if (joined) return;
        joined = true;
      }
      send(endpoint('hit', event), {...options(), keepalive:true}).catch(() => {});
    } catch { /* Statistics must never prevent a group action. */ }
  }
  return count;
}

// /info has a distinct, machine-readable "missing" state. Never turn a failed
// request or a lost counter into a measured zero.
export async function readTotal(event, read = fetch) {
  try {
    const r = await read(endpoint('info', event), options());
    if (!r.ok || !r.headers.get('content-type')?.toLowerCase().startsWith('application/json')) throw new Error();
    const data = await r.json();
    if (data.full_key !== 'K:' + namespace + ':' + series + '-' + event ||
        data.is_genuine !== true) throw new Error();
    if (data.exists === false && data.value === -1) return {state:'empty', value:null};
    if (data.exists !== true || !Number.isSafeInteger(data.value) || data.value < 0) throw new Error();
    return {state:'ok', value:data.value};
  } catch {
    return {state:'unknown', value:null};
  }
}

export function comparison(current, previous) {
  if (current.state === 'unknown') return {state:'unknown', delta:null};
  if (!previous || previous.state === 'unknown') return {state:'initial', delta:null};
  if (current.state === 'empty') return {state:previous.state === 'ok' ? 'lost' : 'empty', delta:null};
  if (previous.state === 'empty') return {state:'first', delta:current.value};
  if (current.value < previous.value) return {state:'lost', delta:null};
  return {state:'delta', delta:current.value - previous.value};
}
