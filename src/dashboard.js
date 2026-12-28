import {liveService,liveAsset,serve} from './live/http.js';
import {requestMapping,validateMapping,requestMembers} from './natural-config.js';
import {communityGuild} from '../web/genshin-channels.js';
import {startEnkaSync,catalogFor} from './enka-sync.js';
import {profileLookup} from './enka-profile.js';
import {timingSafeEqual,createHash} from 'node:crypto';
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { realpathSync,statfsSync } from 'node:fs';
import {drafts,previewData} from './preview.js';
import {allowed} from './scope.js';
import { botCall } from './ipc.js';
import { Sessions } from './sessions.js';
import { discordAuth } from './oauth.js';
import { Failure, Expiring, exact, random, requireThat, readBody, snowflake } from './policy.js';

const headers = {
  'Cache-Control': 'no-store',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Cross-Origin-Resource-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Content-Security-Policy':
    "default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; font-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'",
};
const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/style.css', ['style.css', 'text/css']],
  ['/app.js', ['app.js', 'text/javascript']],
  ...['common', 'channels', 'admin', 'suite', 'creator', 'tiktok-integration', 'tiktok-studio', 'tiktok-announcements', 'navigation', 'replacement','blueprints','drafts','simulations','playground','lab','events','command-catalog','command-guide','natural','natural-cards','natural-panel','brain','brain-responses','brain-help','brain-faq','brain-social','brain-composer','brain-joke-intent','brain-conversation','brain-knowledge','brain-game-data','brain-game-facts','brain-topics'].map((name) => ['/' + name + '.js', [name + '.js', 'text/javascript']]),
  ['/src/templates.js', ['../src/templates.js', 'text/javascript']],
  ['/src/channel-order.js', ['../src/channel-order.js', 'text/javascript']],
  ['/natural.css',['natural.css','text/css']],
  ['/drafts.css',['drafts.css','text/css']],
  ['/workspace.css', ['workspace.css', 'text/css']],
  ...['pandemonica', 'cerberus', 'lucifer', 'azazel', 'judgement', 'loremaster', 'justice'].map((name) => [
    '/assets/' + name + '.png',
    ['assets/' + name + '.png', 'image/png'],
  ]),
  ['/assets/malina.png', ['assets/malina.png', 'image/png']],
  ...['archivo-latin', 'archivo-latin-ext', 'barlow-latin', 'barlow-latin-ext'].map((name) => [
    '/assets/' + name + '.woff2',
    ['assets/' + name + '.woff2', 'font/woff2'],
  ]),
]);
// The demonstration gallery is a strict, static allowlist. It never uses the
// authenticated dashboard API or live service; only its own synthetic assets
// may be framed, and that does not alter production headers.
const testVariants=['tabler','shadcn','uiverse','control','mobile'];
const testAssets=new Map([
  ['/testy',['testy/index.html','text/html']],
  ['/testy/',['testy/index.html','text/html']],
  ['/testy/gallery.css',['testy/gallery.css','text/css']],
  ['/testy/gallery.js',['testy/gallery.js','text/javascript']],
  ['/testy/malina.png',['assets/malina.png','image/png']],
  ...testVariants.flatMap(name=>[
    ['/testy/'+name,['testy/'+name+'.html','text/html']],
    ['/testy/'+name+'.css',['testy/'+name+'.css','text/css']],
    ['/testy/'+name+'.js',['testy/'+name+'.js','text/javascript']],
  ]),
]);
async function serveTestAsset(req,res,path){
  const entry=testAssets.get(path);
  requireThat(entry,404);
  const [file,type]=entry;
  const variant=type==='text/html'&&testVariants.some(name=>path==='/testy/'+name);
  const gallery=type==='text/html'&&!variant;
  const body=await readFile(join(import.meta.dirname,'..','web',file));
  res.writeHead(200,{
    ...headers,
    'Content-Type':type==='image/png'?type:type+'; charset=utf-8',
    // Sandboxed previews have opaque origins. Only the public, synthetic
    // lab's fixed resources may be loaded by that origin; production assets
    // keep their same-origin resource policy, as do the lab's HTML documents.
    'Cross-Origin-Resource-Policy':type==='text/html'?'same-origin':'cross-origin',
    'X-Frame-Options':variant?'SAMEORIGIN':'DENY',
    'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'none'; img-src 'self'; font-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'; frame-src "+(gallery?"'self'":"'none'")+"; frame-ancestors "+(variant?"'self'":"'none'"),
  });
  res.end(req.method==='HEAD'?undefined:body);
}
function send(res, status, value, type = 'application/json') {
  const binary = type === 'image/png' || type === 'font/woff2';
  res.writeHead(status, {
    ...headers,
    'Content-Type': binary ? type : type + '; charset=utf-8',
    ...(binary ? { 'Cache-Control': 'public, max-age=3600' } : {}),
  });
  res.end(type === 'application/json' ? JSON.stringify(value) : value);
}
function cookie(res, name, value, ttl) {
  res.appendHeader(
    'Set-Cookie',
    '__Host-' + name + '=' + value + '; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=' + ttl
  );
}
function readCookie(req, name) {
  return req.headers.cookie
    ?.split(/;\s*/)
    .find((s) => s.startsWith('__Host-' + name + '='))
    ?.split('=')[1];
}
function redirect(res, url) {
  res.writeHead(303, { ...headers, Location: url });
  res.end();
}
export function createPanel({ origin, clientId, oauth, liveOptions={}, bot = botCall, sessionPath = ':memory:', preview=true, mapping=requestMapping, members=requestMembers, lookup=profileLookup, draftPath=':memory:', relayKey=process.env.MALINA_STREAM_KEY, relayGuild=process.env.MALINA_STREAM_GUILD }) {
  requireThat(new URL(origin).origin === origin && origin.startsWith('https://') && snowflake(clientId));
  const host = new URL(origin).host;
  // A read-only view is already guarded by a fresh Discord administrator check
  // in the bot process. Do not grant studio access, broaden OAuth scopes, or return
  // this view to listeners; only use its success to authorize the duration exception.
  const canRequestLong=async(guild,actor)=>{
    requireThat(snowflake(guild)&&snowflake(actor),403);
    const view=await bot({op:'view',guild,actor});
    return view?.id===guild;
  };
  const live=liveService({origin,...liveOptions,members,canRequestLong,naturalMapping:mapping});
  const storage=preview?drafts(draftPath):null;
  const samples=[];
  const measure=()=>{try{const info=statfsSync('.');samples.push({at:Date.now(),rss:Math.round(process.memoryUsage().rss/1048576),free:Math.round(100*info.bavail/Math.max(1,info.blocks))});if(samples.length>288)samples.shift()}catch{}};
  const monitoring=preview?setInterval(measure,300000):null;
  if(preview)measure();
  const sessions = new Sessions(sessionPath),
    flows = new Expiring(),
    limits = new Expiring(10000);
  const refreshing = new Map();
  let shuttingDown=false,resourcesClosed=false;
  const valid = (sid, user) => !shuttingDown && sessions.get(sid)?.csrf === user.csrf;
  async function accessFor(sid, user) {
    if (!user.accessUntil || user.accessUntil > Date.now() + 30000) return user;
    requireThat(user.refresh, 401);
    if (!refreshing.has(sid)) {
      const pending = (async () => {
        const next = await oauth.refresh(user.refresh, user.listenerOnly);
        if (!valid(sid, user)) {
          await oauth
            .revoke(next.refresh || next.access, next.refresh ? 'refresh_token' : 'access_token')
            .catch(() => {});
          throw new Failure(401);
        }
        const updated = { ...user, ...next };
        sessions.set(sid, updated, user.sessionUntil - Date.now());
        return updated;
      })();
      refreshing.set(sid, pending);
      pending.finally(() => refreshing.delete(sid)).catch(() => {});
    }
    return refreshing.get(sid);
  }
  const cleanup = setInterval(() => {
    sessions.prune();
    flows.prune();
    limits.prune();
  }, 30000);
  cleanup.unref();
  const server = http.createServer(
    { maxHeaderSize: 12288, requestTimeout: 12000, headersTimeout: 8000 },
    async (req, res) => {
      try {
        requireThat(!shuttingDown,503);
        requireThat(req.headers.host === host && req.url.startsWith('/') && !req.url.startsWith('//'), 403);
        const ip = req.headers['x-real-ip'] || req.socket.remoteAddress;
        const url = new URL(req.url, origin);
        const path = url.pathname;
        const get = req.method === 'GET';
        const head = req.method === 'HEAD';
        const post = req.method === 'POST';
        // Loading the studio and public player on the same connection must not exhaust the API budget.
        const asset = (get || head) && (assets.has(path) || liveAsset(path) || testAssets.has(path));
        limits.hit((asset ? 'asset:' : 'ip:') + ip, 140);
        if(path==='/testy'||path.startsWith('/testy/')){
          requireThat(get||head,405);
          return await serveTestAsset(req,res,path);
        }
        if ((get || head) && (path === '/song-request/' || (path === '/listen' && !url.searchParams.get('id'))))
          return redirect(res, '/song-request');
        if (path === '/overlay' || path.startsWith('/overlay/'))
          requireThat(liveAsset(path) && !url.searchParams.has('test'), 404);
        if ((get || head) && liveAsset(path)) return await serve(req,res,path,headers);
        requireThat(get || post || (head && assets.has(path)), 405);
        if ((get || head) && assets.has(path)) {
          const [file, type] = assets.get(path);
          return send(res, 200, await readFile(join(import.meta.dirname,'..','web',file)), type);
        }
        if(path==='/api/stream-relay'){
          requireThat(!preview,404);
          requireThat(post&&typeof relayKey==='string'&&relayKey.length>=32&&snowflake(relayGuild),404);
          const hash=v=>createHash('sha256').update(v).digest();
          requireThat(typeof req.headers.authorization==='string'&&timingSafeEqual(hash(req.headers.authorization),hash('Bearer '+relayKey)),403);
          limits.hit('stream-relay',120);
          const body=await readBody(req,30000);
          requireThat(body&&typeof body==='object'&&!Array.isArray(body));
          if(body.action==='state'){
            requireThat(Object.keys(body).length===1);
            return send(res,200,await bot({op:'stream-feed-state',guild:relayGuild}));
          }
          if(body.action==='signal')return send(res,200,await bot({op:'stream-signal',guild:relayGuild,input:body}));
          return send(res,200,await bot({op:'stream-feed',guild:relayGuild,input:body}));
        }
        const sid = readCookie(req, 'malina');
        function login(identity, ttl) {
          const key = random();
          sessions.take(sid);
          sessions.set(
            key,
            { ...identity, csrf: random(), sessionUntil: Date.now() + ttl * 1000 },
            ttl * 1000
          );
          cookie(res, 'malina', key, ttl);
        }
        if (get && path === '/auth/discord') {
          limits.hit('login:' + ip, 10);
          const state = random(),
            nonce = random();
          const listenerOnly = url.searchParams.get('next') === 'song-request';
          const liveLogin = url.searchParams.get('next') === 'live';
          const location = oauth.authorize(state, listenerOnly);
          flows.set(nonce, {state, listenerOnly, liveLogin}, 300000);
          cookie(res, 'oauth', nonce, 300);
          return redirect(res, location);
        }
        if (get && path === '/auth/callback') {
          const flow = flows.take(readCookie(req, 'oauth'));
          cookie(res, 'oauth', '', 0);
          const target = flow?.listenerOnly ? '/song-request' : flow?.liveLogin ? '/live' : '/';
          if (!flow || url.searchParams.get('state') !== flow.state || url.searchParams.has('error'))
            return redirect(res, target + '?login=failed');
          try {
            const identity = await oauth.exchange(url.searchParams.get('code'), flow.listenerOnly);
            login({...identity, listenerOnly: flow.listenerOnly}, identity.ttl);
            return redirect(res, target);
          } catch {
            return redirect(res, target + '?login=failed');
          }
        }
        if (post) {
          requireThat(
            req.headers.origin === origin &&
              (!req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin'),
            403
          );
        }
        if (path.startsWith('/auth/') && path !== '/auth/logout') return send(res, 404, { ok: false });
        if(path.startsWith('/api/live/')){
          if (get && path === '/api/live/access') {
            let user=sessions.get(sid);
            if(!user||user.listenerOnly)return send(res,200,{loggedIn:false,oauth:oauth.ready()});
            user=await accessFor(sid,user);
            const memberships=await oauth.guilds(user.access,true);
            requireThat(valid(sid,user),401);
            const candidates=memberships.filter(g=>live.core.access(g.id,user.actor,g));
            const {ids,clientId:app}=await bot({op:'guilds',input:candidates.map(g=>g.id)});
            requireThat(app===clientId&&valid(sid,user),403);
            const guilds=candidates.filter(g=>ids.includes(g.id)).map(({id,name})=>({id,name}));
            return send(res,200,{loggedIn:true,username:user.username,csrf:user.csrf,guilds});
          }
          if (get && path === '/api/live/me') {
            const user = sessions.get(sid);
            return send(res, 200, user
              ? {loggedIn: true, username: user.username, csrf: user.csrf}
              : {loggedIn: false, oauth: oauth.ready()});
          }
          async function listener() {
            const user = sessions.get(sid);
            requireThat(user && snowflake(user.actor), 401);
            requireThat(req.headers['x-csrf-token'] === user.csrf && req.headers['content-type'] === 'application/json', 403);
            await accessFor(sid, user);
            requireThat(valid(sid, user), 401);
            return {actor: {source: 'web', id: user.actor, name: user.username}, active: () => valid(sid, user)};
          }
          async function authenticate(guild) {
            let user=sessions.get(sid);
            requireThat(user,401);
            requireThat(!user.listenerOnly&&snowflake(guild)&&req.headers['x-csrf-token']===user.csrf&&req.headers['content-type']==='application/json',403);
            let membership, role;
            const active=()=>valid(sid,user)&&!!role&&live.core.access(guild,user.actor,membership)===role;
            async function refresh(){
              user=await accessFor(sid,sessions.get(sid) || user);
              membership=(await oauth.guilds(user.access,true)).find(g=>g.id===guild);
              const next=live.core.access(guild,user.actor,membership);
              requireThat(next&&(!role||role===next)&&valid(sid,user),403);
              role=next;
              const view=role==='moderator'?null:await bot({op:'view',guild,actor:user.actor});
              requireThat((role==='moderator'||view?.id===guild)&&active(),403);
              return view;
            }
            const view=await refresh();
            return {user,view,active,refresh,role};
          }
          return await live.handle({req,res,path,ip,headers,send,authenticate,listener});
        }
        let user = sessions.get(sid);
        if (get && path === '/api/session' && (!user || user.listenerOnly))
          return send(res, 200, { loggedIn: false, oauth: oauth.ready() });
        requireThat(user, 401);
        if (post)
          requireThat(
            req.headers['x-csrf-token'] === user.csrf && req.headers['content-type'] === 'application/json',
            403
          );
        if (post && path === '/auth/logout') {
          sessions.take(sid);
          cookie(res, 'malina', '', 0);
          oauth
            .revoke(user.refresh || user.access, user.refresh ? 'refresh_token' : 'access_token')
            .catch(() => {});
          return send(res, 200, { ok: true });
        }
        requireThat(!user.listenerOnly, 403);
        user = await accessFor(sid, user);
        const { actor } = user;
        if (get && path === '/api/session') {
          const candidates = await oauth.guilds(user.access);
          requireThat(valid(sid, user), 401);
          const { ids, clientId: app } = await bot({ op: 'guilds', input: candidates.map((g) => g.id) });
          requireThat(app === clientId, 403);
          const guilds = candidates.filter((g) => ids.includes(g.id));
          requireThat(valid(sid, user), 401);
          return send(res, 200, {
            loggedIn: true,
            username: user.username,
            csrf: user.csrf,
            guilds,
            oauth: oauth.ready(),
          });
        }
        const match =
          /^\/api\/guilds\/([1-9]\d{16,19})(?:\/(profile|draft|natural|toggle|announcements|channels|structure|roles|settings|automation|archive|moderation|undo|audit-page|snapshot-download|permissions|members|member-lookup|discord-audit|servertools|bulk|templates|rules|job-cancel|genshin|stream-studio|stream-state|onboarding|activity|automod|automod-list|music|migration-seed|tiktok-integration|tiktok-announcements|tiktok-audit))?$/.exec(
            path
          );
        requireThat(match, 404);
        const [, guild, op] = match;
        requireThat(op ? post : get, 405);
        const input = post ? await readBody(req, 14000) : undefined;
        const isAdmin = (await oauth.guilds(user.access)).some((g) => g.id === guild);
        requireThat(isAdmin && valid(sid, user), 403);
        requireThat(op!=='music',403);
        if(op==='tiktok-announcements'){
          const view=await bot({op:'view',guild,actor});
          requireThat(view.id===guild&&valid(sid,user),403);
          limits.hit('tiktok-announcements:'+actor,20);
          requireThat(input&&['view','settings'].includes(input.action));
          if(!preview&&input.action==='settings'&&input.config?.enabled)requireThat(!view.suite?.stream?.config?.autoLive,409);
          try{return send(res,200,live.core.liveNotificationSettings(guild,input,{admin:true},view.inventory,()=>valid(sid,user)));}
          catch(e){if(e.live)throw new Failure(e.live==='stale'?409:e.live==='denied'?403:400);throw e;}
        }
        if(!preview&&op==='stream-studio'&&input?.action==='configure'&&input.autoLive)requireThat(!live.core.liveNotificationsManaged(guild),409);
        if(op==='tiktok-audit'){
          limits.hit('tiktok-audit:'+actor,12);
          const view=await bot({op:'view',guild,actor});
          requireThat(view.id===guild&&valid(sid,user),403);
          let result;
          try { result=await live.core.auditTikTok(guild,input,{admin:true},()=>valid(sid,user)); }
          catch(e){if(e.live)throw new Failure(e.live==='denied'?403:400);throw e;}
          // Refresh authority before returning private chat text after async I/O.
          requireThat(valid(sid,user)&&(await oauth.guilds(user.access)).some(g=>g.id===guild),403);
          requireThat(valid(sid,user),403);
          return send(res,200,result);
        }
        if(op==='tiktok-integration'){
          const view=await bot({op:'view',guild,actor});
          requireThat(view.id===guild&&valid(sid,user),403);
          limits.hit('tiktok-integration:'+actor,30);
          requireThat(input&&['view','settings','key','board-config','board-publish','board-pause'].includes(input.action));
          const channels=(view.inventory?.channels||[]).filter(c=>c.type==='GuildText'&&c.send&&c.history&&c.view);
          let result;
          try { result=await live.core.integration(guild,input,{admin:true,source:'web',name:user.username,id:actor},channels,()=>valid(sid,user)); }
          catch(e){ if(e.live)throw new Failure(e.live==='stale'?409:e.live==='denied'?403:400);throw e; }
          requireThat(valid(sid,user),401);
          return send(res,200,result);
        }
        if(op==='natural'){
          requireThat(preview&&guild===communityGuild,403);
          limits.hit('natural:'+actor,15);
          const view=await bot({op:'view',guild,actor});
          requireThat(view.id===guild&&valid(sid,user),403);
          validateMapping(input,id=>view.inventory.channels.some(c=>c.id===id&&c.type==='GuildText'&&c.send&&c.history&&c.view));
          const saved=await mapping({guild,actor,input});
          requireThat(valid(sid,user),401);
          return send(res,200,saved);
        }
        if(preview){
          if(op==='profile'){
            exact(input,['uid']);requireThat(typeof input.uid==='string'&&(input.uid===''||/^[1-9]\d{8,9}$/.test(input.uid)));
            limits.hit('enka:'+actor,6);
            const view=await bot({op:'view',guild,actor});requireThat(view.id===guild&&valid(sid,user),403);
            const result=await lookup(input);requireThat(valid(sid,user),401);
            return send(res,200,result);
          }
          if(!op||op==='draft'){
            if(op)limits.hit('draft:'+actor,24);
            const view=await bot({op:op?'view':url.searchParams.get('fresh')==='1'?'refresh':'view',guild,actor});
            requireThat(view.id===guild&&valid(sid,user),403);
            if(op)return send(res,200,storage.save(guild,input,view.inventory));
            const natural=guild===communityGuild?await mapping({guild,actor,input:null}).catch(()=>null):null;
            requireThat(valid(sid,user),401);
            return send(res,200,{...previewData(view,storage),natural,enka:catalogFor(fetch).status(),monitor:{uptime:Math.round(process.uptime()),samples}});
          }
          requireThat(allowed(op,input),403);
        }else requireThat(op!=='draft',404);
        return send(
          res,
          200,
          await bot({
            op: op || (url.searchParams.get('fresh') === '1' ? 'refresh' : 'view'),
            guild,
            actor,
            input,
          })
        );
      } catch (e) {
        if(shuttingDown){res.destroy();return;}
        if (!res.headersSent) {
          if (e instanceof Failure && e.status === 401 && req.url.startsWith('/api/')) {
            sessions.take(readCookie(req, 'malina'));
            cookie(res, 'malina', '', 0);
          }
          send(res, e instanceof Failure ? e.status : 503, { ok: false });
        } else res.end();
      }
    }
  );
  live.attach(server);
  server.keepAliveTimeout = 5000;
  server.maxConnections = 256;
  function closeResources(){
    if(resourcesClosed)return;
    shuttingDown=resourcesClosed=true;
    clearInterval(cleanup);clearInterval(monitoring);
    try{live.close();}finally{try{storage?.close();}finally{sessions.close();}}
  }
  server.on('close', () => {
    try{closeResources();}catch{console.error('Malina panel shutdown incomplete');}
  });
  let shutdown;
  server.shutdown=()=>{
    if(shutdown)return shutdown;
    shuttingDown=true;
    let error;
    shutdown=new Promise((resolve,reject)=>{
      // Stop accepting requests before releasing resources. SSE and upgraded
      // sockets are closed by live.close; incomplete HTTP bodies cannot stall.
      server.close(e=>error?reject(error):e&&e.code!=='ERR_SERVER_NOT_RUNNING'?reject(e):resolve());
      try{closeResources();}catch(e){error=e;}
      server.closeAllConnections();
    });
    return shutdown;
  };
  return server;
}
// Only the panel entrypoint registers process handlers. Exporting this small
// adapter lets a fixture use the exact shutdown path with a fake receiver.
export function installPanelShutdown(server,stopSync=()=>{}){
  let stopping=false;
  const stop=()=>{
    if(stopping)return;
    stopping=true;
    // Unref keeps a fully drained process free to terminate immediately;
    // otherwise enforce a finite exit even if an unrelated async task stalls.
    const deadline=setTimeout(()=>process.exit(1),5000);deadline.unref();
    try{stopSync();}catch{console.error('Malina background shutdown incomplete');}
    server.shutdown().then(
      ()=>{clearTimeout(deadline);process.exit(0);},
      ()=>{clearTimeout(deadline);console.error('Malina panel shutdown incomplete');process.exit(1);}
    );
  };
  process.on('SIGINT',stop);
  process.on('SIGTERM',stop);
}
if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url) {
  const { PUBLIC_ORIGIN: origin, DISCORD_CLIENT_ID: clientId, DISCORD_CLIENT_SECRET: secret } = process.env;
  const stopSync=startEnkaSync();
  const oauth = discordAuth({ origin, clientId, secret });
  const server = createPanel({ origin, clientId, oauth, liveOptions:{path:'live.sqlite',chatLogDir:'live-chat-logs',gid:process.env.MALINA_LIVE_GID}, sessionPath:'sessions.sqlite',preview:true,draftPath:'drafts.sqlite' });
  installPanelShutdown(server,stopSync);
  server.listen(Number(process.env.MALINA_PORT ?? 8787), '127.0.0.1', () =>
    console.log('Malina panel ready', server.address().port)
  );
}
