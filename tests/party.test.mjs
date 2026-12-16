// node --test tests/party.test.mjs (Node 24+)
import test from 'node:test';
import assert from 'node:assert/strict';
import * as p from '../docs/party/room.js';
const room = (size=3) => p.create(['PEAK', 'R.E.P.O.', '星露谷物语'], size);
const reply = (r,nick,states) => p.parse(p.reply(p.parse(p.invite(r)).room, nick, states)).value;

test('invites work without host state and leave previous replies out', () => {
  const r=room();
  const a=p.accept(r,reply(r,'松针','yyn'));
  assert.equal(p.invite(a),p.invite(r));
  assert.equal(p.parse(p.invite(a)).room.replies, undefined);
  assert.equal(a.replies.length,1);
  assert.ok(p.tally(a).every(row=>!row.shared));
  assert.deepEqual(p.unpack(JSON.stringify(a),a.id),a);
});

test('an unknown is distinct from a missing installation', () => {
  const r=room();
  const a=p.accept(p.accept(r,reply(r,'松针','yyn')),reply(r,'山茶','yun'));
  const rows=p.tally(a);
  assert.deepEqual(rows.filter(x=>x.shared).map(x=>x.title),['PEAK']);
  assert.deepEqual(rows[1].unknown,['山茶']);
  assert.deepEqual(rows[2].no,['松针','山茶']);
});

test('duplicates, replacements and group sizes', () => {
  const r=room(2),first=reply(r,' Jack ','ynu'),a=p.accept(r,first);
  assert.deepEqual(p.accept(a,first),a);
  assert.throws(()=>p.accept(a,reply(r,'Jill','yyy')),/full/);
  const b=p.accept(a,reply(r,'ＪＡＣＫ','yyy'));
  assert.equal(b.replies.length,1);
  assert.ok(p.tally(b).every(x=>x.shared));
});

test('cross-group, changed ordering, invalid states and damaged links', () => {
  const r=room(),v=reply(r,'菠萝','yny');
  assert.throws(()=>p.accept(room(),v),/mismatch/);
  assert.throws(()=>p.accept({...r,games:[...r.games].reverse()},v),/mismatch/);
  assert.throws(()=>p.reply(r,'abc','yxu'));
  assert.throws(()=>p.reply(r,'abc','y'));
  assert.throws(()=>p.parse(p.invite(r)+'!!'));
  assert.throws(()=>p.parse('#reply=____'));
  assert.throws(()=>p.parseReply('YX1.not-a-web-reply'));
  const url='https://example.org/play/'+p.reply(r,'菠萝','yny');
  assert.equal(p.parseReply('分享 '+url+'。').nick,v.nick);
  assert.throws(()=>p.parseReply(url+'\n'+url),/paste/);
});

test('limits and Unicode titles', () => {
  assert.throws(()=>p.create([],3));
  assert.throws(()=>p.create(['a','Ａ'],3),/duplicate/);
  assert.throws(()=>p.create(['\u200b'],2));
  assert.throws(()=>p.create(['abc'],17));
  assert.throws(()=>p.create(['abc'],1));
  assert.throws(()=>p.create(['a'.repeat(33)],2));
  assert.throws(()=>p.reply(room(),'名字\u202e','yny'));
  const r=p.create(Array.from({length:10},(_,i)=>'🍊'.repeat(31)+i),16);
  assert.ok(p.invite(r).length + 60 < p.MAX_LINK);
  assert.deepEqual(p.parse(p.invite(r)).room.games,r.games);
});

test('expired rooms reject replies even if a tab stayed open', () => {
  const old=room(),v=reply(old,'过期','yyy');
  old.created-=8*86400000;
  assert.ok(p.expired(old));
  assert.throws(()=>p.reply(old,'迟到','yyy'),/expired/);
  assert.throws(()=>p.accept(old,v),/expired/);
});
