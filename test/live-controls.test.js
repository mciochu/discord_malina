import test from 'node:test';
import assert from 'node:assert/strict';

test('timeline captures at interaction start and never applies old position to a new song', async t => {
  // A tiny local DOM double runs the production player event handlers. No
  // iframe, network or real listener; the only fetch is an injected clock.
  const globals = ['localStorage','document','fetch'];
  const old = Object.fromEntries(globals.map(k => [k, Object.getOwnPropertyDescriptor(globalThis,k)]));
  const set = (k,v) => Object.defineProperty(globalThis,k,{value:v,writable:true,configurable:true});
  set('localStorage', { getItem: () => null, setItem() {} });
  set('document', { addEventListener() {}, removeEventListener() {}, querySelectorAll: () => [] });
  set('fetch', async url => {
    assert.equal(url, '/api/live/time');
    return { json: async () => ({ server: Date.now() }) };
  });
  let deck;
  t.after(() => { deck?.destroy(); for (const k of globals) old[k] ? Object.defineProperty(globalThis,k,old[k]) : delete globalThis[k]; });
  const { player, queueMoveIntent } = await import('../web/live-player.js');
  const make = (_tag, cls, ...kids) => ({
    cls, kids, classList: { add() {}, remove() {}, toggle() {} },
    append(...x) { this.kids.push(...x); },
    replaceChildren(...x) { this.kids = x; },
    setAttribute() {},
  });
  const calls = [], messages = [];
  const song = (id,duration=90) => ({ id,duration,video:'samevideo11',title:'Title' });
  let state = { current:song('a'), queue:[], playing:false, offset:0, anchor:0, votes:0, threshold:3 };
  deck = player({ node:make, button:() => make('button'), admin:true,
    get:() => state, act:(op, args) => calls.push({ op,...args }), notify:msg => messages.push(msg) });
  const find = (el, cls) => el?.cls === cls ? el : el?.kids?.map(x => find(x,cls)).find(Boolean);
  const bar = find(deck.box,'timeline');
  deck.update();
  bar.onpointerdown();
  bar.value = '12';
  bar.oninput();
  state.current = song('b');
  deck.update();
  bar.onchange();
  assert.equal(calls.length,0);
  assert.equal(messages.length,1);
  // A new gesture is safe, even for the same video with a distinct track ID.
  bar.onpointerdown();
  bar.value='16'; bar.oninput(); bar.onchange();
  assert.deepEqual(calls, [{ op:'seek',id:'b',duration:90,seconds:16 }]);
  bar.onpointerdown();
  state.current = song('c');
  deck.update();
  bar.value='21'; bar.oninput(); bar.onchange();
  assert.equal(calls.length,1, 'track switched before first input');
  bar.onkeydown({ key:'ArrowRight',repeat:false });
  bar.value='5'; bar.oninput(); bar.onchange();
  assert.equal(calls.at(-1).id,'c');
  bar.onpointerdown();
  state.current = song('c',100);
  deck.update();
  bar.value='23'; bar.oninput(); bar.onchange();
  assert.equal(calls.length,2, 'duration changed during gesture');
  bar.onpointerdown(); bar.value='25'; bar.oninput(); bar.onpointercancel(); bar.onchange();
  assert.equal(calls.length,2, 'cancelled gesture');
  assert.equal(messages.length,3);
  bar.onpointerdown();
  bar.onpointerup();
  await new Promise(resolve => setTimeout(resolve,10));
  // A release without any change must not leave the stale interaction armed.
  state.current = song('d');
  deck.update();
  bar.value='6'; bar.oninput(); bar.onchange();
  assert.equal(calls.at(-1).id,'d');
  const queue = ['a','b','c'].map(id=>({id}));
  const current = {queue, queueTag:'tag'};
  assert.deepEqual(queueMoveIntent({queueTag:'tag'},current,'a','c'),{queueTag:'tag',id:'a',index:2});
  assert.deepEqual(queueMoveIntent({queueTag:'old'},current,'a','c'),{stale:true});
  assert.deepEqual(queueMoveIntent({ids:['a','b','c']},current,'b','a'),{ids:['a','b','c'],id:'b',index:0});
  assert.deepEqual(queueMoveIntent({ids:['c','b','a']},current,'b','a'),{stale:true});
  assert.equal(queueMoveIntent({queueTag:'tag'},current,'a','a'),null);
  assert.equal(queueMoveIntent({queueTag:'tag'},current,'a','missing'),null);
});
