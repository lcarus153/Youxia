// node --test tests/party*.test.mjs   (no network access)
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {events, endpoint, allowed, createCounter, comparison, readTotal} from '../docs/party/counters.js';
import * as rooms from '../docs/party/room.js';

function env(pathname = '/Youxia/zh/play/') {
  const frame = {};
  return {navigator:{}, top:frame, self:frame,
    location:{origin:'https://lcarus153.github.io', pathname, search:''}};
}
function simulate(body, status=200) {
  return async () => Response.json(body,{status});
}
const missing = {state:'empty',value:null};
const failed = {state:'unknown',value:null};
const valid = value => ({state:'ok',value});

test('only the two published planner routes may opt in',()=>{
  for(const path of ['/Youxia/zh/play/','/Youxia/play/','/Youxia/zh/play/index.html']) assert.equal(allowed(env(path)),true);
  for(const path of ['/Youxia/zh/stats/','/Youxia/','/play/','/Youxia/play/screens','/Youxia/play/index.html.extra']) {
    assert.equal(allowed(env(path)),false);
  }
  const data = env();
  data.location.origin = 'https://example.org';
  assert.equal(allowed(data),false);
  assert.equal(allowed({...env(),top:{}}),false);
});
test('privacy preferences and explicit no-count visits override saved permission',()=>{
  for (const navigator of [{globalPrivacyControl:true},{doNotTrack:'1'},{doNotTrack:'yes'}]) {
    assert.equal(allowed({...env(),navigator}),false);
  }
  const data=env();
  data.location.search='?stats=on&stats=off';
  assert.equal(allowed(data),false);
});
test('reject arbitrary data and every action outside a fixed vocabulary',()=>{
  assert.equal(new Set(events).size,8);
  for (const action of ['hit','info']) {
    for(const key of events) {
      const u = new URL(endpoint(action,key));
      assert.equal(u.hostname,'abacus.jasoncameron.dev');
      assert.equal(u.pathname,'/'+action+'/lcarus153.github.io/youxia-play-v1-'+key);
      assert.equal(u.search+u.hash,'');
    }
    for(const key of ['','__proto__','first?nickname=a','#reply=a',{},42,['view']]) assert.throws(()=>endpoint(action,key));
  }
  assert.throws(()=>endpoint('reset','view'));
});
test('no pre-consent replay, no duplicated views on internal navigation, no cookies or referrer',()=>{
  const sent=[];
  let enabled=false;
  const count=createCounter(()=>enabled,async (url,options)=>sent.push([url,options]));
  count('view');count('created');
  assert.equal(sent.length,0);
  enabled=true;
  for (const event of ['view','view','join','join','reply','bogus','full','full']) count(event);
  enabled=false;
  count('created');
  assert.deepEqual(sent.map(([url])=>url),['view','join','reply','full','full'].map(e=>endpoint('hit',e)));
  for (const [,o] of sent) {
    assert.equal(o.credentials,'omit');
    assert.equal(o.referrerPolicy,'no-referrer');
    assert.equal(o.redirect,'error');
    assert.equal(o.cache,'no-store');
    assert.equal(o.body,undefined);
    assert.equal(o.headers,undefined);
  }
});
test('offline or blocked statistics never throw or retry',async()=>{
  let attempts=0;
  const count=createCounter(()=>true,async()=>{attempts++; throw new Error('offline');});
  assert.doesNotThrow(()=>count('view'));
  assert.doesNotThrow(()=>createCounter(()=>true,()=>{throw Error();})('invite'));
  assert.doesNotThrow(()=>createCounter(()=>{throw Error();})('view'));
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(attempts,1);
});
test('read-only path validates the service, key, counter type and value',async()=>{
  const row={exists:true, is_genuine:true, full_key:'K:lcarus153.github.io:youxia-play-v1-full', value:16};
  const calls=[];
  const result=await readTotal('full',async(url,o)=>{calls.push([url,o]);return Response.json(row);});
  assert.deepEqual(result,valid(16));
  assert.equal(calls.length,1);
  assert.equal(calls[0][0],endpoint('info','full'));
  assert.equal(calls[0][1].credentials,'omit');
  assert.equal(calls[0][1].referrerPolicy,'no-referrer');
  assert.deepEqual(await readTotal('full',simulate({...row,exists:false,value:-1})),missing);
  for(const changes of [{exists:false},{full_key:'other'},{is_genuine:false},{value:'8'},{value:-2},{value:0.5},{value:2**53}]) {
    assert.deepEqual(await readTotal('full',simulate({...row,...changes})),failed);
  }
  assert.deepEqual(await readTotal('full',simulate(row,429)),failed);
  assert.deepEqual(await readTotal('full',async()=>new Response('blocked')),failed);
  assert.deepEqual(await readTotal('full',async()=>{throw Error();}),failed);
});
test('declines, expired keys, read failures and first observations have distinct meanings',()=>{
  assert.deepEqual(comparison(valid(4),valid(1)),{state:'delta',delta:3});
  assert.deepEqual(comparison(valid(1),missing),{state:'first',delta:1});
  assert.equal(comparison(valid(10),undefined).delta,null);
  assert.equal(comparison(failed,valid(10)).state,'unknown');
  assert.equal(comparison(missing,valid(10)).state,'lost');
  assert.equal(comparison(valid(1),valid(7)).state,'lost');
  assert.equal(comparison(missing,missing).state,'empty');
});
test('a filled group keeps its first-completion marker locally through updates and removals',()=>{
  const r=rooms.create(['PEAK'],2);
  const invite=rooms.invite(r);
  const answer=rooms.parse(rooms.reply(r,'A','y')).value;
  const full=rooms.accept(r,answer);
  assert.equal(full.fullOnce,true);
  const changed=rooms.accept(full,rooms.parse(rooms.reply(r,'A','n')).value);
  assert.equal(changed.replies.length,1);
  const saved=rooms.unpack(JSON.stringify({...changed,replies:[]}),r.id);
  assert.equal(saved.fullOnce,true);
  assert.equal(rooms.invite(saved),invite);
  const legacy={...full};delete legacy.fullOnce;
  assert.equal(rooms.unpack(JSON.stringify(legacy),r.id).fullOnce,true);
  assert.equal(rooms.unpack(JSON.stringify(r),r.id).fullOnce,undefined);
});
test('both languages keep counting optional and the dashboard read-only',()=>{
  for(const p of ['','zh/']){
    const read=path=>readFileSync(new URL('../docs/'+p+path+'/index.html',import.meta.url),'utf8');
    const play=read('play'), stats=read('stats');
    for(const doc of [play,stats]) {
      assert.ok(doc.includes("script-src 'self';"));
      assert.ok(doc.includes('name="referrer" content="no-referrer"'));
      assert.doesNotMatch(doc,/<script[^>]+src="https?:/);
    }
    assert.ok(play.includes('connect-src https://abacus.jasoncameron.dev/hit/lcarus153.github.io/;'));
    assert.ok(play.includes('id="count-no"') && play.includes('id="count-yes"'));
    assert.ok(stats.includes('connect-src https://abacus.jasoncameron.dev/info/lcarus153.github.io/;'));
    assert.doesNotMatch(stats,/\/hit\/|consent\.js|app\.js/);
    for(const event of events) assert.ok(stats.includes('href="'+endpoint('info',event)+'"'));
  }
});
