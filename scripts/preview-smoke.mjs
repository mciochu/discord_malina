import http from 'node:http';
import { readFile, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { join, extname, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const root = resolve(import.meta.dirname, '..');
import { defaults as onboardingDefaults } from '../src/onboarding.js';
import { defaults as activityDefaults } from '../src/activity.js';
import { configDefault as automodDefaults } from '../src/modules/automod.js';
import { migrationPlan } from '../src/replacement-plan.js';
const dir = tmpdir();
const id = '123456789012345678',
  cat = '223456789012345678';
const channels = [
  { id: cat, type: 'GuildCategory', name: 'INFORMACJE', position: 0, parentId: null },
  ...[
    'regulamin',
    'lobby',
    'boosts',
    'weryfikacja',
    'auto-role',
    'level-up',
    'logi-ogólne',
    'logi-wiadomości',
    'logi-głosowe',
    'logi-użytkownicy',
    'muzyka',
    'streamy',
    'kody',
    'nowości',
    'pomoc',
    'wspólne-granie',
    'komendy',
  ].map((name, i) => ({
    id: String(323456789012345678n + BigInt(i)),
    name,
    type: 'GuildText',
    position: i,
    parentId: cat,
    topic: 'Kanał serwera',
    slowmode: 0,
  })),
  {
    id: '423456789012345678',
    type: 'GuildVoice',
    name: 'Pogaduchy',
    position: 0,
    parentId: cat,
    bitrate: 64000,
    userLimit: 0,
  },
].map((c) => ({ ...c, view: true, manage: true, send: true, history: true }));
const guild = {
  id,
  name: 'Próbny serwer',
  memberCount: 46,
  administrator: true,
  modules: JSON.parse(await readFile(root + '/src/modules/manifest.json', 'utf8')).map((m) => ({
    ...m,
    enabled: false,
    state: 'ok',
  })),
  inventory: {
    server: {
      id,
      name: 'Próbny serwer',
      memberCount: 46,
      maxBitrate: 96000,
      afkChannelId: null,
      afkTimeout: 300,
      systemChannelId: null,
    },
    permissions: ['Administrator'],
    roles: [
      {
        id: '623456789012345678',
        position: 1,
        name: 'Moderator',
        permissions: ['ViewChannel'],
        editable: true,
        managed: false,
        color: 123,
        hoist: false,
        multiColor: false,
      },
    ],
    channels,
  },
  history: [],
};
guild.inventory.roles.push(
  {
    id: '623456789012345679',
    name: 'Nowy członek',
    permissions: ['MentionEveryone'],
    editable: false,
    managed: false,
    position: 2,
  },
  {
    id: '623456789012345680',
    name: 'Zweryfikowany',
    permissions: [],
    editable: false,
    managed: false,
    position: 3,
  },
  { id: '623456789012345681', name: 'Martine', permissions: [], editable: false, managed: true, position: 4 }
);
import { catalog } from '../web/blueprints.js';
import { catalogFor } from '../src/enka-sync.js';
import { previewData, drafts } from '../src/preview.js';
const storage = drafts();
for (const m of guild.modules) m.enabled = true;
guild.inventory.channels[1].view = guild.inventory.channels[1].send = true;
const writes = [];
const types = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.woff2': 'font/woff2',
};
let loggedIn = true;
const auditCalls=[];
const server = http.createServer(async (req, res) => {
  try {
    const path = new URL(req.url, 'http://127.0.0.1').pathname;
    if (path === '/api/session') {
      res.setHeader('content-type', 'application/json');
      return res.end(
        JSON.stringify({
          loggedIn,
          oauth: true,
          username: 'Test',
          csrf: 'mock',
          guilds: [{ id, name: guild.name }],
        })
      );
    }
    if(path==='/api/guilds/'+id+'/tiktok-integration'){
      await new Promise(resolve=>setTimeout(resolve,150));
      res.setHeader('content-type','application/json');
      return res.end(JSON.stringify({version:1,profile:'dretwyandrzej',automatic:true,rankDiscord:false,linkDiscord:false,keyConfigured:true,
        connection:{state:'connected',live:true,viewers:0,viewerQuality:'fresh',viewerObservedAt:Date.parse('2026-12-27T18:05Z'),connectedAt:Date.parse('2026-12-27T18:00Z'),checkedAt:Date.parse('2026-12-27T18:05Z')},board:{available:true,metric:'ranked',period:'all',since:'',until:'2026-12-27',quality:{version:2,stableMessages:100,nicknameMessages:20,unnamedMessages:3},entries:Array.from({length:10},(_,i)=>({name:i===0?'TestWidz':i===1?'BardzoDługaNazwaWidza_ABC123456789012345678901234567890123':'Widz '+(i+1),identity:i===1?'nickname':'verified',profileKey:'testviewer'+i,messages:324-i*27,ranked:324-i*27,lives:12-i,likes:142-i*10,gifts:i,shares:1,trend:i%3===0?2:i%3===1?-1:null,first:'2026-12-01',last:'2026-12-27',daily:[{day:'2026-12-25',messages:12,ranked:12},{day:'2026-12-26',messages:40,ranked:40},{day:'2026-12-27',messages:28,ranked:28}]}))},card:{revision:1,channel:'',message:'',profile:'dretwyandrzej',period:'week',metric:'ranked',status:'off'},rankChannels:[{id:channels[1].id,name:'ranking'}],analytics:{available:true,recordingHealth:{state:'incomplete',lastCommit:Date.parse('2026-12-27T18:05Z'),observedGap:true},legacyArchive:{state:'complete',imported:108,overlap:4,unresolved:2,invalid:0,files:3,completedFiles:3,changedFiles:0},ranking:[{name:'TestWidz',messages:10,ranked:8,lives:2,likes:4,gifts:1,shares:1}],sessions:Array.from({length:7},(_,i)=>({started:Date.parse('2026-12-27T18:00Z')-i*86400000,last:Date.parse('2026-12-27T18:05Z')-i*86400000,ended:null,peak:10,messages:10}))}}));
    }
    if(path==='/api/guilds/'+id+'/tiktok-audit'){
      const chunks=[];for await(const chunk of req)chunks.push(chunk);
      const body=JSON.parse(Buffer.concat(chunks).toString('utf8')||'{}');
      auditCalls.push(body);await new Promise(resolve=>setTimeout(resolve,200));
      const data=body.action==='messages'?{available:true,viewer:{name:'TestWidz',identity:'account',position:1,messages:324},recorded:324,matched:324,duplicates:0,unranked:0,invalid:0,partial:false,rows:[{at:Date.now(),text:'Testowa wiadomość, <script>bez HTML</script>',source:'WSS v2',ref:'abcdef012345'}],more:true}:{available:true,profile:'dretwyandrzej',sessions:[{key:'testsession',started:Date.now(),ended:null}],viewers:[{key:'testviewer0',name:'TestWidz',identity:'account',position:1,messages:324}],more:false};
      res.setHeader('content-type','application/json');return res.end(JSON.stringify(data));
    }
    if(path==='/api/guilds/'+id+'/tiktok-announcements'){
      res.setHeader('content-type','application/json');
      return res.end(JSON.stringify({version:0,enabled:false,profile:'',selectedProfile:'dretwyandrzej',channel:'',mention:'none',role:'',waiting:true,channels:[{id:'123456789012345679',name:'streamy'}],roles:[],last:null}));
    }
    if (path === '/api/guilds/' + id) {
      res.setHeader('content-type', 'application/json');
      return res.end(
        JSON.stringify({
          ...previewData(guild, storage),
          enka: { ...catalogFor(fetch).status(), checked: Date.now() },
          natural: {
            version: 0,
            genshin: true,
            stream: false,
            brain: true,
            brainChannel: '',
            channels: Object.fromEntries(
              ['uid', 'genshin', 'pomoc', 'flex', 'kody', 'nowosci', 'coop', 'stream'].map((k, i) => [
                k,
                i === 7 ? '' : channels[i + 1].id,
              ])
            ),
          },
        })
      );
    }
    if (req.method !== 'GET') {
      writes.push(path);
      if (path === '/api/guilds/' + id + '/draft') {
        let raw = '';
        for await (const chunk of req) raw += chunk;
        return res.end(JSON.stringify(storage.save(id, JSON.parse(raw), guild.inventory)));
      }
    }
    if (req.method !== 'GET') {
      res.writeHead(405);
      return res.end();
    }
    const file = ['/src/channel-order.js', '/src/templates.js'].includes(path)
      ? root + path
      : resolve(root + '/web', '.' + (path === '/' ? '/index.html' : path));
    if (
      !file.startsWith(root + '/web/') &&
      !['/src/channel-order.js', '/src/templates.js'].includes(file.slice(root.length))
    ) {
      res.writeHead(404);
      return res.end();
    }
    res.setHeader('content-type', types[extname(file)] || 'application/octet-stream');
    res.end(await readFile(file));
  } catch {
    res.writeHead(404);
    res.end();
  }
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const profile = await mkdtemp(join(tmpdir(), 'malina-visual-'));
const chrome = process.env.MALINA_TEST_CHROME;
assert.ok(chrome, 'MALINA_TEST_CHROME required');
const proc = spawn(
  chrome,
  [
    '--headless',
    '--disable-gpu',
    '--disable-dev-shm-usage',
    '--remote-debugging-port=0',
    '--user-data-dir=' + profile,
    'about:blank',
  ],
  {
    stdio: ['ignore', 'ignore', 'pipe'],
    env: {
      ...process.env,
      LD_LIBRARY_PATH: process.env.MALINA_TEST_BROWSER_LIBS || process.env.LD_LIBRARY_PATH || '',
    },
  }
);
try {
  const endpoint = await new Promise((ok, fail) => {
    const timeout = setTimeout(() => fail(Error('Chrome startup timed out')), 8000);
    let buf = '';
    proc.stderr.on('data', (d) => {
      buf += d;
      const m = buf.match(/DevTools listening on (ws:\/\/[^\s]+)/);
      if (m) {
        clearTimeout(timeout);
        ok(m[1]);
      }
    });
    proc.on('exit', (code) => {
      clearTimeout(timeout);
      fail(Error('Chrome exit ' + code + ': ' + buf.slice(-1000)));
    });
  });
  const u = new URL(endpoint);
  const pages = await (await fetch('http://' + u.host + '/json/list')).json();
  const ws = new WebSocket(pages.find((x) => x.type === 'page').webSocketDebuggerUrl);
  await new Promise((ok, fail) => {
    ws.addEventListener('open', ok, { once: true });
    ws.addEventListener('error', fail, { once: true });
  });
  let seq = 0;
  const pending = new Map(),
    errors = [];
  ws.addEventListener('message', (e) => {
    const x = JSON.parse(e.data);
    if (x.id && pending.has(x.id)) {
      const [ok, fail] = pending.get(x.id);
      pending.delete(x.id);
      x.error ? fail(Error(JSON.stringify(x.error))) : ok(x.result);
    } else if (x.method === 'Runtime.exceptionThrown') errors.push(x.params.exceptionDetails.text);
  });
  const call = (method, params = {}) =>
    new Promise((ok, fail) => {
      const n = ++seq;
      pending.set(n, [ok, fail]);
      ws.send(JSON.stringify({ id: n, method, params }));
    });
  const run = async (expression) => {
    const x = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (x.exceptionDetails) throw Error(JSON.stringify(x.exceptionDetails));
    return x.result.value;
  };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  await call('Runtime.enable');
  await call('Page.enable');
  for (const [width, height, label] of [
    [1440, 1000, 'desktop'],
    [390, 844, 'mobile'],
    [768, 1024, 'tablet'],
    [1920, 1080, 'wide'],
    [320, 740, 'narrow'],
  ]) {
    await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await call('Page.navigate', { url: 'http://127.0.0.1:' + server.address().port + '/' });
    for (let i = 0; i < 50; i++) {
      await sleep(100);
      if (await run('!!document.querySelector("nav button")')) break;
    }
    const nav = await run('Array.from(document.querySelectorAll("nav button"),b=>b.textContent.trim())');
    const pick = (selector, name) =>
      run(
        'Array.from(document.querySelectorAll(' +
          JSON.stringify(selector) +
          ')).find(b=>b.textContent.trim()===' +
          JSON.stringify(name) +
          ').click()'
      );
    assert.deepEqual(nav,['Przegląd','Kanały','Role i uprawnienia','Ustawienia','Ogłoszenia i wydarzenia','Historia i kopie','Bezpieczeństwo','Moderacja','Powitania','Aktywność','Interakcje','Genshin','TikTok LIVE']);
    assert.ok(!nav.some(name=>['Zasoby','Laboratorium','Moduły','Migracja','Uprawnienia','Archiwum','AutoMod','Społeczność','Wydarzenia','Muzyka','Gaming'].includes(name)));
    assert.equal(await run('document.querySelector("nav a.live-link")?.getAttribute("href")'), '/live?guild='+id);
    for (const name of nav) {
      await pick('nav button', name);
      await sleep(20);
      assert.equal(await run('document.querySelector("main").dataset.section'), name, JSON.stringify(errors));
      if(name==='Ustawienia'||name==='TikTok LIVE'){
        const expected=name==='Ustawienia'?'Integracja TikTok':'Ranking aktywności TikTok';
        for(let i=0;i<30;i++){
          if(await run('document.querySelector(".tiktok-workspace")?.getAttribute("aria-busy")==="false" && document.querySelector("main").innerText.includes('+JSON.stringify(expected)+')'))break;
          await sleep(50);
        }
        assert.ok(await run('document.querySelector("main").innerText.includes('+JSON.stringify(expected)+')'));
        if(name==='Ustawienia'){
          for(let i=0;i<30;i++){if(await run('document.querySelector("main").innerText.includes("Kanał pasujący do")'))break;await sleep(50);}
          assert.ok(await run('document.querySelector("main").innerText.includes("Powiadomienia i podsumowania LIVE")'));
          assert.ok(await run('document.querySelector("main").innerText.includes("Kanał pasujący do")'));
        }
        if(name==='TikTok LIVE'){
          assert.ok(await run('!document.querySelector(".draft") && !document.querySelector("main").innerText.includes("Próba transmisji")'));
          assert.ok(await run('document.querySelector("main").innerText.includes("TestWidz")'));
          assert.ok(await run('document.querySelector(".rank-table-row")?.innerText.includes("TestWidz")'));
          assert.equal(await run('document.querySelectorAll(".rank-table").length'),1);
          assert.equal(await run('document.querySelectorAll(".rank-table-row").length'),10);
          assert.equal(await run('document.querySelectorAll(".rank-compact-medal").length'),3);
          assert.ok(await run('document.querySelectorAll(".rank-table-row")[1].innerText.includes("Niezweryfikowany nick")'));
          assert.ok(await run('Array.from(document.querySelectorAll(".rank-table,.rank-table-row,.rank-controls"),x=>x.scrollWidth<=x.clientWidth+2).every(Boolean)'));
          assert.ok(await run('Array.from(document.querySelectorAll(".tt-live-stat")).some(x=>x.innerText.includes("Widzowie")&&x.innerText.endsWith("0")) && document.querySelector(".tt-live-status").innerText.includes("Zapis niepełny")'));
          assert.equal(await run('document.querySelectorAll(".tt-archive-row").length'),5);
          await run('document.querySelector("[data-rank-focus=archive-toggle]").click()');
          assert.equal(await run('document.querySelectorAll(".tt-archive-row").length'),7);
          if(process.env.MALINA_SHOTS){
            await run('document.querySelector(".rank-workspace").scrollIntoView({block:"start"})');
            await sleep(100);
            await writeFile(join(process.env.MALINA_SHOTS,'ranking-'+label+'.png'),Buffer.from((await call('Page.captureScreenshot',{format:'png'})).data,'base64'));
          }

          assert.ok(await run('Array.from(document.querySelectorAll(".rank-tabs button"),b=>b.textContent).join("|").includes("Stali bywalcy")'));
          assert.ok(await run('document.querySelector("main").innerText.includes("Karta TOP 10 na Discordzie")'));
          await run('document.querySelector(".rank-table-toggle").click()');
          assert.ok(await run('!!document.querySelector(".rank-details progress")&&document.querySelectorAll(".rank-details").length===1'));
          await run('document.querySelectorAll(".rank-table-toggle")[1].click()');
          assert.equal(await run('document.querySelectorAll(".rank-details").length'),1);
          await run('document.querySelector(".rank-table-toggle").click()');
          assert.ok(await run('document.querySelector(".rank-quality").textContent.includes("Bez nazwy")'));
          assert.ok(await run('Array.from(document.querySelectorAll(".rank-explainer"),d=>d.textContent).some(t=>t.includes("Starsze archiwum czatu")&&t.includes("Zaimportowane wiadomości"))'));
          await run('window.__liveMain=document.querySelector("main");window.__rankNode=document.querySelector(".rank-workspace");document.querySelector(".page-refresh").click()');
          assert.ok(await run('document.querySelector("main")===window.__liveMain && document.querySelector(".rank-table-row")?.innerText.includes("TestWidz")'));
          for(let i=0;i<30;i++){if(await run('document.querySelector(".tiktok-workspace")?.getAttribute("aria-busy")==="false"'))break;await sleep(50);}
          assert.ok(await run('document.querySelector("main")===window.__liveMain && document.querySelector(".rank-workspace")===window.__rankNode && !!document.querySelector(".rank-details") && !document.querySelector(".draft")'));
          await run('delete window.__liveMain;delete window.__rankNode');
          await run('Array.from(document.querySelectorAll(".rank-details button")).find(b=>b.textContent==="Sprawdź wiadomości").click()');
          for(let i=0;i<40;i++){if(await run('!!document.querySelector(".tt-audit-message")'))break;await sleep(50);}
          assert.ok(await run('document.querySelector(".tiktok-content").hidden && !document.querySelector(".tt-audit").hidden && !!document.querySelector(".tt-audit-viewer")'));
          assert.equal(auditCalls.at(-1).viewer,'testviewer0');
          assert.equal(auditCalls.at(-1).until,'2026-12-27');
          for(let i=0;i<30;i++){if(await run('!!document.querySelector(".tt-audit-message")'))break;await sleep(50);}
          assert.ok(await run('document.querySelector(".tt-audit-message")?.innerText.includes("<script>bez HTML</script>") && !document.querySelector(".tt-audit-message script") && document.querySelector(".tt-audit-detail").innerText.includes("Liczby zgodne")'));
          assert.ok(await run('Array.from(document.querySelectorAll(".tt-audit,.tt-audit-list,.tt-audit-message,.tt-audit-summary"),x=>x.scrollWidth<=x.clientWidth+2).every(Boolean)'));
          const beforeRefresh=auditCalls.length;
          await run('document.querySelector(".page-refresh").click()');
          for(let i=0;i<40;i++){if(auditCalls.length>beforeRefresh&&await run('!!document.querySelector(".tt-audit-message")&&document.querySelector(".tt-audit").getAttribute("aria-busy")==="false"'))break;await sleep(50);}
          assert.ok(auditCalls.length>beforeRefresh);
          assert.equal(auditCalls.at(-1).viewer,'testviewer0');
          assert.equal(auditCalls.at(-1).until,'2026-12-27');
          // Change filters during the delayed response; no stale results, busy resets immediately.
          await run('document.querySelector(".tt-audit-viewer").click();const x=document.querySelector(".tt-audit input[type=date]");x.value="2026-12-20";x.dispatchEvent(new Event("change"))');
          assert.ok(await run('document.querySelector(".tt-audit").getAttribute("aria-busy")==="false"&&!document.querySelector(".tt-audit-message")'));
          await sleep(250);
          assert.ok(await run('!document.querySelector(".tt-audit-viewer")&&!document.querySelector(".tt-audit-message")&&document.querySelector(".tt-audit").getAttribute("aria-busy")==="false"'));
          await run('Array.from(document.querySelectorAll(".tt-audit-filters button")).find(b=>b.textContent==="Pokaż widzów").click();document.querySelector(".tt-audit-tabs button").click()');
          assert.ok(await run('document.querySelector(".tt-audit").hidden && !document.querySelector(".tt-audit-message") && !document.querySelector(".tiktok-content").hidden && document.querySelector(".tt-audit").getAttribute("aria-busy")==="false"'));
          await sleep(250);
          assert.ok(await run('!document.querySelector(".tt-audit-viewer")'));

        }
      }
      if (name === 'Ustawienia') assert.equal(await run('document.querySelectorAll("#module-settings [role=switch]").length'), 7);
      if (name === 'Interakcje') {
        assert.equal(await run('document.querySelectorAll(".nat-map select").length'), 7);
        assert.ok(await run('document.querySelector(".nat-out").innerText.includes("10 godz. 40 min")'));
        assert.ok(await run('document.querySelector(".nat-catalog").innerText.includes("Sprawdzono")'));
        await run(
          'document.querySelector("#natural-input").value="Jaki żywioł ma Columbina?";document.querySelector("#natural-input").dispatchEvent(new Event("input"))'
        );
        assert.ok(await run('document.querySelector(".nat-out").innerText.includes("Hydro")'));
        await run(
          'document.querySelector("#natural-input").value="to zwykła rozmowa";document.querySelector("#natural-input").dispatchEvent(new Event("input"))'
        );
        assert.ok(await run('document.querySelector(".nat-out").innerText.includes("Brak reakcji")'));
        await run(
          'document.querySelector("#natural-room").value="flex";document.querySelector("#natural-room").dispatchEvent(new Event("change"))'
        );
        assert.ok(await run('document.querySelector(".nat-out").innerText.includes("Furina")'));
        assert.ok(await run('document.querySelector(".nat-out").innerText.includes("30.4 CV")'));
        assert.ok(
          await run(
            'document.querySelector(".nat-out").innerText.includes("Golden Troupe  ·  +20".replaceAll("  "," "))'
          )
        );
        await run(
          'document.querySelector("#natural-room").value="uid";document.querySelector("#natural-room").dispatchEvent(new Event("change"))'
        );
        assert.ok(
          await run('document.querySelector(".nat-out").innerText.includes("Zobacz build prywatnie")')
        );
        assert.ok(
          await run(
            'Array.from(document.querySelectorAll(".nat-full strong")).some(x=>x.textContent==="Furina")'
          )
        );
        assert.ok(await run('!document.querySelector(".nat-out").innerText.includes("**")'));
        assert.equal(await run('document.querySelectorAll(".nat-layout [data-dirty=true]").length'), 0);
      }
      const layout = await run('document.documentElement.scrollWidth');
      if (layout > width + 1)
        console.log(
          await run(
            'Array.from(document.querySelectorAll("main *")).filter(x=>x.getBoundingClientRect().right>innerWidth+2).slice(-10).map(x=>[x.tagName,x.className,x.offsetWidth])'
          )
        );
      assert.ok(layout <= width + 1, name + ' overflow ' + layout + '/' + width);
      if(await run('!!document.querySelector("#advanced-plans")')){
        assert.equal(await run('document.querySelector("#advanced-plans").open'),false);
        await run('document.querySelector("#advanced-plans").open=true');
      }
      if(name==='Genshin')assert.ok(await run('!!document.querySelector("#genshin-player-tools")&&!document.querySelector("#advanced-plans").contains(document.querySelector("#genshin-player-tools"))'));
      const pages = Object.entries(catalog).filter(([, v]) => v.section === name);
      for (const [key, d] of pages) {
        if (pages.length > 1) await pick('.draft-tabs button', d.name);
        assert.equal(await run('document.querySelector(".draft").dataset.draft'), key);
        assert.ok((await run('document.documentElement.scrollWidth')) <= width + 1, key + ' overflow');
        if (key === 'genshin') {
          assert.equal(await run('document.querySelectorAll(".genshin-build-table input").length'), 10);
          assert.equal(await run('document.querySelectorAll(".draft-field-help").length'), 12);
        }
        if (key === 'genshin')
          assert.equal(await run('document.querySelectorAll(".command-guide-row").length'), 23);
        const tasks = {
          genshin: [
            ['Porównaj statystyki', 'ATK'],
            ['Policz regenerację', '26 godz. 40 min'],
            ['Policz do progu', 'Do progu: 90'],
            ['Podlicz braki', 'brakuje 6'],
          ],
        };
        for (const [label, expected] of tasks[key] ?? []) {
          await pick(key==='genshin'?'main button':'.draft button', label);
          await sleep(12);
          assert.ok(
            await run(
              (key==='genshin'?'document.querySelector("#genshin-player-tools").innerText.includes(':'document.querySelector(".draft").innerText.includes(') + JSON.stringify(expected) + ')'
            ),
            key + ' ' + label + ' ' + JSON.stringify(errors)
          );
          assert.ok(
            (await run('document.documentElement.scrollWidth')) <= width + 1,
            key + ' trial overflow'
          );
        }

        if (label === 'desktop') {
          if (key === 'onboarding')
            await run(
              '(()=>{const t=document.querySelector("[data-key=welcome]");t.value="Cześć {user}";t.dispatchEvent(new Event("input",{bubbles:true}))})()'
            );
          await pick('.draft button', 'Zapisz szkic');
          for (
            let i = 0;
            i < 60 && !(await run('document.querySelector(".draft").innerText.includes("Szkic nr 1")'));
            i++
          )
            await sleep(30);
          assert.equal(storage.read(id)[key]?.version, 1, key + ' save failure');
          if (process.env.MALINA_SHOTS && key === 'onboarding')
            await writeFile(
              join(process.env.MALINA_SHOTS, key + '-' + label + '.png'),
              Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64')
            );
        } else {
          assert.ok(await run('document.querySelector(".draft").innerText.includes("Szkic nr 1")'), key);
          if (key === 'onboarding')
            assert.equal(await run('document.querySelector("[data-key=welcome]").value'), 'Cześć {user}');
        }
      }
    }
    for(const [old,expected,draft] of [['Laboratorium/templates','Kanały','templates'],['Zasoby/post','Ogłoszenia i wydarzenia','post'],['Uprawnienia/permissions','Role i uprawnienia','permissions'],['Muzyka/music','Ustawienia',null],['TikTok%20LIVE/stream-studio','TikTok LIVE',null],['Zasoby/layout','Kanały',null],['Wydarzenia/event','Ogłoszenia i wydarzenia',null],['Genshin/coop','Genshin',null]]){
      await run('location.hash='+JSON.stringify(old));
      for(let i=0;i<30;i++){if(await run('document.querySelector("main").dataset.section')===expected)break;await sleep(30);}
      assert.equal(await run('document.querySelector("main").dataset.section'),expected);
      if(draft)assert.equal(await run('document.querySelector(".draft").dataset.draft'),draft);
    }
    console.log(label, nav.length, 'sections,', Object.keys(catalog).length, 'drafts');
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(
    writes,
    Object.keys(catalog).map(() => '/api/guilds/' + id + '/draft')
  );
  console.log('Only draft writes.');
  storage.close();
  ws.close();
} finally {
  proc.kill();
  server.close();
  await new Promise((r) => setTimeout(r, 400));
  await rm(profile, { recursive: true, force: true });
}
