import { randomBytes } from 'node:crypto';
import { check } from './youtube.js';
const snow = value => typeof value === 'string' && /^[1-9]\d{16,19}$/.test(value);
const handle = value => typeof value === 'string' && /^[A-Za-z0-9_.]{2,24}$/.test(value);
const broadcastId = value => typeof value === 'string' && /^\d{8,25}$/.test(value);
const match = (row, active) => active.some(s=>s.profile===row.profile && s.broadcast===row.broadcast);
const ticket = () => randomBytes(18).toString('base64url');
const safeJson = value => { try {return JSON.parse(value||'{}');} catch{return {};} };
const availableChannels = inventory => (inventory?.channels||[])
  .filter(c=>snow(c.id)&&['GuildText','GuildAnnouncement'].includes(c.type)&&c.view&&c.history&&c.send)
  .map(({id,name})=>({id,name:String(name||'').slice(0,100)}));
const availableRoles = (guild,inventory) => (inventory?.roles||[])
  .filter(r=>snow(r.id)&&r.id!==guild&&!r.managed).map(({id,name})=>({id,name:String(name||'').slice(0,100)}));
export function noticeMetadata(raw, now=Date.now()) {
  const clean = (x, max) => typeof x==='string' ? x.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,max) : '';
  const count = v => {const n=typeof v==='string'&&/^\d+$/.test(v)?Number(v):v;return Number.isSafeInteger(n)&&n>=0?n:null;};
  const cdn = x => {
    if(typeof x!=='string'||x.length>1800)return '';
    try{
      const u=new URL(x);
      return u.protocol==='https:'&&!u.username&&!u.password&&!u.port&&
        /(^|\.)(tiktokcdn(?:-[a-z]{2})?\.com|tiktokv\.com|tiktok\.com|byteoversea\.com|ibytedtos\.com)$/i.test(u.hostname)
        ? u.href : '';
    } catch {return '';}
  };
  const mkurl = value => cdn(typeof value==='string'?value:value?.url_list?.[0]||value?.urlList?.[0]);
  let start=count(raw?.start);
  if(start!==null&&start<1e12)start*=1000;
  if(start===null||start<now-7*86400000||start>now+1000)start=null;
  return {title:clean(raw?.title,180),category:clean(raw?.category,80),cover:mkurl(raw?.cover),avatar:mkurl(raw?.avatar),
    followers:count(raw?.followers),start};
}
// Only the panel database owns claims. A claimed start is never reissued, even after restart.
export function liveNoticeStore(db, now=Date.now, warn=()=>console.warn('TikTok live announcements unavailable')) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS tt_notice_config(guild TEXT PRIMARY KEY, version INTEGER NOT NULL, enabled INTEGER NOT NULL,
      profile TEXT NOT NULL, channel TEXT NOT NULL, mention TEXT NOT NULL, role TEXT NOT NULL, skip_first INTEGER NOT NULL, skip_broadcast TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS tt_notices(guild TEXT NOT NULL, profile TEXT NOT NULL, broadcast TEXT NOT NULL,
      channel TEXT NOT NULL, mention TEXT NOT NULL, role TEXT NOT NULL, first INTEGER NOT NULL, last INTEGER NOT NULL,
      ended INTEGER, reason TEXT, metadata TEXT NOT NULL, peak INTEGER, viewer_sum INTEGER NOT NULL DEFAULT 0,
      viewer_samples INTEGER NOT NULL DEFAULT 0, sample_at INTEGER NOT NULL DEFAULT 0,
      state TEXT NOT NULL, token TEXT, message TEXT, retry_at INTEGER NOT NULL DEFAULT 0, attempts INTEGER NOT NULL DEFAULT 0,
      PRIMARY KEY(guild,profile,broadcast));
    CREATE INDEX IF NOT EXISTS tt_notices_due ON tt_notices(guild,state,retry_at);
  `);
  const configRow=db.prepare('SELECT * FROM tt_notice_config WHERE guild=?');
  const saveConfig=db.prepare(`INSERT OR REPLACE INTO tt_notice_config VALUES(?,?,?,?,?,?,?,?,?)`);
  const config = g => configRow.get(g)||{guild:g,version:0,enabled:0,profile:'',channel:'',mention:'none',role:'',skip_first:1,skip_broadcast:''};
  const skip=db.prepare('UPDATE tt_notice_config SET skip_first=0,skip_broadcast=? WHERE guild=?');
  const insert=db.prepare(`INSERT OR IGNORE INTO tt_notices(guild,profile,broadcast,channel,mention,role,first,last,metadata,state)
    VALUES(?,?,?,?,?,?,?,?,?,'pending')`);
  const get=db.prepare('SELECT * FROM tt_notices WHERE guild=? AND profile=? AND broadcast=?');
  const touch=db.prepare('UPDATE tt_notices SET last=MAX(last,?) WHERE guild=? AND profile=? AND broadcast=? AND ended IS NULL AND last<=?');
  const endOne=db.prepare(`UPDATE tt_notices SET ended=?,reason=?,state=CASE WHEN state='pending' THEN 'skipped' ELSE state END
    WHERE guild=? AND profile=? AND broadcast=? AND ended IS NULL`);
  const endAll=db.prepare(`UPDATE tt_notices SET ended=?,reason='offline',state=CASE WHEN state='pending' THEN 'skipped' ELSE state END
    WHERE guild=? AND profile=? AND ended IS NULL`);
  const supersede=db.prepare(`UPDATE tt_notices SET ended=?,reason='superseded',state=CASE WHEN state='pending' THEN 'skipped' ELSE state END
    WHERE guild=? AND profile=? AND broadcast<>? AND ended IS NULL AND last<=?`);
  const pending=db.prepare(`SELECT * FROM tt_notices WHERE guild=? AND state='pending' AND ended IS NULL ORDER BY first DESC LIMIT 20`);
  const finishes=db.prepare(`SELECT * FROM tt_notices WHERE guild=? AND state='sent' AND ended IS NOT NULL AND retry_at<=? ORDER BY ended LIMIT 10`);
  const startClaim=db.prepare(`UPDATE tt_notices SET state='claimed',token=? WHERE guild=? AND profile=? AND broadcast=? AND state='pending' AND ended IS NULL`);
  const finishClaim=db.prepare(`UPDATE tt_notices SET token=?,retry_at=?,attempts=attempts+1 WHERE guild=? AND profile=? AND broadcast=? AND state='sent' AND ended IS NOT NULL AND retry_at<=?`);
  const startAck=db.prepare(`UPDATE tt_notices SET state=?,message=?,token=NULL WHERE guild=? AND profile=? AND broadcast=? AND state='claimed' AND token=?`);
  const finishAck=db.prepare(`UPDATE tt_notices SET state=?,retry_at=?,token=NULL WHERE guild=? AND profile=? AND broadcast=? AND state='sent' AND token=?`);
  const stale=db.prepare(`UPDATE tt_notices SET state='skipped' WHERE guild=? AND state='pending' AND
    (profile<>? OR channel<>? OR mention<>? OR role<>? OR ?=0)`);
  const sample=db.prepare(`UPDATE tt_notices SET peak=MAX(COALESCE(peak,0),?),
    viewer_sum=viewer_sum+CASE WHEN viewer_samples=0 OR sample_at<=? THEN ? ELSE 0 END,
    viewer_samples=viewer_samples+CASE WHEN viewer_samples=0 OR sample_at<=? THEN 1 ELSE 0 END,
    sample_at=CASE WHEN viewer_samples=0 OR sample_at<=? THEN ? ELSE sample_at END
    WHERE guild=? AND profile=? AND broadcast=? AND ended IS NULL
      AND (peak IS NULL OR peak<? OR sample_at<=? OR viewer_samples=0)`);
  const report=db.prepare('SELECT state,first,ended FROM tt_notices WHERE guild=? ORDER BY first DESC LIMIT 1');
  let warned=-Infinity;
  function guard(fn,fallback) {try{return fn();}catch(e){if(now()-warned>=60000){warned=now();warn();}return fallback;}}
  function summary(r){
    const base={samples:r.viewer_samples,average:r.viewer_samples?Math.round(r.viewer_sum/r.viewer_samples):null,peak:r.peak};
    try {
      const row=db.prepare('SELECT chat,likes,gifts,shares,follows,subs FROM tt_session_totals WHERE guild=? AND profile=? AND broadcast=?').get(r.guild,r.profile,r.broadcast);
      const participants=db.prepare(`SELECT COUNT(DISTINCT CASE WHEN chat>0 AND account NOT LIKE 'nick:%' THEN account END) AS active,COUNT(DISTINCT CASE WHEN chat>0 AND account LIKE 'nick:%' THEN account END) AS activeNicknames FROM tt_daily WHERE guild=? AND profile=? AND broadcast=?`).get(r.guild,r.profile,r.broadcast);
      const tracked=db.prepare('SELECT started FROM tt_sessions WHERE guild=? AND profile=? AND broadcast=?').get(r.guild,r.profile,r.broadcast);
      return {...base,...(row||{}),active:tracked?participants.active:null,activeNicknames:tracked?participants.activeNicknames:null};
    } catch{return base;}
  }
  function payload(row,phase) {
    return {phase,profile:row.profile,broadcast:row.broadcast,channel:row.channel,mention:row.mention,role:row.role,first:row.first,last:row.last,
      ended:row.ended,reason:row.reason,metadata:safeJson(row.metadata),message:row.message, ...(phase==='finish'?{stats:summary(row)}:{})};
  }
  function eligible(row,c,active) {
    return c.enabled&&row.profile===c.profile&&row.channel===c.channel&&row.mention===c.mention&&row.role===c.role&&
      match(row,active)&&row.broadcast!==c.skip_broadcast;
  }
  return {
    view(g,profile,inventory) {
      const c=config(g);
      return {version:c.version,enabled:!!c.enabled,profile:c.profile,selectedProfile:profile,channel:c.channel,mention:c.mention,role:c.role,
        waiting:!!c.skip_first,channels:availableChannels(inventory),roles:availableRoles(g,inventory),last:report.get(g)||null};
    },
    configure(g,profile,b,inventory,live) {
      const c=config(g);
      check(b&&Object.keys(b).every(k=>['action','version','config'].includes(k))&&b.version===c.version,'stale');
      const v=b.config;
      check(v&&Object.keys(v).every(k=>['enabled','channel','mention','role'].includes(k))&&typeof v.enabled==='boolean'&&
        typeof v.channel==='string'&&['none','everyone','role'].includes(v.mention)&&typeof v.role==='string');
      check(!v.enabled||handle(profile));
      check(!v.channel||availableChannels(inventory).some(ch=>ch.id===v.channel),'denied');
      check(!v.enabled||!!v.channel);
      check(v.mention==='role'?availableRoles(g,inventory).some(r=>r.id===v.role):!v.role,'denied');
      const unchanged=c.enabled&&v.enabled&&c.profile===profile&&c.channel===v.channel&&c.mention===v.mention&&c.role===v.role;
      const verifiedOffline=live?.state==='offline'||live?.state==='ended';
      // Never send a duplicate for a stream already in progress when enabling or retargeting.
      const current=broadcastId(live?.broadcast)?live.broadcast:'';
      const skipFirst=unchanged?c.skip_first:(!verifiedOffline&&!current?1:0);
      const skipBroadcast=unchanged?c.skip_broadcast:(!verifiedOffline?current:'');
      saveConfig.run(g,c.version+1,+v.enabled,profile,v.channel,v.mention,v.role,skipFirst,skipBroadcast);
      stale.run(g,profile,v.channel,v.mention,v.role,+v.enabled);
      return this.view(g,profile,inventory);
    },
    managed(g){return !!config(g).enabled;},
    connected(g,p,b,metadata={}) {
      if(!handle(p)||!broadcastId(b))return;
      guard(()=>{
        // The receiver calls connected only after confirming LIVE and a
        // broadcast ID. A different valid ID for this scope proves the
        // previous broadcast is no longer the same LIVE, not its exact end.
        const at=now();
        // Never reopen an ID that this store has already ended.
        if (get.get(g,p,b)?.ended != null) return;
        supersede.run(at,g,p,b,at);
        const c=config(g);
        if(!c.enabled||c.profile!==p)return;
        if(c.skip_first){skip.run(b,g);return;}
        if(c.skip_broadcast===b)return;
        insert.run(g,p,b,c.channel,c.mention,c.role,now(),now(),JSON.stringify(noticeMetadata(metadata,now())));
        touch.run(now(),g,p,b,now()-15000);
      });
    },
    offline(g,p) {
      if(!handle(p))return;
      guard(()=>{
        const c=config(g);if(c.profile===p&&c.skip_first)skip.run('',g);
        endAll.run(now(),g,p);
      });
    },
    ended(g,p,b) {
      if(!handle(p)||!broadcastId(b))return;
      guard(()=>endOne.run(now(),'streamEnd',g,p,b));
    },
    touch(g,p,b) {if(broadcastId(b))guard(()=>touch.run(now(),g,p,b,now()-15000));},
    observe(g,p,b,v) {
      if(!broadcastId(b)||!Number.isSafeInteger(v)||v<0||v>1000000000)return;
      const at=now(),before=at-15000;
      guard(()=>sample.run(v,before,v,before,before,at,g,p,b,v,before));
    },
    work(g,b,active) {
      return guard(()=>{
        const action=b?.action, c=config(g);
        if(action==='next'){
          const end=finishes.all(g,now())[0];
          if(end)return {job:payload(end,'finish')};
          const start=pending.all(g).find(r=>eligible(r,c,active));
          return {job:start?payload(start,'start'):null};
        }
        check(b&&handle(b.profile)&&broadcastId(b.broadcast)&&['start','finish'].includes(b.phase));
        const args=[g,b.profile,b.broadcast], row=get.get(...args);
        if(!row)return {error:'missing'};
        if(action==='claim'){
          const t=ticket();
          const result=b.phase==='start'
            ? eligible(row,c,active)&&startClaim.run(t,...args).changes
            : finishClaim.run(t,now()+60000,...args,now()).changes;
          return result?{job:payload(get.get(...args),b.phase),token:t}:{error:'stale'};
        }
        check(action==='ack'&&typeof b.token==='string'&&/^[A-Za-z0-9_-]{24}$/.test(b.token));
        if(b.phase==='start'){
          check(['sent','blocked','uncertain'].includes(b.result)&&
            (b.result==='sent'?snow(b.message):!b.message));
          return {ok:!!startAck.run(b.result,b.message||null,...args,b.token).changes};
        }
        check(['finished','blocked','retry'].includes(b.result));
        const state=b.result==='finished'?'finished':b.result==='blocked'||row.attempts>=5?'finish_blocked':'sent';
        return {ok:!!finishAck.run(state,state==='sent'?now()+Math.min(row.attempts*60000,300000):0,...args,b.token).changes};
      },{error:'unavailable'});
    },
  };
}
