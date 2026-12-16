// Shared between the two language pages. Nothing in a room goes over a network API.
const V = 1;
export const MAX_GAMES = 10, MAX_PLAYERS = 16, MAX_LINK = 1900;
const WEEK = 7 * 86400000;
export const PREFIX = 'youxia.party.1.';
export const keyOf = id => PREFIX + id;
const check = (ok, reason = 'invalid') => { if (!ok) throw new Error(reason); };
const digits = /^[A-Za-z0-9_-]{16}$/;
const key = name => name.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim();
export function label(value, limit = 32) {
  check(typeof value === 'string', 'name');
  const clean = value.normalize('NFKC').trim().replace(/\s+/gu, ' ');
  check(clean && [...clean].length <= limit && !/[\p{Cc}\p{Cs}\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/u.test(clean), 'name');
  return clean;
}
export function same(a, b) { return key(a) === key(b); }
function randomId() {
  return base64(crypto.getRandomValues(new Uint8Array(12)));
}
function base64(bytes) {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/, '');
}
function encode(obj) {
  return base64(new TextEncoder().encode(JSON.stringify(obj)));
}
function decode(str) {
  check(typeof str === 'string' && str.length <= MAX_LINK && /^[\w-]+$/.test(str));
  const bytes = Uint8Array.from(atob(str.replace(/-/g,'+').replace(/_/g,'/')), c => c.charCodeAt(0));
  check(base64(bytes) === str);
  return JSON.parse(new TextDecoder('utf-8', {fatal: true}).decode(bytes));
}
function gameList(items) {
  check(Array.isArray(items) && items.length >= 1 && items.length <= MAX_GAMES, 'games');
  const games = items.map(a => label(a));
  check(new Set(games.map(key)).size === games.length, 'duplicate');
  return games;
}
function spec(info) {
  check(Array.isArray(info) && info.length === 5);
  const [v, id, created, size, list] = info;
  check(v === V && typeof id === 'string' && digits.test(id));
  check(Number.isInteger(size) && size >= 2 && size <= MAX_PLAYERS);
  check(Number.isSafeInteger(created) && created > 0 && created <= Date.now() + 86400000);
  const games = gameList(list);
  return {id, created, size, games};
}
export function expired(room) { return Date.now() >= room.created + WEEK; }
function info(r) { return [V, r.id, r.created, r.size, r.games]; }
export function create(games, size) {
  const r = spec([V, randomId(), Date.now(), size, games]);
  return {...r, replies: []};
}
export function invite(r) { return '#join=' + encode(info(r)); }
// A checksum binds the ordering of the choices to this invite. It is not a signature.
function stamp(r) {
  let result = 2166136261;
  for (const c of invite(r)) result = Math.imul(result ^ c.charCodeAt(0), 16777619);
  return (result >>> 0).toString(36);
}
function replyData(obj) {
  check(Array.isArray(obj) && obj.length === 6);
  const [v, id, tag, nick, states, nonce] = obj;
  check(v === V && typeof id === 'string' && digits.test(id));
  check(typeof tag === 'string' && /^[0-9a-z]{1,7}$/.test(tag));
  check(typeof states === 'string' && /^[ynu]{1,10}$/.test(states));
  check(typeof nonce === 'string' && digits.test(nonce));
  return {id, tag, nick: label(nick, 14), states, nonce};
}
export function reply(r, nick, states) {
  const value = [V, r.id, stamp(r), nick, states, randomId()];
  const parsed = replyData(value);
  check(!expired(r), 'expired');
  check(parsed.states.length === r.games.length, 'mismatch');
  return '#reply=' + encode(value);
}
export function parse(hash) {
  check(typeof hash === 'string' && hash.length <= MAX_LINK);
  if (hash.startsWith('#join=')) return {kind: 'join', room: spec(decode(hash.slice(6)))};
  if (hash.startsWith('#reply=')) return {kind: 'reply', value: replyData(decode(hash.slice(7)))};
  if (hash.startsWith('#host=') && digits.test(hash.slice(6))) return {kind:'host', id:hash.slice(6)};
  throw new Error('invalid');
}
export function parseReply(text) {
  check(typeof text === 'string' && text.length < 4096);
  const found = text.match(/#reply=[A-Za-z0-9_-]+/g);
  check(found?.length === 1, 'paste');
  return parse(found[0]).value;
}
export function checkReply(r, value) {
  check(!expired(r), 'expired');
  check(r.id === value.id && stamp(r) === value.tag && value.states.length === r.games.length, 'mismatch');
  const prior = r.replies.findIndex(a => same(a.nick, value.nick));
  check(prior !== -1 || r.replies.length < r.size - 1, 'full');
  return prior;
}
export function accept(r, value) {
  const i = checkReply(r, value);
  const replies = r.replies.slice();
  const entry = {nick:value.nick, states:value.states, nonce:value.nonce};
  replies[i === -1 ? replies.length : i] = entry;
  const updated = {...r, replies};
  // Keep this local milestone through removals. It never enters an invitation or reply.
  if (replies.length + 1 === r.size) updated.fullOnce = true;
  return updated;
}
export function unpack(raw, id) {
  const data = JSON.parse(raw);
  const r = {...spec(info(data)), replies:[]};
  check(r.id === id && Array.isArray(data.replies) && data.replies.length < r.size);
  for (const item of data.replies) {
    const val = replyData([V, r.id, stamp(r), item.nick, item.states, item.nonce]);
    check(val.states.length === r.games.length && !r.replies.some(e => same(e.nick, val.nick)));
    r.replies.push({nick:val.nick, states:val.states, nonce:val.nonce});
  }
  if (data.fullOnce === true || r.replies.length + 1 === r.size) r.fullOnce = true;
  return r;
}
export function tally(r) {
  const players = 1 + r.replies.length;
  return r.games.map((title, i) => {
    const no = [], unknown = [];
    for (const a of r.replies) {
      if (a.states[i] === 'n') no.push(a.nick);
      if (a.states[i] === 'u') unknown.push(a.nick);
    }
    const count = players - no.length - unknown.length;
    return {title, i, count, unknown, no, shared:count === r.size};
  }).sort((a, b) => b.count - a.count || a.no.length - b.no.length || a.i - b.i);
}
