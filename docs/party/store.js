import {PREFIX, keyOf, expired, unpack} from './room.js';

const entries = new Map();
let storage;
try {
  const k = PREFIX + 'probe';
  window.localStorage.setItem(k, '1');
  window.localStorage.removeItem(k);
  storage = window.localStorage;
} catch { storage = undefined; }
export const persistent = () => Boolean(storage);
export function get(id) {
  let value;
  try { value = storage ? storage.getItem(keyOf(id)) : entries.get(id); }
  catch { throw new Error('storage'); }
  if (value == null) return null;
  const r = unpack(value, id);
  if (expired(r)) { remove(id); return null; }
  return r;
}
export function list() {
  let ids = [];
  try {
    if (storage) {
      for (let i = 0; i < storage.length; ++i) {
        const k = storage.key(i);
        if (k?.startsWith(PREFIX) && /^[\w-]{16}$/.test(k.slice(PREFIX.length))) ids.push(k.slice(PREFIX.length));
      }
    } else ids = Array.from(entries.keys());
  } catch { throw new Error('storage'); }
  return ids.flatMap(id => {
    try { const r = get(id); return r ? [r] : []; } catch { return []; }
  }).sort((a,b) => b.created - a.created);
}
export function remove(id) {
  try { if (storage) storage.removeItem(keyOf(id)); else entries.delete(id); }
  catch { throw new Error('storage'); }
}
function write(r) {
  if (expired(r)) throw new Error('expired');
  const raw = JSON.stringify(r);
  try {
    if (storage) {
      storage.setItem(keyOf(r.id), raw);
      if (storage.getItem(keyOf(r.id)) !== raw) throw new Error();
    } else entries.set(r.id, raw);
  } catch { throw new Error('storage'); }
}
export function add(r) {
  if (get(r.id)) throw new Error('changed');
  write(r);
}
export async function update(id, change) {
  function modify() {
    const r = get(id);
    if (!r) throw new Error('missing');
    const result = change(r);
    if (result) write(result);
    else remove(id);
    return result;
  }
  if (navigator.locks?.request) return navigator.locks.request(keyOf(id), modify);
  return modify();
}
